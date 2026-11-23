import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { FiltersResponse } from "@/lib/api-types";
import { dateKey } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

export async function GET() {
  const [campaigns, markets, products, segments, catalog, dateDim, fundedAccounts] =
    await Promise.all([
      db.campaign.findMany({
        orderBy: { campaignKey: "asc" },
        select: {
          campaignKey: true,
          campaignTitle: true,
          channelGroup: true,
          initiativeType: true,
          platform: true,
        },
      }),
      db.market.findMany({
        orderBy: { marketId: "asc" },
        select: { marketId: true, marketDisplayName: true, regionId: true },
      }),
      db.product.findMany({
        orderBy: { productId: "asc" },
        select: { productId: true, productName: true, productCategory: true },
      }),
      db.customerSegment.findMany({
        orderBy: { segmentId: "asc" },
        select: { segmentId: true, segment: true, segmentGroup: true },
      }),
      db.goldEntityCatalog.findMany({ select: { rowCount: true } }),
      db.dateDim.findMany({ select: { calendarDate: true }, orderBy: { calendarDate: "asc" } }),
      db.bankingAccount.count({ where: { fundedFlag: true } }),
    ]);

  const platforms = Array.from(
    new Set(campaigns.map((c) => c.platform).filter((p): p is string => p !== null))
  ).sort();

  const goldRows = catalog.reduce((s, c) => s + c.rowCount, 0);

  const res: FiltersResponse = {
    campaigns,
    platforms,
    markets,
    products,
    segments,
    dateRange: {
      min: dateDim.length ? dateKey(dateDim[0].calendarDate) : "2024-01-01",
      max: dateDim.length ? dateKey(dateDim[dateDim.length - 1].calendarDate) : "2025-06-30",
    },
    totals: {
      campaigns: campaigns.length,
      tables: catalog.length,
      goldRows,
      fundedAccounts,
    },
  };
  return NextResponse.json(res);
}
