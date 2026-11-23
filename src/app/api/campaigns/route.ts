import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { CampaignsResponse } from "@/lib/api-types";
import {
  parseFilters,
  spendWhere,
  deliveryWhere,
  submissionWhere,
  leadWhere,
  applicationWhere,
  accountWhere,
  relationshipMartWhere,
} from "@/lib/server/filters";
import {
  dateKey,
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

  const [campaigns, products, spendRows, deliveryRows, subRows, leadRows, appRows, accountRows, martRows] =
    await Promise.all([
      db.campaign.findMany({ orderBy: { campaignKey: "asc" } }),
      db.product.findMany({ select: { productId: true, productName: true } }),
      db.campaignSpendMonthly.findMany({
        where: spendWhere(f),
        select: { campaignKey: true, spendMonth: true, spendUsd: true },
      }),
      db.paidAdDeliveryDaily.findMany({
        where: deliveryWhere(f),
        select: { campaignKey: true, impressions: true, linkClicks: true },
      }),
      db.paidSubmission.findMany({
        where: submissionWhere(f),
        select: { campaignKey: true },
      }),
      db.crmLead.findMany({ where: leadWhere(f), select: { campaignKey: true } }),
      db.bankingApplication.findMany({
        where: applicationWhere(f),
        select: { campaignKey: true },
      }),
      db.bankingAccount.findMany({
        where: { ...accountWhere(f), fundedFlag: true },
        select: { campaignKey: true, openedDate: true },
      }),
      db.relationshipValueMart.findMany({
        where: relationshipMartWhere(f),
        select: { campaignKey: true, valueMonth: true, netContributionUsd: true },
      }),
    ]);

  const productMap = new Map(products.map((p) => [p.productId, p.productName]));

  const spendByCmp = new Map<string, number>();
  const spendM = new Map<string, number>();
  for (const r of spendRows) {
    bump(spendByCmp, r.campaignKey, r.spendUsd);
    bump(spendM, monthKey(r.spendMonth), r.spendUsd);
  }
  const imprByCmp = new Map<string, number>();
  const clicksByCmp = new Map<string, number>();
  for (const r of deliveryRows) {
    bump(imprByCmp, r.campaignKey, r.impressions);
    bump(clicksByCmp, r.campaignKey, r.linkClicks);
  }
  const subsByCmp = new Map<string, number>();
  for (const r of subRows) if (r.campaignKey) bump(subsByCmp, r.campaignKey, 1);
  const leadsByCmp = new Map<string, number>();
  for (const r of leadRows) if (r.campaignKey) bump(leadsByCmp, r.campaignKey, 1);
  const appsByCmp = new Map<string, number>();
  for (const r of appRows) if (r.campaignKey) bump(appsByCmp, r.campaignKey, 1);
  const fundedByCmp = new Map<string, number>();
  const fundedM = new Map<string, number>();
  for (const r of accountRows) {
    if (r.campaignKey) bump(fundedByCmp, r.campaignKey, 1);
    bump(fundedM, monthKey(r.openedDate), 1);
  }
  const contribByCmp = new Map<string, number>();
  const contribM = new Map<string, number>();
  for (const r of martRows) {
    bump(contribByCmp, r.campaignKey, r.netContributionUsd);
    bump(contribM, monthKey(r.valueMonth), r.netContributionUsd);
  }

  const rows = campaigns.map((c) => {
    const spend = spendByCmp.get(c.campaignKey) ?? 0;
    const impressions = imprByCmp.get(c.campaignKey) ?? 0;
    const clicks = clicksByCmp.get(c.campaignKey) ?? 0;
    const funded = fundedByCmp.get(c.campaignKey) ?? 0;
    const contribution = contribByCmp.get(c.campaignKey) ?? 0;
    return {
      campaignKey: c.campaignKey,
      campaignTitle: c.campaignTitle,
      channelGroup: c.channelGroup,
      initiativeType: c.initiativeType,
      product: productMap.get(c.productCd) ?? c.productCd,
      status: c.approvalStatus,
      budget: round2(c.plannedBudget),
      spend: round2(spend),
      budgetPct: round4(safeDiv(spend, c.plannedBudget)),
      impressions,
      clicks,
      ctr: round4(safeDiv(clicks, impressions)),
      submissions: subsByCmp.get(c.campaignKey) ?? 0,
      leads: leadsByCmp.get(c.campaignKey) ?? 0,
      applications: appsByCmp.get(c.campaignKey) ?? 0,
      fundedAccounts: funded,
      cac: round2(safeDiv(spend, funded)),
      contribution: round2(contribution),
      roi: round4(safeDiv(contribution - spend, spend)),
      startDt: dateKey(c.startDt),
      endDt: dateKey(c.endDt),
    };
  });

  const scatter = rows.map((r) => ({
    campaignKey: r.campaignKey,
    campaignTitle: r.campaignTitle,
    spend: r.spend,
    fundedAccounts: r.fundedAccounts,
    cac: r.cac,
    roi: r.roi,
  }));

  const dataMonths = [
    ...spendRows.map((r) => r.spendMonth),
    ...accountRows.map((r) => r.openedDate),
    ...martRows.map((r) => r.valueMonth),
  ];
  const axis = monthAxis(f.from, f.to, dataMonths);
  const monthly = axis.map((m) => {
    const k = monthKey(m);
    return {
      month: k,
      spend: round2(spendM.get(k) ?? 0),
      fundedAccounts: fundedM.get(k) ?? 0,
      contribution: round2(contribM.get(k) ?? 0),
    };
  });

  const byChannel = groupBy(rows, (r) => r.channelGroup);
  const channelSummary = Array.from(byChannel.entries())
    .map(([channel, list]) => {
      const spend = sumBy(list, (r) => r.spend);
      const funded = sumBy(list, (r) => r.fundedAccounts);
      const contribution = sumBy(list, (r) => r.contribution);
      return {
        channel,
        campaigns: list.length,
        spend: round2(spend),
        fundedAccounts: funded,
        cac: round2(safeDiv(spend, funded)),
        roi: round4(safeDiv(contribution - spend, spend)),
      };
    })
    .sort((a, b) => b.spend - a.spend);

  const res: CampaignsResponse = { rows, scatter, monthly, channelSummary };
  return NextResponse.json(res);
}
