// ============================================================
// GET /api/customers — Customer base & acquisition analytics
// (CustomersResponse contract; see src/lib/api-types.ts)
// Sources (gold_business): mart_new_funded_customers_monthly,
// dim_customer, dim_customer_segment, dim_market, dim_product,
// mart_demo_submission_funnel, mart_demo_paid_media_daily,
// mart_demo_relationship_value_monthly +
// campaignChannelGroups() for the channel rollup.
// ============================================================
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { executeSql, getDatabricksConfig, qualifyTable, type SqlParamValue } from "@/lib/databricks";
import type { CustomersResponse } from "@/lib/api-types";
import {
  parseFilters,
  newFundedWhere,
  funnelWhere,
  paidMediaWhere,
  relWhere,
  campaignChannelGroups,
} from "@/lib/server/filters";
import {
  monthKey,
  safeDiv,
  round2,
  round4,
  groupBy,
  bump,
  sumBy,
  withErrorHandler,
} from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

export const GET = withErrorHandler("customers", async (req: Request) => {
  const f = await parseFilters(req);
  const cfg = getDatabricksConfig();

  // dim_customer: segment + market filters apply; product filters do
  // not (customers are not product-scoped). Push aggregation to SQL.
  const custClauses: string[] = [];
  const custParams: Record<string, SqlParamValue> = {};
  if (f.segment) {
    custClauses.push("segment_id = :segmentId");
    custParams.segmentId = f.segment;
  }
  if (f.market) {
    custClauses.push("market_id = :marketId");
    custParams.marketId = f.market;
  }
  const custWhereSql = custClauses.length ? ` WHERE ${custClauses.join(" AND ")}` : "";
  const custTbl = qualifyTable("dim_customer", cfg);

  const [
    nfRows,
    custKpiRows,
    custSegRows,
    custMktRows,
    segDim,
    markets,
    products,
    funnelRows,
    paidRows,
    relRows,
    groups,
  ] = await Promise.all([
    db.newFundedCustomersMonthly.findMany({
      where: newFundedWhere(f),
      select: {
        acquisitionMonth: true,
        productId: true,
        marketId: true,
        resolvedCampaignKey: true,
        newFundedCustomers: true,
      },
    }),
    executeSql<{
      cust_count: number | bigint;
      tenure_sum: number | string;
      digital_count: number | bigint;
      opt_in_count: number | bigint;
    }>(
      `SELECT COUNT(*) AS cust_count,
              COALESCE(SUM(relationship_tenure_months), 0) AS tenure_sum,
              COALESCE(SUM(CASE WHEN digital_banking_flag THEN 1 ELSE 0 END), 0) AS digital_count,
              COALESCE(SUM(CASE WHEN email_marketing_permission THEN 1 ELSE 0 END), 0) AS opt_in_count
       FROM ${custTbl}${custWhereSql}`,
      custParams
    ),
    executeSql<{ segment_id: string; segment: string; customers: number | bigint }>(
      `SELECT segment_id, MAX(segment) AS segment, COUNT(*) AS customers
       FROM ${custTbl}${custWhereSql}
       GROUP BY segment_id`,
      custParams
    ),
    executeSql<{ market_id: string; region_id: string; customers: number | bigint }>(
      `SELECT market_id, MAX(region_id) AS region_id, COUNT(*) AS customers
       FROM ${custTbl}${custWhereSql}
       GROUP BY market_id`,
      custParams
    ),
    db.customerSegment.findMany(),
    db.market.findMany({ select: { marketId: true, marketDisplayName: true } }),
    db.product.findMany({ select: { productId: true, productName: true } }),
    db.submissionFunnelMart.findMany({
      where: funnelWhere(f),
      select: {
        campaignKey: true,
        campaignName: true,
        submissionsWithLeads: true,
        submissionsWithFundedAccounts: true,
      },
    }),
    db.paidMediaDaily.findMany({
      where: paidMediaWhere(f),
      select: { spendUsd: true },
    }),
    db.relationshipValueMonthly.findMany({
      where: relWhere(f),
      select: { productId: true, netRelationshipContributionUsd: true },
    }),
    campaignChannelGroups(),
  ]);

  const segDimMap = new Map(segDim.map((s) => [s.segmentId, s]));
  const marketName = new Map(markets.map((m) => [m.marketId, m.marketDisplayName]));
  const productName = new Map(products.map((p) => [p.productId, p.productName]));
  const channelOf = (key: string): string => groups.get(key) ?? "Other";

  // ---------- KPIs ----------
  const newCustomers = sumBy(nfRows, (r) => r.newFundedCustomers);
  const funnelLeads = sumBy(funnelRows, (r) => r.submissionsWithLeads);
  const funnelFunded = sumBy(funnelRows, (r) => r.submissionsWithFundedAccounts);
  const paidSpend = sumBy(paidRows, (r) => r.spendUsd);
  const custKpi = custKpiRows[0];
  const custCount = Number(custKpi?.cust_count ?? 0);
  const tenureAvg = custCount ? Number(custKpi?.tenure_sum ?? 0) / custCount : 0;
  const digitalCount = Number(custKpi?.digital_count ?? 0);
  const optInCount = Number(custKpi?.opt_in_count ?? 0);

  const kpis: CustomersResponse["kpis"] = {
    newCustomers,
    leadToCustomerRate: round4(safeDiv(funnelFunded, funnelLeads)),
    avgCac: round2(safeDiv(paidSpend, newCustomers)),
    avgTenureMonths: round2(tenureAvg),
    digitalShare: round4(safeDiv(digitalCount, custCount)),
    emailOptInRate: round4(safeDiv(optInCount, custCount)),
  };

  // ---------- monthly new funded customers ----------
  const monthly = Array.from(groupBy(nfRows, (r) => monthKey(r.acquisitionMonth)).entries())
    .map(([month, rows]) => ({
      month,
      newFundedCustomers: sumBy(rows, (r) => r.newFundedCustomers),
    }))
    .sort((a, b) => a.month.localeCompare(b.month));

  // ---------- customer base by segment / market ----------
  const bySegment = custSegRows
    .map((r) => {
      const count = Number(r.customers ?? 0);
      return {
        segmentId: String(r.segment_id),
        segment: String(r.segment ?? r.segment_id),
        segmentGroup: segDimMap.get(String(r.segment_id))?.segmentGroup ?? "",
        customers: count,
        share: round4(safeDiv(count, custCount)),
      };
    })
    .sort((a, b) => b.customers - a.customers);

  const byMarket = custMktRows
    .map((r) => ({
      marketId: String(r.market_id),
      market: marketName.get(String(r.market_id)) ?? String(r.market_id),
      customers: Number(r.customers ?? 0),
      region: String(r.region_id ?? ""),
    }))
    .sort((a, b) => b.customers - a.customers);

  // ---------- new funded by product / channel ----------
  const contribByProduct = new Map<string, number>();
  for (const r of relRows) bump(contribByProduct, r.productId, r.netRelationshipContributionUsd);
  const byProduct = Array.from(groupBy(nfRows, (r) => r.productId).entries())
    .map(([productId, rows]) => ({
      productId,
      product: productName.get(productId) ?? productId,
      customers: sumBy(rows, (r) => r.newFundedCustomers),
      contribution: round2(contribByProduct.get(productId) ?? 0),
    }))
    .sort((a, b) => b.customers - a.customers);

  const customersByChannel = new Map<string, number>();
  for (const r of nfRows) {
    if (r.resolvedCampaignKey === null) continue;
    bump(customersByChannel, channelOf(r.resolvedCampaignKey), r.newFundedCustomers);
  }
  const byChannel = Array.from(customersByChannel.entries())
    .map(([channel, customers]) => ({ channel, customers }))
    .sort((a, b) => b.customers - a.customers);

  // ---------- lead quality by campaign ----------
  const leadQuality = Array.from(
    groupBy(
      funnelRows.filter((r) => r.campaignKey !== "UNATTRIBUTED"),
      (r) => r.campaignKey
    ).entries()
  )
    .map(([campaignKey, rows]) => {
      const leads = sumBy(rows, (r) => r.submissionsWithLeads);
      const customers = sumBy(rows, (r) => r.submissionsWithFundedAccounts);
      return {
        campaignKey,
        campaignTitle: rows[0].campaignName,
        leads,
        customers,
        rate: round4(safeDiv(customers, leads)),
      };
    })
    .sort((a, b) => b.leads - a.leads);

  // ---------- segment registry ----------
  const custBySegId = new Map<string, number>();
  for (const r of custSegRows) custBySegId.set(String(r.segment_id), Number(r.customers ?? 0));
  const segments = segDim
    .map((s) => ({
      segmentId: s.segmentId,
      segment: s.segment,
      segmentGroup: s.segmentGroup,
      description: s.segmentDescription,
      theme: s.suggestedMessageTheme,
      customers: custBySegId.get(s.segmentId) ?? 0,
    }))
    .sort((a, b) => a.segmentId.localeCompare(b.segmentId));

  const res: CustomersResponse = {
    kpis,
    monthly,
    bySegment,
    byMarket,
    byProduct,
    byChannel,
    leadQuality,
    segments,
  };
  return NextResponse.json(res);
});
