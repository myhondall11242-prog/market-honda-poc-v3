// ============================================================
// GET /api/ecom — E-commerce orders, products and campaign ROAS
// (EcomResponse contract; see src/lib/api-types.ts)
// ============================================================
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { EcomResponse } from "@/lib/api-types";
import { parseFilters, ecomOrderWhere, spendWhere } from "@/lib/server/filters";
import { monthKey, safeDiv, round2, round4, groupBy, bump, sumBy } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

/** Statuses excluded from net sales / net revenue. */
const NET_EXCLUDED = new Set(["Cancelled", "Returned", "Refunded"]);
/** Max order ids per `in` query when fetching order items. */
const ITEM_CHUNK = 500;

export async function GET(req: Request) {
  const f = await parseFilters(req);

  const [orders, products, spendRows, campaigns] = await Promise.all([
    db.ecomOrder.findMany({
      where: ecomOrderWhere(f),
      select: {
        orderId: true,
        campaignKey: true,
        orderTs: true,
        orderStatus: true,
        paymentMethod: true,
        orderTotal: true,
      },
    }),
    db.ecomProduct.findMany({
      select: { sku: true, productName: true, category: true, unitCostUsd: true },
    }),
    db.campaignSpendMonthly.findMany({
      where: spendWhere(f),
      select: { campaignKey: true, spendUsd: true },
    }),
    db.campaign.findMany({ select: { campaignKey: true, campaignTitle: true } }),
  ]);

  // Items for the filtered orders, fetched in bounded `in` chunks.
  const orderIds = orders.map((o) => o.orderId);
  const items: { orderId: string; sku: string; quantity: number; salePrice: number }[] = [];
  for (let i = 0; i < orderIds.length; i += ITEM_CHUNK) {
    const chunk = orderIds.slice(i, i + ITEM_CHUNK);
    const rows = await db.ecomOrderItem.findMany({
      where: { orderId: { in: chunk } },
      select: { orderId: true, sku: true, quantity: true, salePrice: true },
    });
    items.push(...rows);
  }

  const campaignTitle = new Map(campaigns.map((c) => [c.campaignKey, c.campaignTitle]));
  const productBySku = new Map(products.map((p) => [p.sku, p]));

  const netOrders = orders.filter((o) => !NET_EXCLUDED.has(o.orderStatus));
  const netOrderIds = new Set(netOrders.map((o) => o.orderId));
  const netItems = items.filter((it) => netOrderIds.has(it.orderId));

  // ---------- campaign spend map (only campaigns with orders are kept) ----------
  const spendByCampaign = new Map<string, number>();
  for (const r of spendRows) bump(spendByCampaign, r.campaignKey, r.spendUsd);

  // ---------- KPIs ----------
  const grossSales = sumBy(orders, (o) => o.orderTotal);
  const netSales = sumBy(netOrders, (o) => o.orderTotal);
  const returnedCount = orders.filter(
    (o) => o.orderStatus === "Returned" || o.orderStatus === "Refunded"
  ).length;
  const unitsSold = sumBy(netItems, (it) => it.quantity);

  // ---------- byCampaign (attributed orders only) ----------
  const attributed = orders.filter((o) => o.campaignKey !== null);
  const attributedGroups = groupBy(attributed, (o) => o.campaignKey as string);
  const byCampaign = Array.from(attributedGroups.entries())
    .map(([key, rows]) => {
      const campNetOrders = rows.filter((o) => !NET_EXCLUDED.has(o.orderStatus));
      const revenue = sumBy(campNetOrders, (o) => o.orderTotal);
      const spend = spendByCampaign.get(key) ?? 0;
      return {
        campaignKey: key,
        campaignTitle: campaignTitle.get(key) ?? key,
        orders: rows.length,
        revenue: round2(revenue),
        aov: round2(safeDiv(revenue, campNetOrders.length)),
        spend: round2(spend),
        roas: round2(safeDiv(revenue, spend)),
      };
    })
    .sort((a, b) => b.revenue - a.revenue);

  // E-commerce spend: campaign spend restricted to campaigns that have orders.
  let ecomSpend = 0;
  for (const key of attributedGroups.keys()) ecomSpend += spendByCampaign.get(key) ?? 0;

  const kpis: EcomResponse["kpis"] = {
    orders: orders.length,
    netSales: round2(netSales),
    aov: round2(safeDiv(netSales, netOrders.length)),
    returnRate: round4(safeDiv(returnedCount, orders.length)),
    roas: round2(safeDiv(netSales, ecomSpend)),
    ecomSpend: round2(ecomSpend),
    unitsSold,
  };

  // ---------- monthly ----------
  const monthly = Array.from(groupBy(orders, (o) => monthKey(o.orderTs)).entries())
    .map(([month, rows]) => ({
      month,
      orders: rows.length,
      gross: round2(sumBy(rows, (o) => o.orderTotal)),
      net: round2(sumBy(rows.filter((o) => !NET_EXCLUDED.has(o.orderStatus)), (o) => o.orderTotal)),
    }))
    .sort((a, b) => a.month.localeCompare(b.month));

  // ---------- status mix ----------
  const statusMix = Array.from(groupBy(orders, (o) => o.orderStatus).entries())
    .map(([status, rows]) => ({
      status,
      orders: rows.length,
      amount: round2(sumBy(rows, (o) => o.orderTotal)),
    }))
    .sort((a, b) => b.orders - a.orders);

  // ---------- categories (net orders only) ----------
  const catStats = new Map<string, { revenue: number; units: number; orderIds: Set<string> }>();
  for (const it of netItems) {
    const category = productBySku.get(it.sku)?.category ?? "Unknown";
    const entry = catStats.get(category) ?? { revenue: 0, units: 0, orderIds: new Set<string>() };
    entry.revenue += it.salePrice * it.quantity;
    entry.units += it.quantity;
    entry.orderIds.add(it.orderId);
    catStats.set(category, entry);
  }
  const categories = Array.from(catStats.entries())
    .map(([category, e]) => ({
      category,
      revenue: round2(e.revenue),
      units: e.units,
      orders: e.orderIds.size,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  // ---------- top products (net orders only) ----------
  const skuStats = new Map<string, { units: number; revenue: number; cost: number }>();
  for (const it of netItems) {
    const entry = skuStats.get(it.sku) ?? { units: 0, revenue: 0, cost: 0 };
    const unitCost = productBySku.get(it.sku)?.unitCostUsd ?? 0;
    entry.units += it.quantity;
    entry.revenue += it.salePrice * it.quantity;
    entry.cost += unitCost * it.quantity;
    skuStats.set(it.sku, entry);
  }
  const topProducts = Array.from(skuStats.entries())
    .map(([sku, e]) => ({
      sku,
      name: productBySku.get(sku)?.productName ?? sku,
      category: productBySku.get(sku)?.category ?? "Unknown",
      units: e.units,
      revenue: round2(e.revenue),
      margin: round4(safeDiv(e.revenue - e.cost, e.revenue)),
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 12);

  // ---------- payment methods ----------
  const payments = Array.from(groupBy(orders, (o) => o.paymentMethod).entries())
    .map(([method, rows]) => ({
      method,
      orders: rows.length,
      amount: round2(
        sumBy(rows.filter((o) => !NET_EXCLUDED.has(o.orderStatus)), (o) => o.orderTotal)
      ),
    }))
    .sort((a, b) => b.amount - a.amount);

  const res: EcomResponse = {
    kpis,
    monthly,
    statusMix,
    categories,
    topProducts,
    byCampaign,
    payments,
  };
  return NextResponse.json(res);
}
