import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { CustomersResponse } from "@/lib/api-types";
import {
  parseFilters,
  spendWhere,
  leadWhere,
  accountWhere,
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

/** Fetch dim_customer attributes for a set of ids, chunked to keep SQL params small. */
async function fetchCustomers(ids: Set<string>) {
  const arr = Array.from(ids);
  const out: {
    customerId: string;
    segmentId: string;
    relationshipTenureMonths: number;
    digitalBankingFlag: boolean;
    emailOptIn: boolean;
  }[] = [];
  for (let i = 0; i < arr.length; i += 500) {
    const chunk = arr.slice(i, i + 500);
    const rows = await db.customer.findMany({
      where: { customerId: { in: chunk } },
      select: {
        customerId: true,
        segmentId: true,
        relationshipTenureMonths: true,
        digitalBankingFlag: true,
        emailOptIn: true,
      },
    });
    out.push(...rows);
  }
  return out;
}

export async function GET(req: Request) {
  const f = await parseFilters(req);

  const [
    martRows,
    leadRows,
    spendRows,
    relRows,
    relMartRows,
    segments,
    markets,
    products,
    campaigns,
    fundedNewRows,
  ] = await Promise.all([
    db.newFundedCustomersMart.findMany({
      where: newFundedWhere(f),
      select: {
        acquisitionMonth: true,
        productId: true,
        marketId: true,
        segmentId: true,
        campaignKey: true,
        newFundedCustomers: true,
      },
    }),
    db.crmLead.findMany({
      where: leadWhere(f),
      select: { campaignKey: true, customerId: true },
    }),
    db.campaignSpendMonthly.findMany({
      where: spendWhere(f),
      select: { spendUsd: true },
    }),
    db.relationshipMonthly.findMany({
      where: relationshipWhere(f),
      select: { customerId: true, netContributionUsd: true },
    }),
    db.relationshipValueMart.findMany({
      where: relationshipMartWhere(f),
      select: { productId: true, netContributionUsd: true },
    }),
    db.customerSegment.findMany({ orderBy: { segmentId: "asc" } }),
    db.market.findMany({
      select: { marketId: true, marketDisplayName: true, salesRegion: true },
    }),
    db.product.findMany({ select: { productId: true, productName: true } }),
    db.campaign.findMany({
      select: { campaignKey: true, campaignTitle: true, channelGroup: true },
    }),
    db.bankingAccount.findMany({
      where: { ...accountWhere(f), fundedFlag: true, newToBankFlag: true },
      select: { customerId: true },
    }),
  ]);

  // customer ids needed: funded NEW account owners + customers in relationship fact
  const neededIds = new Set<string>();
  for (const r of fundedNewRows) neededIds.add(r.customerId);
  for (const r of relRows) neededIds.add(r.customerId);
  const custRows = await fetchCustomers(neededIds);
  const custMap = new Map(custRows.map((c) => [c.customerId, c]));
  const segmentMap = new Map(segments.map((s) => [s.segmentId, s]));
  const marketMap = new Map(markets.map((m) => [m.marketId, m]));
  const productMap = new Map(products.map((p) => [p.productId, p]));
  const campaignMap = new Map(campaigns.map((c) => [c.campaignKey, c]));

  // ---------- KPIs ----------
  const newCustomers = sumBy(martRows, (r) => r.newFundedCustomers);
  const leadCustomerIds = new Set<string>();
  for (const r of leadRows) if (r.customerId) leadCustomerIds.add(r.customerId);
  const leadToCustomerRate = safeDiv(leadCustomerIds.size, leadRows.length);
  const totalSpend = sumBy(spendRows, (r) => r.spendUsd);
  const avgCac = safeDiv(totalSpend, newCustomers);

  const fundedNewIds = new Set(fundedNewRows.map((r) => r.customerId));
  let tenureSum = 0;
  let tenureCount = 0;
  let digitalCount = 0;
  let emailCount = 0;
  for (const id of fundedNewIds) {
    const c = custMap.get(id);
    if (!c) continue;
    tenureSum += c.relationshipTenureMonths;
    tenureCount++;
    if (c.digitalBankingFlag) digitalCount++;
    if (c.emailOptIn) emailCount++;
  }
  const avgTenureMonths = safeDiv(tenureSum, tenureCount);
  const digitalShare = safeDiv(digitalCount, tenureCount);
  const emailOptInRate = safeDiv(emailCount, tenureCount);

  // ---------- monthly ----------
  const newCustM = new Map<string, number>();
  for (const r of martRows) bump(newCustM, monthKey(r.acquisitionMonth), r.newFundedCustomers);
  const axis = monthAxis(
    f.from,
    f.to,
    martRows.map((r) => r.acquisitionMonth)
  );
  const monthly = axis.map((m) => {
    const k = monthKey(m);
    return { month: k, newFundedCustomers: newCustM.get(k) ?? 0 };
  });

  // ---------- bySegment ----------
  const segCustomers = new Map<string, number>();
  for (const r of martRows) bump(segCustomers, r.segmentId, r.newFundedCustomers);
  const segContrib = new Map<string, number>();
  for (const r of relRows) {
    const seg = custMap.get(r.customerId)?.segmentId;
    if (seg) bump(segContrib, seg, r.netContributionUsd);
  }
  const bySegment = Array.from(segCustomers.entries())
    .map(([segmentId, customers]) => {
      const s = segmentMap.get(segmentId);
      return {
        segmentId,
        segment: s?.segment ?? segmentId,
        segmentGroup: s?.segmentGroup ?? "Unknown",
        customers,
        share: round4(safeDiv(customers, newCustomers)),
        contribution: round2(segContrib.get(segmentId) ?? 0),
      };
    })
    .sort((a, b) => b.customers - a.customers);

  // ---------- byMarket ----------
  const mktCustomers = new Map<string, number>();
  for (const r of martRows) bump(mktCustomers, r.marketId, r.newFundedCustomers);
  const byMarket = Array.from(mktCustomers.entries())
    .map(([marketId, customers]) => {
      const m = marketMap.get(marketId);
      return {
        marketId,
        market: m?.marketDisplayName ?? marketId,
        customers,
        region: m?.salesRegion ?? "Unknown",
      };
    })
    .sort((a, b) => b.customers - a.customers);

  // ---------- byProduct ----------
  const prodCustomers = new Map<string, number>();
  for (const r of martRows) bump(prodCustomers, r.productId, r.newFundedCustomers);
  const prodContrib = new Map<string, number>();
  for (const r of relMartRows) bump(prodContrib, r.productId, r.netContributionUsd);
  const byProduct = Array.from(prodCustomers.entries())
    .map(([productId, customers]) => ({
      productId,
      product: productMap.get(productId)?.productName ?? productId,
      customers,
      contribution: round2(prodContrib.get(productId) ?? 0),
    }))
    .sort((a, b) => b.customers - a.customers);

  // ---------- byChannel ----------
  const chCustomers = new Map<string, number>();
  for (const r of martRows) {
    const ch = campaignMap.get(r.campaignKey)?.channelGroup ?? "Unknown";
    bump(chCustomers, ch, r.newFundedCustomers);
  }
  const byChannel = Array.from(chCustomers.entries())
    .map(([channel, customers]) => ({ channel, customers }))
    .sort((a, b) => b.customers - a.customers);

  // ---------- leadQuality ----------
  const leadByCmp = groupBy(
    leadRows.filter((r) => r.campaignKey !== null),
    (r) => r.campaignKey as string
  );
  const leadQuality = Array.from(leadByCmp.entries())
    .map(([campaignKey, rows]) => {
      const custIds = new Set<string>();
      for (const r of rows) if (r.customerId) custIds.add(r.customerId);
      const leads = rows.length;
      const customers = custIds.size;
      return {
        campaignKey,
        campaignTitle: campaignMap.get(campaignKey)?.campaignTitle ?? campaignKey,
        leads,
        customers,
        rate: round4(safeDiv(customers, leads)),
      };
    })
    .sort((a, b) => b.leads - a.leads)
    .slice(0, 12);

  // ---------- segments ----------
  const segmentsOut = segments.map((s) => ({
    segmentId: s.segmentId,
    segment: s.segment,
    segmentGroup: s.segmentGroup,
    description: s.segmentDescription,
    theme: s.suggestedMessageTheme,
    customers: segCustomers.get(s.segmentId) ?? 0,
  }));

  const res: CustomersResponse = {
    kpis: {
      newCustomers,
      leadToCustomerRate: round4(leadToCustomerRate),
      avgCac: round2(avgCac),
      avgTenureMonths: round2(avgTenureMonths),
      digitalShare: round4(digitalShare),
      emailOptInRate: round4(emailOptInRate),
    },
    monthly,
    bySegment,
    byMarket,
    byProduct,
    byChannel,
    leadQuality,
    segments: segmentsOut,
  };
  return NextResponse.json(res);
}
