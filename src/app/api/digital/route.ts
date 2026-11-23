// ============================================================
// GET /api/digital — Website + Email + Organic Social analytics
// (DigitalResponse contract; see src/lib/api-types.ts)
// ============================================================
import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { DigitalResponse } from "@/lib/api-types";
import { parseFilters, webSessionWhere, emailWhere, dayRange } from "@/lib/server/filters";
import { dateKey, safeDiv, round2, round4, groupBy, sumBy } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

interface WebRow {
  sessionStartTime: Date;
  landingPagePath: string;
  channelGroup: string;
  deviceCategory: string;
  sessionEngaged: boolean;
  appSubmitted: boolean;
}

/** Sessions + engaged/submit rates for a bucket of web sessions. */
function webMetrics(rows: WebRow[]): { sessions: number; engagedRate: number; submitRate: number } {
  const sessions = rows.length;
  const engaged = rows.filter((r) => r.sessionEngaged).length;
  const submits = rows.filter((r) => r.appSubmitted).length;
  return {
    sessions,
    engagedRate: round4(safeDiv(engaged, sessions)),
    submitRate: round4(safeDiv(submits, sessions)),
  };
}

export async function GET(req: Request) {
  const f = await parseFilters(req);

  // Inline where for social snapshots: campaign filter + published-day range only.
  const socialWhere: Prisma.SocialPostSnapshotWhereInput = {};
  if (f.campaign) socialWhere.campaignKey = f.campaign;
  const socialDays = dayRange(f);
  if (socialDays) socialWhere.publishedDate = socialDays;

  const [webRows, emailRows, socialRows, campaigns] = await Promise.all([
    db.webSession.findMany({
      where: webSessionWhere(f),
      select: {
        sessionStartTime: true,
        landingPagePath: true,
        channelGroup: true,
        deviceCategory: true,
        sessionEngaged: true,
        appSubmitted: true,
      },
    }),
    db.emailDaily.findMany({
      where: emailWhere(f),
      select: {
        campaignKey: true,
        sendDt: true,
        sent: true,
        delivered: true,
        uniqueOpens: true,
        uniqueClicks: true,
        bounces: true,
        optOuts: true,
      },
    }),
    db.socialPostSnapshot.findMany({
      where: socialWhere,
      select: {
        platform: true,
        impressionsReach: true,
        likesReactions: true,
        comments: true,
        shares: true,
        linkClicks: true,
      },
    }),
    db.campaign.findMany({ select: { campaignKey: true, campaignTitle: true } }),
  ]);

  const campaignTitle = new Map(campaigns.map((c) => [c.campaignKey, c.campaignTitle]));

  // ---------- website ----------
  const sessions = webRows.length;
  const engagedTotal = webRows.filter((r) => r.sessionEngaged).length;
  const submitsTotal = webRows.filter((r) => r.appSubmitted).length;
  const distinctDays = new Set(webRows.map((r) => dateKey(r.sessionStartTime))).size;

  const webKpis: DigitalResponse["webKpis"] = {
    sessions,
    engagedRate: round4(safeDiv(engagedTotal, sessions)),
    submitRate: round4(safeDiv(submitsTotal, sessions)),
    avgSessionsPerDay: round2(safeDiv(sessions, distinctDays)),
  };

  const webDaily = Array.from(groupBy(webRows, (r) => dateKey(r.sessionStartTime)).entries())
    .map(([date, rows]) => ({
      date,
      sessions: rows.length,
      engaged: rows.filter((r) => r.sessionEngaged).length,
      submits: rows.filter((r) => r.appSubmitted).length,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const landingPages = Array.from(groupBy(webRows, (r) => r.landingPagePath).entries())
    .map(([path, rows]) => ({ path, ...webMetrics(rows) }))
    .sort((a, b) => b.sessions - a.sessions);

  const devices = Array.from(groupBy(webRows, (r) => r.deviceCategory).entries())
    .map(([device, rows]) => ({ device, ...webMetrics(rows) }))
    .sort((a, b) => b.sessions - a.sessions);

  const channels = Array.from(groupBy(webRows, (r) => r.channelGroup).entries())
    .map(([channel, rows]) => ({ channel, ...webMetrics(rows) }))
    .sort((a, b) => b.sessions - a.sessions);

  // ---------- email ----------
  const sent = sumBy(emailRows, (r) => r.sent);
  const delivered = sumBy(emailRows, (r) => r.delivered);
  const opens = sumBy(emailRows, (r) => r.uniqueOpens);
  const clicks = sumBy(emailRows, (r) => r.uniqueClicks);
  const bounces = sumBy(emailRows, (r) => r.bounces);
  const optOuts = sumBy(emailRows, (r) => r.optOuts);

  const emailKpis: DigitalResponse["emailKpis"] = {
    sent,
    delivered,
    deliveryRate: round4(safeDiv(delivered, sent)),
    openRate: round4(safeDiv(opens, delivered)),
    clickRate: round4(safeDiv(clicks, delivered)),
    bounceRate: round4(safeDiv(bounces, sent)),
    optOutRate: round4(safeDiv(optOuts, delivered)),
  };

  const emailDaily = Array.from(groupBy(emailRows, (r) => dateKey(r.sendDt)).entries())
    .map(([date, rows]) => ({
      date,
      sent: sumBy(rows, (r) => r.sent),
      delivered: sumBy(rows, (r) => r.delivered),
      opens: sumBy(rows, (r) => r.uniqueOpens),
      clicks: sumBy(rows, (r) => r.uniqueClicks),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const emailCampaigns = Array.from(groupBy(emailRows, (r) => r.campaignKey).entries())
    .map(([key, rows]) => {
      const sends = sumBy(rows, (r) => r.sent);
      const campDelivered = sumBy(rows, (r) => r.delivered);
      return {
        campaignKey: key,
        campaignTitle: campaignTitle.get(key) ?? key,
        sends,
        openRate: round4(safeDiv(sumBy(rows, (r) => r.uniqueOpens), campDelivered)),
        clickRate: round4(safeDiv(sumBy(rows, (r) => r.uniqueClicks), campDelivered)),
        optOutRate: round4(safeDiv(sumBy(rows, (r) => r.optOuts), campDelivered)),
      };
    })
    .sort((a, b) => b.sends - a.sends);

  // ---------- organic social ----------
  const reach = sumBy(socialRows, (r) => r.impressionsReach);
  const engagements = sumBy(socialRows, (r) => r.likesReactions + r.comments + r.shares);

  const socialKpis: DigitalResponse["socialKpis"] = {
    posts: socialRows.length,
    reach,
    engagements,
    engagementRate: round4(safeDiv(engagements, reach)),
    linkClicks: sumBy(socialRows, (r) => r.linkClicks),
  };

  const socialPlatform = Array.from(groupBy(socialRows, (r) => r.platform).entries())
    .map(([platform, rows]) => {
      const platformReach = sumBy(rows, (r) => r.impressionsReach);
      const platformEngagements = sumBy(
        rows,
        (r) => r.likesReactions + r.comments + r.shares
      );
      return {
        platform,
        posts: rows.length,
        reach: platformReach,
        engagements: platformEngagements,
        engagementRate: round4(safeDiv(platformEngagements, platformReach)),
      };
    })
    .sort((a, b) => b.reach - a.reach);

  const res: DigitalResponse = {
    webKpis,
    webDaily,
    landingPages,
    devices,
    channels,
    emailKpis,
    emailDaily,
    emailCampaigns,
    socialKpis,
    socialPlatform,
  };
  return NextResponse.json(res);
}
