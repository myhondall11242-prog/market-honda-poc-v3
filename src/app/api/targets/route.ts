import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import type { TargetsResponse } from "@/lib/api-types";
import {
  parseFilters,
  targetWhere,
  relationshipMartWhere,
  monthRange,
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

export async function GET(req: Request) {
  const f = await parseFilters(req);

  // Inline where-clauses for tables without a dedicated builder in filters.ts.
  const mr = monthRange(f);
  const stmWhere: Prisma.SalesTargetMonthlyWhereInput = {};
  if (f.product) stmWhere.productId = f.product;
  if (f.market) stmWhere.marketId = f.market;
  if (mr) stmWhere.targetMonth = mr;
  const ovrWhere: Prisma.RefSalesTargetOverrideWhereInput = {};
  if (f.product) ovrWhere.productId = f.product;
  if (f.market) ovrWhere.marketId = f.market;
  if (mr) ovrWhere.targetMonth = mr;

  const [martRows, stmRows, relMartRows, overrideRows, products, markets] = await Promise.all([
    db.salesTargetAttainmentMart.findMany({
      where: targetWhere(f),
      select: {
        targetMonth: true,
        productId: true,
        marketId: true,
        planVersion: true,
        targetFundedAccounts: true,
        targetContributionUsd: true,
        fundedAccounts: true,
      },
    }),
    db.salesTargetMonthly.findMany({
      where: stmWhere,
      select: { planVersion: true, targetFundedAccounts: true },
    }),
    db.relationshipValueMart.findMany({
      where: relationshipMartWhere(f),
      select: { valueMonth: true, netContributionUsd: true },
    }),
    db.refSalesTargetOverride.findMany({
      where: ovrWhere,
      select: {
        targetMonth: true,
        productId: true,
        marketId: true,
        overrideStatus: true,
        reason: true,
        selectedFundedAccounts: true,
      },
    }),
    db.product.findMany({ select: { productId: true, productName: true } }),
    db.market.findMany({ select: { marketId: true, marketDisplayName: true } }),
  ]);

  const productMap = new Map(products.map((p) => [p.productId, p]));
  const marketMap = new Map(markets.map((m) => [m.marketId, m]));

  // ---------- monthly aggregates ----------
  const monthTarget = new Map<string, number>();
  const monthActual = new Map<string, number>();
  const monthTargetContrib = new Map<string, number>();
  for (const r of martRows) {
    const k = monthKey(r.targetMonth);
    bump(monthTarget, k, r.targetFundedAccounts);
    bump(monthActual, k, r.fundedAccounts);
    bump(monthTargetContrib, k, r.targetContributionUsd);
  }
  const contribM = new Map<string, number>();
  for (const r of relMartRows) bump(contribM, monthKey(r.valueMonth), r.netContributionUsd);

  // ---------- KPIs ----------
  const targetFunded = sumBy(martRows, (r) => r.targetFundedAccounts);
  const actualFunded = sumBy(martRows, (r) => r.fundedAccounts);
  const attainment = safeDiv(actualFunded, targetFunded);
  const targetContribution = sumBy(martRows, (r) => r.targetContributionUsd);
  const gap = targetFunded - actualFunded;
  const monthsTotal = monthTarget.size;
  let monthsOnTrack = 0;
  for (const [k, t] of monthTarget) {
    if ((monthActual.get(k) ?? 0) >= t) monthsOnTrack++;
  }

  // ---------- monthly ----------
  const axis = monthAxis(
    f.from,
    f.to,
    [...martRows.map((r) => r.targetMonth), ...relMartRows.map((r) => r.valueMonth)]
  );
  const monthly = axis.map((m) => {
    const k = monthKey(m);
    const t = monthTarget.get(k) ?? 0;
    const a = monthActual.get(k) ?? 0;
    return {
      month: k,
      targetFunded: t,
      actualFunded: a,
      targetContribution: round2(monthTargetContrib.get(k) ?? 0),
      actualContribution: round2(contribM.get(k) ?? 0),
      attainment: round4(safeDiv(a, t)),
    };
  });

  // ---------- byProduct ----------
  const prodGroup = groupBy(martRows, (r) => r.productId);
  const byProduct = Array.from(prodGroup.entries())
    .map(([productId, rows]) => {
      const target = sumBy(rows, (r) => r.targetFundedAccounts);
      const actual = sumBy(rows, (r) => r.fundedAccounts);
      return {
        productId,
        product: productMap.get(productId)?.productName ?? productId,
        target,
        actual,
        attainment: round4(safeDiv(actual, target)),
        gap: target - actual,
      };
    })
    .sort((a, b) => b.actual - a.actual);

  // ---------- byMarket ----------
  const mktGroup = groupBy(martRows, (r) => r.marketId);
  const byMarket = Array.from(mktGroup.entries())
    .map(([marketId, rows]) => {
      const target = sumBy(rows, (r) => r.targetFundedAccounts);
      const actual = sumBy(rows, (r) => r.fundedAccounts);
      return {
        marketId,
        market: marketMap.get(marketId)?.marketDisplayName ?? marketId,
        target,
        actual,
        attainment: round4(safeDiv(actual, target)),
        gap: target - actual,
      };
    })
    .sort((a, b) => b.actual - a.actual);

  // ---------- overrides ----------
  const overrides = overrideRows
    .map((r) => ({
      month: monthKey(r.targetMonth),
      product: productMap.get(r.productId)?.productName ?? r.productId,
      market: marketMap.get(r.marketId)?.marketDisplayName ?? r.marketId,
      status: r.overrideStatus,
      reason: r.reason,
      amount: r.selectedFundedAccounts,
    }))
    .sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0))
    .slice(0, 20);

  // ---------- planVersions ----------
  const stmByPv = groupBy(stmRows, (r) => r.planVersion);
  const martByPv = groupBy(martRows, (r) => r.planVersion);
  const planVersions = Array.from(stmByPv.entries()).map(([planVersion, rows]) => ({
    planVersion,
    targetFunded: sumBy(rows, (r) => r.targetFundedAccounts),
    actualFunded: sumBy(martByPv.get(planVersion) ?? [], (r) => r.fundedAccounts),
  }));

  const res: TargetsResponse = {
    kpis: {
      targetFunded,
      actualFunded,
      attainment: round4(attainment),
      targetContribution: round2(targetContribution),
      gap,
      monthsOnTrack,
      monthsTotal,
    },
    monthly,
    byProduct,
    byMarket,
    overrides,
    planVersions,
  };
  return NextResponse.json(res);
}
