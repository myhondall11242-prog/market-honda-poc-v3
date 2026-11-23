import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { PaidMediaResponse } from "@/lib/api-types";
import {
  parseFilters,
  deliveryWhere,
  submissionWhere,
  vendorDeliveryWhere,
  accountWhere,
} from "@/lib/server/filters";
import {
  dateKey,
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

  const [deliveryRows, vendorRows, subRows, fundedRefs, campaigns] = await Promise.all([
    db.paidAdDeliveryDaily.findMany({
      where: deliveryWhere(f),
      select: {
        adId: true,
        reportDate: true,
        impressions: true,
        linkClicks: true,
        responseSubmissions: true,
        spendUsd: true,
        platform: true,
        campaignKey: true,
        format: true,
      },
    }),
    db.vendorDelivery.findMany({
      where: vendorDeliveryWhere(f),
      select: {
        campaignKey: true,
        platform: true,
        reportedReach: true,
        reportedImpressions: true,
        spendAmount: true,
      },
    }),
    db.paidSubmission.findMany({
      where: submissionWhere(f),
      select: { platform: true, accountId: true },
    }),
    db.bankingAccount.findMany({
      where: { ...accountWhere(f), fundedFlag: true },
      select: { accountRef: true },
    }),
    db.campaign.findMany({ select: { campaignKey: true, campaignTitle: true } }),
  ]);

  const campaignTitle = new Map(campaigns.map((c) => [c.campaignKey, c.campaignTitle]));
  const fundedSet = new Set(fundedRefs.map((r) => r.accountRef));

  // Funded submissions by platform (overview funded-set pattern).
  const fundedSubsByPlatform = new Map<string, number>();
  for (const r of subRows) {
    if (r.accountId && fundedSet.has(r.accountId)) bump(fundedSubsByPlatform, r.platform, 1);
  }

  // ---------- KPIs ----------
  const spend = sumBy(deliveryRows, (r) => r.spendUsd);
  const impressions = sumBy(deliveryRows, (r) => r.impressions);
  const clicks = sumBy(deliveryRows, (r) => r.linkClicks);
  const conversions = sumBy(deliveryRows, (r) => r.responseSubmissions);

  // Unique reach: vendor grain is campaignKey+platform+reportDate+device, so
  // approximate uniques with MAX reportedReach per campaignKey+platform, then
  // sum those maxes.
  const reachAgg = new Map<
    string,
    { campaignKey: string; platform: string; maxReach: number; impressions: number }
  >();
  for (const r of vendorRows) {
    const k = `${r.campaignKey}||${r.platform}`;
    let a = reachAgg.get(k);
    if (!a) {
      a = { campaignKey: r.campaignKey, platform: r.platform, maxReach: 0, impressions: 0 };
      reachAgg.set(k, a);
    }
    if (r.reportedReach > a.maxReach) a.maxReach = r.reportedReach;
    a.impressions += r.reportedImpressions;
  }
  const uniqueReach = sumBy([...reachAgg.values()], (a) => a.maxReach);

  const kpis: PaidMediaResponse["kpis"] = {
    spend: round2(spend),
    impressions,
    clicks,
    ctr: round4(safeDiv(clicks, impressions)),
    cpc: round2(safeDiv(spend, clicks)),
    cpm: round2(safeDiv(spend, impressions) * 1000),
    conversions,
    cpConv: round2(safeDiv(spend, conversions)),
    uniqueReach,
    frequency: round2(safeDiv(impressions, uniqueReach)),
  };

  // ---------- platform ----------
  const delByPlatform = groupBy(deliveryRows, (r) => r.platform);
  const platform = Array.from(delByPlatform.entries())
    .map(([p, rows]) => {
      const pSpend = sumBy(rows, (r) => r.spendUsd);
      const pImpr = sumBy(rows, (r) => r.impressions);
      const pClicks = sumBy(rows, (r) => r.linkClicks);
      const pFunded = fundedSubsByPlatform.get(p) ?? 0;
      return {
        platform: p,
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

  // ---------- daily ----------
  const delByDate = groupBy(deliveryRows, (r) => dateKey(r.reportDate));
  const daily = Array.from(delByDate.entries())
    .map(([date, rows]) => ({
      date,
      spend: round2(sumBy(rows, (r) => r.spendUsd)),
      impressions: sumBy(rows, (r) => r.impressions),
      clicks: sumBy(rows, (r) => r.linkClicks),
    }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  // ---------- format ----------
  const delByFormat = groupBy(deliveryRows, (r) => r.format);
  const format = Array.from(delByFormat.entries())
    .map(([fmt, rows]) => {
      const fmtSpend = sumBy(rows, (r) => r.spendUsd);
      const fmtImpr = sumBy(rows, (r) => r.impressions);
      const fmtClicks = sumBy(rows, (r) => r.linkClicks);
      return {
        format: fmt,
        spend: round2(fmtSpend),
        impressions: fmtImpr,
        clicks: fmtClicks,
        ctr: round4(safeDiv(fmtClicks, fmtImpr)),
        cpc: round2(safeDiv(fmtSpend, fmtClicks)),
        submissions: sumBy(rows, (r) => r.responseSubmissions),
      };
    })
    .sort((a, b) => b.spend - a.spend);

  // ---------- reach (vendor-reported, per campaign+platform) ----------
  const reach = Array.from(reachAgg.values())
    .map((a) => ({
      campaignKey: a.campaignKey,
      campaignTitle: campaignTitle.get(a.campaignKey) ?? a.campaignKey,
      platform: a.platform,
      uniqueReach: a.maxReach,
      impressions: a.impressions,
      frequency: round2(safeDiv(a.impressions, a.maxReach)),
    }))
    .sort((a, b) => b.uniqueReach - a.uniqueReach || b.impressions - a.impressions)
    .slice(0, 15);

  // ---------- ads ----------
  const delByAd = groupBy(deliveryRows, (r) => r.adId);
  const ads = Array.from(delByAd.entries())
    .map(([adId, rows]) => {
      const first = rows[0];
      const adSpend = sumBy(rows, (r) => r.spendUsd);
      const adImpr = sumBy(rows, (r) => r.impressions);
      const adClicks = sumBy(rows, (r) => r.linkClicks);
      return {
        adId,
        campaignKey: first.campaignKey,
        campaignTitle: campaignTitle.get(first.campaignKey) ?? first.campaignKey,
        platform: first.platform,
        format: first.format,
        impressions: adImpr,
        clicks: adClicks,
        ctr: round4(safeDiv(adClicks, adImpr)),
        spend: round2(adSpend),
        submissions: sumBy(rows, (r) => r.responseSubmissions),
      };
    })
    .sort((a, b) => b.spend - a.spend)
    .slice(0, 20);

  // ---------- vendor vs model ----------
  const modelSpendByPlatform = new Map<string, number>();
  for (const r of deliveryRows) bump(modelSpendByPlatform, r.platform, r.spendUsd);
  const vendorSpendByPlatform = new Map<string, number>();
  for (const r of vendorRows) bump(vendorSpendByPlatform, r.platform, r.spendAmount);
  const vendorVsModel = Array.from(
    new Set([...modelSpendByPlatform.keys(), ...vendorSpendByPlatform.keys()])
  )
    .map((p) => {
      const model = modelSpendByPlatform.get(p) ?? 0;
      const vendor = vendorSpendByPlatform.get(p) ?? 0;
      return {
        platform: p,
        modelSpend: round2(model),
        vendorSpend: round2(vendor),
        variancePct: round4(safeDiv(vendor - model, model)),
      };
    })
    .sort((a, b) => b.modelSpend - a.modelSpend || b.vendorSpend - a.vendorSpend);

  const res: PaidMediaResponse = { kpis, platform, daily, format, reach, ads, vendorVsModel };
  return NextResponse.json(res);
}
