// ============================================================
// GET /api/paid-media — paid delivery KPIs (incl. 28-day unique
// reach), platform / daily / format breakdowns, per-campaign
// reach, ad registry and vendor-vs-model spend variance.
// (PaidMediaResponse contract)
// ============================================================
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { PaidMediaResponse } from "@/lib/api-types";
import {
  parseFilters,
  paidMediaWhere,
  funnelWhere,
  vendorWhere,
} from "@/lib/server/filters";
import {
  dateKey,
  safeDiv,
  round2,
  round4,
  groupBy,
  bump,
  sumBy,
  withErrorHandler,
} from "@/lib/server/helpers";
import {
  normalizePlatform,
  platformLabel,
  summarizeVendorByPlatform,
} from "@/lib/server/platform-metrics";

export const dynamic = "force-dynamic";

export const GET = withErrorHandler("paid-media", async (req: Request) => {
  const f = await parseFilters(req);

  // Reach windows: 28-day dedupe windows; campaign filter only (no date filter).
  const reachWhere: { windowType: string; campaignKey?: string } = { windowType: "28-day" };
  if (f.campaign) reachWhere.campaignKey = f.campaign;

  const adWhere: { campaignKey?: string; platform?: string } = {};
  if (f.campaign) adWhere.campaignKey = f.campaign;
  if (f.platform) adWhere.platform = f.platform;

  const [paidRows, funnelRows, reachRows, adRows, vendorRows, campaigns] = await Promise.all([
    db.paidMediaDaily.findMany({
      where: paidMediaWhere(f),
      select: {
        campaignKey: true,
        reportDate: true,
        platform: true,
        format: true,
        spendUsd: true,
        impressions: true,
        linkClicks: true,
        reportedResponseSubmissions: true,
      },
    }),
    db.submissionFunnelMart.findMany({
      where: funnelWhere(f),
      select: { platform: true, submissionsWithFundedAccounts: true },
    }),
    db.paidReachWindow.findMany({
      where: reachWhere,
      select: {
        campaignKey: true,
        campaignName: true,
        platform: true,
        uniqueReach: true,
        impressions: true,
      },
    }),
    db.paidAd.findMany({
      where: adWhere,
      select: {
        adId: true,
        campaignKey: true,
        platform: true,
        format: true,
        marketId: true,
        effectiveStart: true,
        effectiveEnd: true,
        campaignResolutionStatus: true,
      },
    }),
    db.vendorMediaDaily.findMany({
      where: vendorWhere(f),
      select: {
        platform: true,
        reportDate: true,
        spendAmount: true,
        reportedImpressions: true,
        reportedClicks: true,
        reportedConversions: true,
      },
    }),
    db.campaign.findMany({ select: { campaignKey: true, campaignTitle: true } }),
  ]);

  const campaignTitle = new Map(campaigns.map((c) => [c.campaignKey, c.campaignTitle]));

  // ---------- KPIs ----------
  // The vendor mart is the system of record for platform delivery and spend.
  const spend = sumBy(vendorRows, (r) => r.spendAmount);
  const impressions = sumBy(vendorRows, (r) => r.reportedImpressions);
  const clicks = sumBy(vendorRows, (r) => r.reportedClicks);
  const conversions = sumBy(vendorRows, (r) => r.reportedConversions);
  const uniqueReach = sumBy(reachRows, (r) => r.uniqueReach);
  const reachImpressions = sumBy(reachRows, (r) => r.impressions);
  const kpis: PaidMediaResponse["kpis"] = {
    spend: round2(spend),
    impressions,
    clicks,
    ctr: round4(safeDiv(clicks, impressions)),
    cpc: round2(safeDiv(spend, clicks)),
    cpm: round2(safeDiv(spend, impressions) * 1000),
    conversions,
    cpConv: round2(safeDiv(spend, conversions)),
    uniqueReach,
    frequency: round2(safeDiv(reachImpressions, uniqueReach)),
  };

  // ---------- platform ----------
  const modelSpendByPlatform = new Map<string, number>();
  for (const r of paidRows) bump(modelSpendByPlatform, normalizePlatform(r.platform), r.spendUsd);
  const fundedByPlatform = new Map<string, number>();
  for (const r of funnelRows) {
    bump(fundedByPlatform, normalizePlatform(r.platform), r.submissionsWithFundedAccounts);
  }
  const vendorSummary = summarizeVendorByPlatform(vendorRows);
  const platform = vendorSummary.map((summary) => {
    const hasCrmCoverage = fundedByPlatform.has(summary.platform);
    const pFunded = hasCrmCoverage ? fundedByPlatform.get(summary.platform)! : null;
    const modeledSpend = modelSpendByPlatform.get(summary.platform);
    return {
      platform: summary.platform,
      platformLabel: platformLabel(summary.platform),
      spend: round2(summary.spend),
      impressions: summary.impressions,
      clicks: summary.clicks,
      ctr: round4(safeDiv(summary.clicks, summary.impressions)),
      cpc: round2(safeDiv(summary.spend, summary.clicks)),
      cpm: round2(safeDiv(summary.spend, summary.impressions) * 1000),
      submissions: summary.conversions,
      fundedAccounts: pFunded,
      cac: hasCrmCoverage && pFunded && modeledSpend ? round2(safeDiv(modeledSpend, pFunded)) : null,
      outcomeCoverage: hasCrmCoverage ? "Modeled CRM" : "Vendor delivery only",
    };
  });

  // ---------- daily ----------
  const vendorByDate = groupBy(vendorRows, (r) => dateKey(r.reportDate));
  const daily = Array.from(vendorByDate.entries())
    .map(([date, rows]) => ({
      date,
      spend: round2(sumBy(rows, (r) => r.spendAmount)),
      impressions: sumBy(rows, (r) => r.reportedImpressions),
      clicks: sumBy(rows, (r) => r.reportedClicks),
    }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  // ---------- format ----------
  const paidByFormat = groupBy(paidRows, (r) => r.format);
  const format = Array.from(paidByFormat.entries())
    .map(([fmt, rows]) => {
      const fmtSpend = sumBy(rows, (r) => r.spendUsd);
      const fmtImpr = sumBy(rows, (r) => r.impressions);
      const fmtClicks = sumBy(rows, (r) => r.linkClicks);
      return {
        format: fmt,
        spend: round2(fmtSpend),
        impressions: fmtImpr,
        clicks: fmtClicks,
        ctr: round4(safeDiv(fmtClicks, fmtImpr)),
        cpc: round2(safeDiv(fmtSpend, fmtClicks)),
        submissions: sumBy(rows, (r) => r.reportedResponseSubmissions),
      };
    })
    .sort((a, b) => b.spend - a.spend);

  // ---------- reach (28-day windows, per campaign) ----------
  const reachByCmp = groupBy(reachRows, (r) => r.campaignKey);
  const reach = Array.from(reachByCmp.entries())
    .map(([key, rows]) => {
      const ur = sumBy(rows, (r) => r.uniqueReach);
      const imps = sumBy(rows, (r) => r.impressions);
      return {
        campaignKey: key,
        campaignTitle: rows[0].campaignName,
        platform: rows[0].platform,
        uniqueReach: ur,
        impressions: imps,
        frequency: round2(safeDiv(imps, ur)),
      };
    })
    .sort((a, b) => b.uniqueReach - a.uniqueReach || b.impressions - a.impressions)
    .slice(0, 20);

  // ---------- ad registry ----------
  const ads = adRows
    .map((a) => ({
      adId: a.adId,
      campaignKey: a.campaignKey,
      campaignTitle: campaignTitle.get(a.campaignKey) ?? a.campaignKey,
      platform: a.platform,
      format: a.format,
      market: a.marketId,
      effectiveStart: dateKey(a.effectiveStart),
      effectiveEnd: dateKey(a.effectiveEnd),
      resolutionStatus: a.campaignResolutionStatus,
    }))
    .sort((a, b) => (a.adId < b.adId ? -1 : a.adId > b.adId ? 1 : 0))
    .slice(0, 60);

  // ---------- vendor vs model ----------
  const vendorSpendByPlatform = new Map<string, number>();
  for (const r of vendorRows) bump(vendorSpendByPlatform, normalizePlatform(r.platform), r.spendAmount);
  const vendorVsModel = Array.from(
    new Set([...modelSpendByPlatform.keys(), ...vendorSpendByPlatform.keys()])
  )
    .map((p) => {
      const model = modelSpendByPlatform.get(p) ?? 0;
      const vendor = vendorSpendByPlatform.get(p) ?? 0;
      return {
        platform: p,
        platformLabel: platformLabel(p),
        modelSpend: round2(model),
        vendorSpend: round2(vendor),
      };
    })
    .sort((a, b) => b.modelSpend - a.modelSpend || b.vendorSpend - a.vendorSpend);

  const res: PaidMediaResponse = { kpis, platform, daily, format, reach, ads, vendorVsModel };
  return NextResponse.json(res);
});
