import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { OverviewResponse } from "@/lib/api-types";
import {
  parseFilters,
  spendWhere,
  deliveryWhere,
  submissionWhere,
  leadWhere,
  applicationWhere,
  accountWhere,
  relationshipMartWhere,
  targetWhere,
  reconWhere,
} from "@/lib/server/filters";
import {
  monthKey,
  monthAxis,
  safeDiv,
  round2,
  round4,
  seriesDelta,
  groupBy,
  bump,
  sumBy,
  fmtMoney,
} from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const f = await parseFilters(req);

  const [
    spendRows,
    deliveryRows,
    subRows,
    leadRows,
    appRows,
    accountRows,
    martRows,
    targetRows,
    campaigns,
    crosswalk,
    unresolved,
    reconRows,
    fundedRefs,
  ] = await Promise.all([
    db.campaignSpendMonthly.findMany({
      where: spendWhere(f),
      select: { campaignKey: true, spendMonth: true, channelGroup: true, spendUsd: true },
    }),
    db.paidAdDeliveryDaily.findMany({
      where: deliveryWhere(f),
      select: {
        platform: true,
        impressions: true,
        linkClicks: true,
        spendUsd: true,
        responseSubmissions: true,
      },
    }),
    db.paidSubmission.findMany({
      where: submissionWhere(f),
      select: { platform: true, leadId: true, applicationId: true, accountId: true },
    }),
    db.crmLead.findMany({ where: leadWhere(f), select: { leadCreatedAt: true } }),
    db.bankingApplication.findMany({
      where: applicationWhere(f),
      select: { appReceivedTs: true },
    }),
    db.bankingAccount.findMany({
      where: { ...accountWhere(f), fundedFlag: true },
      select: { openedDate: true, campaignKey: true },
    }),
    db.relationshipValueMart.findMany({
      where: relationshipMartWhere(f),
      select: { campaignKey: true, valueMonth: true, netContributionUsd: true },
    }),
    db.salesTargetAttainmentMart.findMany({
      where: targetWhere(f),
      select: { targetFundedAccounts: true, fundedAccounts: true },
    }),
    db.campaign.findMany({
      select: { campaignKey: true, campaignTitle: true, channelGroup: true },
    }),
    db.auditCampaignCrosswalk.findMany({ select: { mappingStatus: true } }),
    db.auditUnresolvedCampaignId.findMany({ select: { affectedRows: true } }),
    db.financeReconciliation.findMany({
      where: reconWhere(f),
      select: { reconciliationStatus: true, invoiceNetUsd: true, invoiceMinusGlUsd: true },
    }),
    db.bankingAccount.findMany({
      where: { fundedFlag: true },
      select: { accountRef: true },
    }),
  ]);

  const campaignMap = new Map(campaigns.map((c) => [c.campaignKey, c]));
  const fundedSet = new Set(fundedRefs.map((r) => r.accountRef));

  // ---------- KPIs ----------
  const spend = sumBy(spendRows, (r) => r.spendUsd);
  const impressions = sumBy(deliveryRows, (r) => r.impressions);
  const clicks = sumBy(deliveryRows, (r) => r.linkClicks);
  const submissions = subRows.length;
  const leads = leadRows.length;
  const applications = appRows.length;
  const fundedAccounts = accountRows.length;
  const contribution = sumBy(martRows, (r) => r.netContributionUsd);
  const cac = safeDiv(spend, fundedAccounts);
  const roi = safeDiv(contribution - spend, spend);

  // ---------- monthly series ----------
  const spendM = new Map<string, number>();
  const leadsM = new Map<string, number>();
  const appsM = new Map<string, number>();
  const fundedM = new Map<string, number>();
  const contribM = new Map<string, number>();
  for (const r of spendRows) bump(spendM, monthKey(r.spendMonth), r.spendUsd);
  for (const r of leadRows) bump(leadsM, monthKey(r.leadCreatedAt), 1);
  for (const r of appRows) bump(appsM, monthKey(r.appReceivedTs), 1);
  for (const r of accountRows) bump(fundedM, monthKey(r.openedDate), 1);
  for (const r of martRows) bump(contribM, monthKey(r.valueMonth), r.netContributionUsd);

  const dataMonths = [
    ...spendRows.map((r) => r.spendMonth),
    ...leadRows.map((r) => r.leadCreatedAt),
    ...appRows.map((r) => r.appReceivedTs),
    ...accountRows.map((r) => r.openedDate),
    ...martRows.map((r) => r.valueMonth),
  ];
  const axis = monthAxis(f.from, f.to, dataMonths);

  const monthly = axis.map((m) => {
    const k = monthKey(m);
    return {
      month: k,
      spend: round2(spendM.get(k) ?? 0),
      leads: leadsM.get(k) ?? 0,
      applications: appsM.get(k) ?? 0,
      fundedAccounts: fundedM.get(k) ?? 0,
      contribution: round2(contribM.get(k) ?? 0),
    };
  });

  // ---------- deltas: last month present vs previous ----------
  const cacM = new Map<string, number>();
  const cacMonths = new Set([...spendM.keys(), ...fundedM.keys()]);
  for (const k of cacMonths) cacM.set(k, safeDiv(spendM.get(k) ?? 0, fundedM.get(k) ?? 0));
  const deltas = {
    spend: seriesDelta(spendM),
    leads: seriesDelta(leadsM),
    fundedAccounts: seriesDelta(fundedM),
    cac: seriesDelta(cacM),
    contribution: seriesDelta(contribM),
  };

  // ---------- channel mix ----------
  const spendByChannel = new Map<string, number>();
  for (const r of spendRows) bump(spendByChannel, r.channelGroup, r.spendUsd);
  const fundedByChannel = new Map<string, number>();
  for (const r of accountRows) {
    const ch = (r.campaignKey && campaignMap.get(r.campaignKey)?.channelGroup) || "Unattributed";
    bump(fundedByChannel, ch, 1);
  }
  const channelMix = Array.from(
    new Set([...spendByChannel.keys(), ...fundedByChannel.keys()])
  )
    .map((channel) => {
      const chSpend = spendByChannel.get(channel) ?? 0;
      const chFunded = fundedByChannel.get(channel) ?? 0;
      return {
        channel,
        spend: round2(chSpend),
        fundedAccounts: chFunded,
        cac: round2(safeDiv(chSpend, chFunded)),
      };
    })
    .sort((a, b) => b.spend - a.spend);

  // ---------- funnel (submission chain) ----------
  const funnelLeads = subRows.filter((r) => r.leadId !== null).length;
  const funnelApps = subRows.filter((r) => r.applicationId !== null).length;
  const funnelFunded = subRows.filter(
    (r) => r.accountId !== null && fundedSet.has(r.accountId)
  ).length;
  const stageData: { stage: string; value: number }[] = [
    { stage: "Impressions", value: impressions },
    { stage: "Clicks", value: clicks },
    { stage: "Submissions", value: submissions },
    { stage: "Leads", value: funnelLeads },
    { stage: "Applications", value: funnelApps },
    { stage: "Funded accounts", value: funnelFunded },
  ];
  const funnel = stageData.map((s, i) => ({
    stage: s.stage,
    value: s.value,
    rate: i === 0 ? 1 : round4(safeDiv(s.value, stageData[i - 1].value)),
  }));

  // ---------- platform table ----------
  const delByPlatform = groupBy(deliveryRows, (r) => r.platform);
  const fundedSubsByPlatform = new Map<string, number>();
  for (const r of subRows) {
    if (r.accountId && fundedSet.has(r.accountId)) bump(fundedSubsByPlatform, r.platform, 1);
  }
  const platformTable = Array.from(delByPlatform.entries())
    .map(([platform, rows]) => {
      const pSpend = sumBy(rows, (r) => r.spendUsd);
      const pImpr = sumBy(rows, (r) => r.impressions);
      const pClicks = sumBy(rows, (r) => r.linkClicks);
      const pFunded = fundedSubsByPlatform.get(platform) ?? 0;
      return {
        platform,
        spend: round2(pSpend),
        impressions: pImpr,
        clicks: pClicks,
        ctr: round4(safeDiv(pClicks, pImpr)),
        cpc: round2(safeDiv(pSpend, pClicks)),
        cpm: round2(safeDiv(pSpend, pImpr) * 1000),
        submissions: sumBy(rows, (r) => r.responseSubmissions),
        fundedAccounts: pFunded,
        cac: round2(safeDiv(pSpend, pFunded)),
      };
    })
    .sort((a, b) => b.spend - a.spend);

  // ---------- top campaigns ----------
  const spendByCmp = new Map<string, number>();
  const fundedByCmp = new Map<string, number>();
  const contribByCmp = new Map<string, number>();
  for (const r of spendRows) bump(spendByCmp, r.campaignKey, r.spendUsd);
  for (const r of accountRows) {
    if (r.campaignKey) bump(fundedByCmp, r.campaignKey, 1);
  }
  for (const r of martRows) bump(contribByCmp, r.campaignKey, r.netContributionUsd);

  const cmpKeys = Array.from(
    new Set([...spendByCmp.keys(), ...fundedByCmp.keys(), ...contribByCmp.keys()])
  );
  const campaignStats = cmpKeys.map((k) => {
    const cSpend = spendByCmp.get(k) ?? 0;
    const cFunded = fundedByCmp.get(k) ?? 0;
    const cContrib = contribByCmp.get(k) ?? 0;
    return {
      campaignKey: k,
      campaignTitle: campaignMap.get(k)?.campaignTitle ?? k,
      channelGroup: campaignMap.get(k)?.channelGroup ?? "Unknown",
      spend: round2(cSpend),
      fundedAccounts: cFunded,
      cac: round2(safeDiv(cSpend, cFunded)),
      contribution: round2(cContrib),
      roi: round4(safeDiv(cContrib - cSpend, cSpend)),
    };
  });
  const topCampaigns = campaignStats
    .filter((c) => c.spend > 0 || c.fundedAccounts > 0)
    .sort((a, b) => b.fundedAccounts - a.fundedAccounts || b.spend - a.spend)
    .slice(0, 8);

  // ---------- attainment ----------
  const targetFunded = sumBy(targetRows, (r) => r.targetFundedAccounts);
  const actualFunded = sumBy(targetRows, (r) => r.fundedAccounts);
  const attainment = {
    targetFunded,
    actualFunded,
    pct: round4(safeDiv(actualFunded, targetFunded)),
  };

  // ---------- data quality ----------
  const crossApproved = crosswalk.filter((c) => c.mappingStatus === "approved").length;
  const reconMatched = reconRows.filter((r) => r.reconciliationStatus === "Matched").length;
  const openVarianceUsd = sumBy(
    reconRows.filter((r) => r.reconciliationStatus !== "Matched"),
    (r) => Math.abs(r.invoiceMinusGlUsd)
  );
  const pendingLinks = sumBy(unresolved, (r) => r.affectedRows);
  const resolvedPct = safeDiv(crossApproved, crosswalk.length);
  const reconciliationRate = safeDiv(reconMatched, reconRows.length);
  const dataQuality = {
    resolvedPct: round4(resolvedPct),
    pendingLinks,
    reconciliationRate: round4(reconciliationRate),
    openVarianceUsd: round2(openVarianceUsd),
  };

  // ---------- insights (computed, never hardcoded) ----------
  const insights: string[] = [];
  const qualifiedPlatforms = platformTable.filter((p) => p.fundedAccounts >= 20);
  if (qualifiedPlatforms.length > 0) {
    const best = qualifiedPlatforms.reduce((a, b) => (b.cac < a.cac ? b : a));
    insights.push(
      `${best.platform} delivered the lowest CPA at $${fmtMoney(best.cac)} among platforms with 20+ funded accounts`
    );
  }
  if (topCampaigns.length > 0) {
    insights.push(
      `Campaign '${topCampaigns[0].campaignTitle}' is the top funded-account driver with ${topCampaigns[0].fundedAccounts} accounts`
    );
  }
  if (targetFunded > 0) {
    insights.push(
      `Target attainment is ${(attainment.pct * 100).toFixed(1)}% — ${Math.max(
        0,
        targetFunded - actualFunded
      )} account gap remains`
    );
  }
  if (reconRows.length > 0) {
    insights.push(
      `Invoice-to-GL reconciliation is ${(reconciliationRate * 100).toFixed(1)}% matched with $${fmtMoney(
        openVarianceUsd
      )} open variance`
    );
  }
  insights.push(
    `Campaign resolution coverage is ${(resolvedPct * 100).toFixed(1)}%; ${pendingLinks} unresolved source links remain`
  );
  const bestRoi = campaignStats
    .filter((c) => c.spend > 0)
    .sort((a, b) => b.roi - a.roi)[0];
  if (bestRoi && bestRoi.roi > 0) {
    insights.push(`Best observed ROI campaign: ${bestRoi.campaignTitle} at ${bestRoi.roi.toFixed(2)}x`);
  }

  const res: OverviewResponse = {
    kpis: {
      spend: round2(spend),
      impressions,
      clicks,
      submissions,
      leads,
      applications,
      fundedAccounts,
      cac: round2(cac),
      contribution: round2(contribution),
      roi: round4(roi),
      ctr: round4(safeDiv(clicks, impressions)),
      cpc: round2(safeDiv(spend, clicks)),
    },
    deltas,
    monthly,
    channelMix,
    funnel,
    platformTable,
    topCampaigns,
    attainment,
    dataQuality,
    insights,
  };
  return NextResponse.json(res);
}
