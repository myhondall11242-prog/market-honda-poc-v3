import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { ContributionResponse } from "@/lib/api-types";
import {
  parseFilters,
  spendWhere,
  relationshipWhere,
  relationshipMartWhere,
  newFundedWhere,
} from "@/lib/server/filters";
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

/** Months elapsed between two "YYYY-MM" keys, inclusive of the end month (min 1). */
function monthsInclusive(fromKey: string, toKey: string): number {
  const [fy, fm] = fromKey.split("-").map(Number);
  const [ty, tm] = toKey.split("-").map(Number);
  if (!Number.isFinite(fy) || !Number.isFinite(fm) || !Number.isFinite(ty) || !Number.isFinite(tm)) return 1;
  return Math.max(1, (ty - fy) * 12 + (tm - fm) + 1);
}

export async function GET(req: Request) {
  const f = await parseFilters(req);

  const [relRows, martRows, spendRows, cohortRows, products, markets, campaigns] =
    await Promise.all([
      db.relationshipMonthly.findMany({
        where: relationshipWhere(f),
        select: {
          customerId: true,
          valueSnapshotMonth: true,
          productId: true,
          marketId: true,
          interestIncomeUsd: true,
          feeIncomeUsd: true,
          netContributionUsd: true,
        },
      }),
      db.relationshipValueMart.findMany({
        where: relationshipMartWhere(f),
        select: {
          campaignKey: true,
          campaignName: true,
          valueMonth: true,
          netContributionUsd: true,
        },
      }),
      db.campaignSpendMonthly.findMany({
        where: spendWhere(f),
        select: { campaignKey: true, spendMonth: true, spendUsd: true },
      }),
      db.newFundedCustomersMart.findMany({
        where: newFundedWhere(f),
        select: { acquisitionMonth: true },
      }),
      db.product.findMany({ select: { productId: true, productName: true } }),
      db.market.findMany({ select: { marketId: true, marketDisplayName: true } }),
      db.campaign.findMany({ select: { campaignKey: true, campaignTitle: true } }),
    ]);

  const productMap = new Map(products.map((p) => [p.productId, p]));
  const marketMap = new Map(markets.map((m) => [m.marketId, m]));
  const campaignMap = new Map(campaigns.map((c) => [c.campaignKey, c]));

  // ---------- monthly maps ----------
  const interestM = new Map<string, number>();
  const feesM = new Map<string, number>();
  const netM = new Map<string, number>();
  for (const r of relRows) {
    const k = monthKey(r.valueSnapshotMonth);
    bump(interestM, k, r.interestIncomeUsd);
    bump(feesM, k, r.feeIncomeUsd);
    bump(netM, k, r.netContributionUsd);
  }
  const spendM = new Map<string, number>();
  for (const r of spendRows) bump(spendM, monthKey(r.spendMonth), r.spendUsd);
  const contribM = new Map<string, number>();
  for (const r of martRows) bump(contribM, monthKey(r.valueMonth), r.netContributionUsd);

  // ---------- KPIs ----------
  const netContribution = sumBy(relRows, (r) => r.netContributionUsd);
  const custIds = new Set(relRows.map((r) => r.customerId));
  const perCustomer = safeDiv(netContribution, custIds.size);
  const interestIncome = sumBy(relRows, (r) => r.interestIncomeUsd);
  const feeIncome = sumBy(relRows, (r) => r.feeIncomeUsd);
  const spend = sumBy(spendRows, (r) => r.spendUsd);
  const roi = safeDiv(netContribution - spend, spend);
  const observedMonths = new Set(relRows.map((r) => monthKey(r.valueSnapshotMonth))).size;
  const estimated36m = observedMonths > 0 ? (netContribution / observedMonths) * 36 : 0;

  // payback: first month (1-based) where cumulative net >= cumulative spend
  const payAxis = monthAxis(
    f.from,
    f.to,
    [
      ...spendRows.map((r) => r.spendMonth),
      ...relRows.map((r) => r.valueSnapshotMonth),
    ]
  );
  let cumNet = 0;
  let cumSpend = 0;
  let paybackMonths = -1;
  for (let i = 0; i < payAxis.length; i++) {
    const k = monthKey(payAxis[i]);
    cumNet += netM.get(k) ?? 0;
    cumSpend += spendM.get(k) ?? 0;
    if ((cumNet > 0 || cumSpend > 0) && cumNet >= cumSpend) {
      paybackMonths = i + 1;
      break;
    }
  }
  if (paybackMonths === -1) {
    paybackMonths = netContribution > 0 ? round2(observedMonths * safeDiv(spend, netContribution)) : -1;
  }

  // ---------- monthly ----------
  const axis = monthAxis(
    f.from,
    f.to,
    relRows.map((r) => r.valueSnapshotMonth)
  );
  const monthly = axis.map((m) => {
    const k = monthKey(m);
    return {
      month: k,
      interest: round2(interestM.get(k) ?? 0),
      fees: round2(feesM.get(k) ?? 0),
      net: round2(netM.get(k) ?? 0),
    };
  });

  // ---------- byProduct ----------
  const prodGroup = groupBy(relRows, (r) => r.productId);
  const byProduct = Array.from(prodGroup.entries())
    .map(([productId, rows]) => {
      const customers = new Set(rows.map((r) => r.customerId)).size;
      const contribution = sumBy(rows, (r) => r.netContributionUsd);
      return {
        productId,
        product: productMap.get(productId)?.productName ?? productId,
        customers,
        monthlyPerCustomer: round2(safeDiv(safeDiv(contribution, customers), observedMonths)),
        contribution: round2(contribution),
      };
    })
    .sort((a, b) => b.contribution - a.contribution);

  // ---------- byMarket ----------
  const mktGroup = groupBy(relRows, (r) => r.marketId);
  const byMarket = Array.from(mktGroup.entries())
    .map(([marketId, rows]) => ({
      marketId,
      market: marketMap.get(marketId)?.marketDisplayName ?? marketId,
      contribution: round2(sumBy(rows, (r) => r.netContributionUsd)),
      customers: new Set(rows.map((r) => r.customerId)).size,
    }))
    .sort((a, b) => b.contribution - a.contribution);

  // ---------- byCampaign + scatter ----------
  const spendByCmp = new Map<string, number>();
  for (const r of spendRows) bump(spendByCmp, r.campaignKey, r.spendUsd);
  const cmpGroup = groupBy(martRows, (r) => r.campaignKey);
  const byCampaign = Array.from(cmpGroup.entries())
    .map(([campaignKey, rows]) => {
      const cSpend = spendByCmp.get(campaignKey) ?? 0;
      const contribution = sumBy(rows, (r) => r.netContributionUsd);
      const campaignMonths = new Set(rows.map((r) => monthKey(r.valueMonth))).size;
      return {
        campaignKey,
        campaignTitle:
          campaignMap.get(campaignKey)?.campaignTitle ?? rows[0]?.campaignName ?? campaignKey,
        spend: round2(cSpend),
        contribution: round2(contribution),
        roi: round4(safeDiv(contribution - cSpend, cSpend)),
        estimated36m: round2(campaignMonths > 0 ? (contribution / campaignMonths) * 36 : 0),
      };
    })
    .sort((a, b) => b.contribution - a.contribution);

  const scatter = byCampaign.map((r) => ({
    campaignKey: r.campaignKey,
    campaignTitle: r.campaignTitle,
    spend: r.spend,
    contribution: r.contribution,
    roi: r.roi,
  }));

  // ---------- cohort ----------
  const cohortMonths = Array.from(
    new Set(cohortRows.map((r) => monthKey(r.acquisitionMonth)))
  ).sort();
  const allMonthKeys = new Set<string>([
    ...spendM.keys(),
    ...contribM.keys(),
    ...cohortMonths,
  ]);
  const firstDataMonth = Array.from(allMonthKeys).sort()[0];
  const cohort = cohortMonths.map((k) => {
    let cumSpendK = 0;
    let cumContribK = 0;
    for (const [mk, v] of spendM) if (mk <= k) cumSpendK += v;
    for (const [mk, v] of contribM) if (mk <= k) cumContribK += v;
    const monthsElapsed = firstDataMonth ? monthsInclusive(firstDataMonth, k) : 1;
    return {
      cohortMonth: k,
      cumulativeSpend: round2(cumSpendK),
      cumulativeContribution: round2(cumContribK),
      estimated36m: round2((cumContribK / monthsElapsed) * 36),
    };
  });

  const res: ContributionResponse = {
    kpis: {
      netContribution: round2(netContribution),
      perCustomer: round2(perCustomer),
      interestIncome: round2(interestIncome),
      feeIncome: round2(feeIncome),
      roi: round4(roi),
      estimated36m: round2(estimated36m),
      paybackMonths,
    },
    monthly,
    byProduct,
    byMarket,
    byCampaign,
    scatter,
    cohort,
  };
  return NextResponse.json(res);
}
