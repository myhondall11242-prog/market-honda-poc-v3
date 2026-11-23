// ============================================================
// GET /api/brand — Brand-lift survey tracker: waves, pre/post
// lift by campaign, market and method, monthly timeline.
// (BrandResponse contract; see src/lib/api-types.ts)
// Query params are intentionally ignored: waves are analyzed as
// full trackers across all campaigns/markets.
// ============================================================
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { BrandResponse } from "@/lib/api-types";
import { parseFilters } from "@/lib/server/filters";
import {
  dateKey,
  monthKey,
  safeDiv,
  round4,
  groupBy,
  bump,
  sumBy,
} from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

const PRE = "Pre-Wave";
const POST = "Post-Wave";

interface SurveyRow {
  surveyWaveId: string;
  campaignKey: string;
  surveyDate: Date;
  marketCode: string;
  measurementWave: string;
  brandAwarenessPct: number;
  considerationPct: number;
  messageRecallPct: number;
  collectionMethod: string;
}

/** Mean of a numeric field over rows (0 for empty lists). */
function meanBy<T>(rows: T[], fn: (row: T) => number): number {
  if (!rows.length) return 0;
  return sumBy(rows, fn) / rows.length;
}

export async function GET(req: Request) {
  const f = await parseFilters(req); // filters intentionally ignored for brand waves

  const [rows, campaigns] = await Promise.all([
    db.brandLiftSurvey.findMany({
      select: {
        surveyWaveId: true,
        campaignKey: true,
        surveyDate: true,
        marketCode: true,
        measurementWave: true,
        sampleSize: true,
        brandAwarenessPct: true,
        considerationPct: true,
        messageRecallPct: true,
        collectionMethod: true,
      },
    }),
    db.campaign.findMany({
      select: { campaignKey: true, campaignTitle: true, channelGroup: true },
    }),
  ]);

  const campMeta = new Map(campaigns.map((c) => [c.campaignKey, c]));
  const title = (key: string) => campMeta.get(key)?.campaignTitle ?? key;

  // ---------- waves (pct stored 0-100 -> decimals) ----------
  const waves: BrandResponse["waves"] = rows
    .map((r) => ({
      waveId: r.surveyWaveId,
      campaignKey: r.campaignKey,
      campaignTitle: title(r.campaignKey),
      market: r.marketCode,
      wave: r.measurementWave,
      date: dateKey(r.surveyDate),
      sampleSize: r.sampleSize,
      awareness: round4(r.brandAwarenessPct / 100),
      consideration: round4(r.considerationPct / 100),
      recall: round4(r.messageRecallPct / 100),
      method: r.collectionMethod,
    }))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.campaignKey.localeCompare(b.campaignKey) ||
        a.wave.localeCompare(b.wave)
    );

  // ---------- campaign-level pre/post pairs ----------
  interface CampaignPair {
    campaignKey: string;
    preAwareness: number;
    postAwareness: number;
    preConsideration: number;
    postConsideration: number;
    preRecall: number;
    postRecall: number;
    markets: Set<string>;
    postMethods: Set<string>;
  }

  const byCampaign = groupBy(rows, (r: SurveyRow) => r.campaignKey);
  const campaignPairs: CampaignPair[] = [];

  for (const [key, cRows] of byCampaign) {
    const pre = cRows.filter((r) => r.measurementWave === PRE);
    const post = cRows.filter((r) => r.measurementWave === POST);
    if (!pre.length || !post.length) continue;
    campaignPairs.push({
      campaignKey: key,
      preAwareness: meanBy(pre, (r) => r.brandAwarenessPct) / 100,
      postAwareness: meanBy(post, (r) => r.brandAwarenessPct) / 100,
      preConsideration: meanBy(pre, (r) => r.considerationPct) / 100,
      postConsideration: meanBy(post, (r) => r.considerationPct) / 100,
      preRecall: meanBy(pre, (r) => r.messageRecallPct) / 100,
      postRecall: meanBy(post, (r) => r.messageRecallPct) / 100,
      markets: new Set(cRows.map((r) => r.marketCode)),
      postMethods: new Set(post.map((r) => r.collectionMethod)),
    });
  }

  const lift: BrandResponse["lift"] = campaignPairs
    .map((p) => {
      const liftVal = p.postAwareness - p.preAwareness;
      return {
        campaignKey: p.campaignKey,
        campaignTitle: title(p.campaignKey),
        channel: campMeta.get(p.campaignKey)?.channelGroup ?? "Unknown",
        preAwareness: round4(p.preAwareness),
        postAwareness: round4(p.postAwareness),
        lift: round4(liftVal),
        relLift: round4(safeDiv(liftVal, p.preAwareness)),
        considerationLift: round4(p.postConsideration - p.preConsideration),
        recallLift: round4(p.postRecall - p.preRecall),
        markets: p.markets.size,
      };
    })
    .sort((a, b) => b.lift - a.lift);

  // ---------- by market: (campaign, market) pre/post pairs ----------
  const marketPairs = new Map<string, { pre: number[]; post: number[] }>();
  for (const [key, cRows] of byCampaign) {
    const byMarket = groupBy(cRows, (r) => r.marketCode);
    for (const [market, mRows] of byMarket) {
      const pre = mRows.filter((r) => r.measurementWave === PRE);
      const post = mRows.filter((r) => r.measurementWave === POST);
      if (!pre.length || !post.length) continue;
      const entry = marketPairs.get(market) ?? { pre: [], post: [] };
      entry.pre.push(meanBy(pre, (r) => r.brandAwarenessPct) / 100);
      entry.post.push(meanBy(post, (r) => r.brandAwarenessPct) / 100);
      marketPairs.set(market, entry);
    }
  }

  const byMarket: BrandResponse["byMarket"] = Array.from(marketPairs.entries())
    .map(([market, e]) => {
      const pre = meanBy(e.pre, (v) => v);
      const post = meanBy(e.post, (v) => v);
      return {
        market,
        preAwareness: round4(pre),
        postAwareness: round4(post),
        lift: round4(post - pre),
      };
    })
    .sort((a, b) => b.lift - a.lift);

  // ---------- by collection method ----------
  const methodWaveCounts = new Map<string, number>();
  for (const r of rows) bump(methodWaveCounts, r.collectionMethod, 1);

  const methodLifts = new Map<string, number[]>();
  for (const p of campaignPairs) {
    const liftVal = p.postAwareness - p.preAwareness;
    for (const method of p.postMethods) {
      const list = methodLifts.get(method) ?? [];
      list.push(liftVal);
      methodLifts.set(method, list);
    }
  }

  const byMethod: BrandResponse["byMethod"] = Array.from(methodWaveCounts.entries())
    .map(([method, waveCount]) => {
      const lifts = methodLifts.get(method) ?? [];
      return {
        method,
        waves: waveCount,
        avgLift: lifts.length ? round4(meanBy(lifts, (v) => v)) : 0,
      };
    })
    .sort((a, b) => b.waves - a.waves || a.method.localeCompare(b.method));

  // ---------- monthly tracker timeline ----------
  const timeline: BrandResponse["timeline"] = Array.from(
    groupBy(rows, (r) => monthKey(r.surveyDate)).entries()
  )
    .map(([month, mRows]) => ({
      month,
      avgAwareness: round4(meanBy(mRows, (r) => r.brandAwarenessPct) / 100),
      avgConsideration: round4(meanBy(mRows, (r) => r.considerationPct) / 100),
      avgRecall: round4(meanBy(mRows, (r) => r.messageRecallPct) / 100),
    }))
    .sort((a, b) => a.month.localeCompare(b.month));

  const res: BrandResponse = { waves, lift, byMarket, byMethod, timeline };
  return NextResponse.json(res);
}
