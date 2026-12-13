// ============================================================
// GET /api/filters — global filter options (campaigns, platforms,
// markets, products, segments, date range) + gold_business totals.
// (FiltersResponse contract; see src/lib/api-types.ts)
// ============================================================
import { NextResponse } from "next/server";
import { db, getTableRowCounts } from "@/lib/db";
import type { FiltersResponse } from "@/lib/api-types";
import { parseFilters, campaignChannelGroups } from "@/lib/server/filters";
import { dateKey , withErrorHandler } from "@/lib/server/helpers";
import { GOLD_TABLES } from "@/lib/server/gold-tables";
import { mergePlatformIds } from "@/lib/server/platform-metrics";

export const dynamic = "force-dynamic";

export const GET = withErrorHandler("filters", async (req: Request) => {
  const f = await parseFilters(req); // filters ignored: this endpoint lists all options
  void f;

  const [campaignRows, platformRows, vendorPlatformRows, markets, products, segments, dateAgg, fundedAgg, groups, rowCounts] =
    await Promise.all([
      db.campaign.findMany({
        select: { campaignKey: true, campaignTitle: true, initiativeType: true },
      }),
      db.paidMediaDaily.findMany({ distinct: ["platform"], select: { platform: true } }),
      db.vendorMediaDaily.findMany({ distinct: ["platform"], select: { platform: true } }),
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
      db.vendorMediaDaily.aggregate({ _min: { reportDate: true }, _max: { reportDate: true } }),
      db.newFundedCustomersMonthly.aggregate({ _sum: { newFundedCustomers: true } }),
      campaignChannelGroups(),
      getTableRowCounts(),
    ]);
  const campaigns = campaignRows
    .map((c) => ({
      campaignKey: c.campaignKey,
      campaignTitle: c.campaignTitle,
      initiativeType: c.initiativeType,
      channelGroup: groups.get(c.campaignKey) ?? "Paid Digital",
    }))
    .sort((a, b) => (a.campaignKey < b.campaignKey ? -1 : a.campaignKey > b.campaignKey ? 1 : 0));

  const modelPlatformIds = platformRows.map((p) => p.platform);
  const vendorPlatformIds = vendorPlatformRows.map((p) => p.platform);
  const platforms = mergePlatformIds(vendorPlatformIds, modelPlatformIds);

  let goldRows = 0;
  for (const count of rowCounts.values()) goldRows += count;

  const res: FiltersResponse = {
    campaigns,
    platforms,
    markets,
    products,
    segments,
    dateRange: {
      min: dateAgg._min.reportDate ? dateKey(dateAgg._min.reportDate) : "",
      max: dateAgg._max.reportDate ? dateKey(dateAgg._max.reportDate) : "",
    },
    totals: {
      campaigns: campaigns.length,
      tables: Object.keys(GOLD_TABLES).length,
      goldRows,
      fundedAccounts: fundedAgg._sum.newFundedCustomers ?? 0,
    },
  };
  return NextResponse.json(res);
});
