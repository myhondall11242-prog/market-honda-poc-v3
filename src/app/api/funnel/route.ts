import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import type { FunnelResponse } from "@/lib/api-types";
import { parseFilters, spendWhere, monthRange } from "@/lib/server/filters";
import {
  monthKey,
  monthAxis,
  safeDiv,
  round2,
  round4,
  groupBy,
  bump,
  sumBy,
} from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const f = await parseFilters(req);

  // Inline mart where: campaignKey + platform + submissionMonth (month-start aligned).
  const martWhere: Prisma.SubmissionFunnelMartWhereInput = {};
  if (f.campaign) martWhere.campaignKey = f.campaign;
  if (f.platform) martWhere.platform = f.platform;
  const mr = monthRange(f);
  if (mr) martWhere.submissionMonth = mr;

  const [martRows, campaigns, spendRows] = await Promise.all([
    db.submissionFunnelMart.findMany({
      where: martWhere,
      select: {
        campaignKey: true,
        campaignName: true,
        submissionMonth: true,
        platform: true,
        submissions: true,
        duplicateSubmissions: true,
        eligibleSubmissions: true,
        withoutCrmMatch: true,
        withLeads: true,
        withQualifiedLeads: true,
        withApplications: true,
        withApprovedApplications: true,
        withOpenedAccounts: true,
        withFundedAccounts: true,
      },
    }),
    db.campaign.findMany({ select: { campaignKey: true, campaignTitle: true } }),
    db.campaignSpendMonthly.findMany({
      where: spendWhere(f),
      select: { campaignKey: true, spendUsd: true },
    }),
  ]);

  const campaignTitle = new Map(campaigns.map((c) => [c.campaignKey, c.campaignTitle]));
  const spendByCmp = new Map<string, number>();
  for (const r of spendRows) bump(spendByCmp, r.campaignKey, r.spendUsd);

  // ---------- stages ----------
  const stageData = [
    { stage: "Submissions", value: sumBy(martRows, (r) => r.submissions) },
    { stage: "Leads", value: sumBy(martRows, (r) => r.withLeads) },
    { stage: "Qualified", value: sumBy(martRows, (r) => r.withQualifiedLeads) },
    { stage: "Applications", value: sumBy(martRows, (r) => r.withApplications) },
    { stage: "Approved", value: sumBy(martRows, (r) => r.withApprovedApplications) },
    { stage: "Opened", value: sumBy(martRows, (r) => r.withOpenedAccounts) },
    { stage: "Funded", value: sumBy(martRows, (r) => r.withFundedAccounts) },
  ];
  const stages = stageData.map((s, i) => ({
    stage: s.stage,
    value: s.value,
    rate: i === 0 ? 1 : round4(safeDiv(s.value, stageData[i - 1].value)),
  }));

  // ---------- monthly (complete month axis) ----------
  const byMonth = groupBy(martRows, (r) => monthKey(r.submissionMonth));
  const axis = monthAxis(f.from, f.to, martRows.map((r) => r.submissionMonth));
  const monthly = axis.map((m) => {
    const k = monthKey(m);
    const rows = byMonth.get(k) ?? [];
    return {
      month: k,
      submissions: sumBy(rows, (r) => r.submissions),
      leads: sumBy(rows, (r) => r.withLeads),
      qualified: sumBy(rows, (r) => r.withQualifiedLeads),
      applications: sumBy(rows, (r) => r.withApplications),
      approved: sumBy(rows, (r) => r.withApprovedApplications),
      opened: sumBy(rows, (r) => r.withOpenedAccounts),
      funded: sumBy(rows, (r) => r.withFundedAccounts),
    };
  });

  // ---------- by campaign ----------
  const byCmp = groupBy(martRows, (r) => r.campaignKey);
  const byCampaign = Array.from(byCmp.entries())
    .map(([key, rows]) => {
      const platforms = new Set(rows.map((r) => r.platform));
      let platform = "Multi";
      if (platforms.size === 1) platform = platforms.values().next().value ?? "Multi";
      const submissions = sumBy(rows, (r) => r.submissions);
      const leads = sumBy(rows, (r) => r.withLeads);
      const applications = sumBy(rows, (r) => r.withApplications);
      const funded = sumBy(rows, (r) => r.withFundedAccounts);
      const spend = spendByCmp.get(key) ?? 0;
      return {
        campaignKey: key,
        campaignTitle: campaignTitle.get(key) ?? rows[0].campaignName ?? key,
        platform,
        submissions,
        leads,
        applications,
        funded,
        leadRate: round4(safeDiv(leads, submissions)),
        appRate: round4(safeDiv(applications, leads)),
        fundedRate: round4(safeDiv(funded, applications)),
        spend: round2(spend),
        cac: round2(safeDiv(spend, funded)),
      };
    })
    .sort((a, b) => b.submissions - a.submissions)
    .slice(0, 15);

  // ---------- duplicates / CRM match ----------
  const totalSubs = sumBy(martRows, (r) => r.submissions);
  const withoutCrm = sumBy(martRows, (r) => r.withoutCrmMatch);
  const duplicates: FunnelResponse["duplicates"] = {
    submissions: totalSubs,
    duplicates: sumBy(martRows, (r) => r.duplicateSubmissions),
    eligible: sumBy(martRows, (r) => r.eligibleSubmissions),
    withoutCrm,
    matchRate: round4(safeDiv(totalSubs - withoutCrm, totalSubs)),
  };

  const res: FunnelResponse = { stages, monthly, byCampaign, duplicates };
  return NextResponse.json(res);
}
