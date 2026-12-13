// ============================================================
// Global query-param filter parsing + per-table Databricks SQL
// where builders for the gold_business / gold schema.
// Shared by every analytics API route.
// ============================================================

import { db, type DateTimeFilter, type WhereInput } from "@/lib/db";
import { executeSql, getDatabricksConfig, qualifyTable } from "@/lib/databricks";
import { cached } from "./cache";
import { startOfMonthUTC } from "./helpers";

export interface FilterParams {
  from?: Date;
  to?: Date;
  campaign?: string;
  platform?: string;
  market?: string;
  product?: string;
  segment?: string;
  /** dim_market.marketDisplayName for the selected market (join helper). */
  marketDisplay?: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseDateParam(v: string | null): Date | undefined {
  if (!v || !DATE_RE.test(v)) return undefined;
  const d = new Date(`${v}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/** Parse global filters from the request URL (invalid/empty values are ignored). */
export async function parseFilters(req: Request): Promise<FilterParams> {
  const sp = new URL(req.url).searchParams;
  const get = (k: string): string | undefined => {
    const v = sp.get(k);
    return v !== null && v.trim() !== "" ? v.trim() : undefined;
  };
  const f: FilterParams = {
    from: parseDateParam(sp.get("from")),
    to: parseDateParam(sp.get("to")),
    campaign: get("campaign"),
    platform: get("platform"),
    market: get("market"),
    product: get("product"),
    segment: get("segment"),
  };
  if (f.market) {
    const m = await db.market.findUnique({ where: { marketId: f.market } });
    if (m) f.marketDisplay = m.marketDisplayName;
  }
  return f;
}

/** Inclusive daily range [from 00:00:00, to 23:59:59.999] (UTC). */
export function dayRange(f: FilterParams): DateTimeFilter | undefined {
  if (!f.from && !f.to) return undefined;
  const r: DateTimeFilter = {};
  if (f.from) r.gte = f.from;
  if (f.to) r.lte = new Date(f.to.getTime() + 86_399_999);
  return r;
}

/** Month-start range used for monthly/period tables. */
export function monthRange(f: FilterParams): DateTimeFilter | undefined {
  if (!f.from && !f.to) return undefined;
  const r: DateTimeFilter = {};
  if (f.from) r.gte = startOfMonthUTC(f.from);
  if (f.to) r.lte = startOfMonthUTC(f.to);
  return r;
}

// ---------- per-table where builders ----------

/** mart_demo_paid_media_daily — campaign + platform + day. */
export function paidMediaWhere(f: FilterParams): WhereInput {
  const w: WhereInput = {};
  if (f.campaign) w.campaignKey = f.campaign;
  if (f.platform) w.platform = f.platform;
  const d = dayRange(f);
  if (d) w.reportDate = d;
  return w;
}

/** mart_demo_submission_funnel — campaign (incl. UNATTRIBUTED) + platform + month. */
export function funnelWhere(f: FilterParams): WhereInput {
  const w: WhereInput = {};
  if (f.campaign) w.OR = [{ campaignKey: f.campaign }, { campaignKey: "UNATTRIBUTED" }];
  if (f.platform) w.platform = f.platform;
  const m = monthRange(f);
  if (m) w.submissionMonth = m;
  return w;
}

/** mart_website_engagement_daily — campaign (incl. unattributed NULLs) + day. */
export function webWhere(f: FilterParams): WhereInput {
  const w: WhereInput = {};
  if (f.campaign) {
    w.OR = [{ resolvedCampaignKey: f.campaign }, { resolvedCampaignKey: null }];
  }
  const d = dayRange(f);
  if (d) w.sessionDate = d;
  return w;
}

/** mart_email_engagement_daily — campaign + day. */
export function emailMartWhere(f: FilterParams): WhereInput {
  const w: WhereInput = {};
  if (f.campaign) w.resolvedCampaignKey = f.campaign;
  const d = dayRange(f);
  if (d) w.sendDt = d;
  return w;
}

/** mart_new_funded_customers_monthly — campaign + product + market + segment + month. */
export function newFundedWhere(f: FilterParams): WhereInput {
  const w: WhereInput = {};
  if (f.campaign) w.resolvedCampaignKey = f.campaign;
  if (f.product) w.productId = f.product;
  if (f.market) w.marketId = f.market;
  if (f.segment) w.segmentId = f.segment;
  const m = monthRange(f);
  if (m) w.acquisitionMonth = m;
  return w;
}

/** mart_demo_relationship_value_monthly — campaign + product + market + month. */
export function relWhere(f: FilterParams): WhereInput {
  const w: WhereInput = {};
  if (f.campaign) w.campaignKey = f.campaign;
  if (f.product) w.productId = f.product;
  if (f.market) w.marketId = f.market;
  const m = monthRange(f);
  if (m) w.valueMonth = m;
  return w;
}

/** mart_banking_funded_accounts_monthly — product + market + month. */
export function bankingWhere(f: FilterParams): WhereInput {
  const w: WhereInput = {};
  if (f.product) w.productId = f.product;
  if (f.market) w.marketId = f.market;
  const m = monthRange(f);
  if (m) w.openingMonth = m;
  return w;
}

/** mart_sales_target_attainment_monthly — product + market + month. */
export function targetWhere(f: FilterParams): WhereInput {
  const w: WhereInput = {};
  if (f.product) w.productId = f.product;
  if (f.market) w.marketId = f.market;
  const m = monthRange(f);
  if (m) w.targetMonth = m;
  return w;
}

/** mart_direct_mail_performance_monthly — campaign + month. */
export function dmWhere(f: FilterParams): WhereInput {
  const w: WhereInput = {};
  if (f.campaign) w.resolvedCampaignKey = f.campaign;
  const m = monthRange(f);
  if (m) w.mailMonth = m;
  return w;
}

/** mart_offline_activity_monthly — campaign (incl. unresolved) + month. */
export function offlineWhere(f: FilterParams): WhereInput {
  const w: WhereInput = {};
  if (f.campaign) w.OR = [{ resolvedCampaignKey: f.campaign }, { resolvedCampaignKey: null }];
  const m = monthRange(f);
  if (m) w.observationMonth = m;
  return w;
}

/** mart_vendor_media_daily — campaign + platform + day. */
export function vendorWhere(f: FilterParams): WhereInput {
  const w: WhereInput = {};
  if (f.campaign) w.resolvedCampaignKey = f.campaign;
  if (f.platform) w.platform = f.platform;
  const d = dayRange(f);
  if (d) w.reportDate = d;
  return w;
}

/** mart_campaign_attribution_coverage — platform + month. */
export function coverageWhere(f: FilterParams): WhereInput {
  const w: WhereInput = {};
  if (f.platform) w.platform = f.platform;
  const m = monthRange(f);
  if (m) w.reportMonth = m;
  return w;
}

/** mart_demo_finance_reconciliation_monthly — month. */
export function reconWhere(f: FilterParams): WhereInput {
  const w: WhereInput = {};
  const m = monthRange(f);
  if (m) w.spendMonth = m;
  return w;
}

/** mart_ecom_orders_monthly — month. */
export function ecomWhere(f: FilterParams): WhereInput {
  const w: WhereInput = {};
  const m = monthRange(f);
  if (m) w.orderMonth = m;
  return w;
}

/** mart_brand_survey_wave — campaign. */
export function brandWhere(f: FilterParams): WhereInput {
  const w: WhereInput = {};
  if (f.campaign) w.resolvedCampaignKey = f.campaign;
  return w;
}

// ---------- channel grouping ----------

/** Map an advertising platform to a business channel group. */
export function channelGroupForPlatform(platform: string): string {
  switch (platform) {
    case "Google Ads":
      return "Paid Search";
    case "Meta Ads":
    case "TikTok Ads":
    case "Reddit Ads":
    case "Pinterest Ads":
    case "Snapchat Ads":
      return "Paid Social";
    case "LinkedIn Ads":
      return "B2B Social";
    case "The Trade Desk":
    case "YouTube Ads":
      return "Programmatic & Video";
    default:
      return platform;
  }
}

/**
 * Build campaignKey -> channelGroup across the gold_business marts:
 * offline channels win (Direct Mail / Out-of-Home / Broadcast / Call Center),
 * otherwise the campaign's dominant paid platform decides.
 */
export async function campaignChannelGroups(): Promise<Map<string, string>> {
  const cfg = getDatabricksConfig();
  return cached(`channel-groups:${cfg.catalog}.${cfg.schema}`, async () => {
    const [dmRows, offlineRows, paidRows] = await Promise.all([
      executeSql<{ resolved_campaign_key: string | null }>(
        `SELECT DISTINCT resolved_campaign_key FROM ${qualifyTable("mart_direct_mail_performance_monthly", cfg)} WHERE resolved_campaign_key IS NOT NULL`
      ),
      executeSql<{ resolved_campaign_key: string | null; source_channel: string }>(
        `SELECT DISTINCT resolved_campaign_key, source_channel FROM ${qualifyTable("mart_offline_activity_monthly", cfg)} WHERE resolved_campaign_key IS NOT NULL`
      ),
      executeSql<{ campaign_key: string; platform: string; spend_usd: number | string }>(
        `SELECT campaign_key, platform, SUM(spend_usd) AS spend_usd FROM ${qualifyTable("mart_demo_paid_media_daily", cfg)} GROUP BY campaign_key, platform`
      ),
    ]);

    const groups = new Map<string, string>();
    const spendByPlatform = new Map<string, Map<string, number>>();
    for (const r of paidRows) {
      const byPlat = spendByPlatform.get(r.campaign_key) ?? new Map<string, number>();
      byPlat.set(r.platform, (byPlat.get(r.platform) ?? 0) + Number(r.spend_usd ?? 0));
      spendByPlatform.set(r.campaign_key, byPlat);
    }
    for (const [key, byPlat] of spendByPlatform) {
      const top = [...byPlat.entries()].sort((a, b) => b[1] - a[1])[0];
      if (top) groups.set(key, channelGroupForPlatform(top[0]));
    }
    const channelRank: Record<string, number> = {
      "Direct Mail": 4, "Out-of-Home": 3, "Broadcast": 3, "Radio": 3, "Branch Event": 2, "Referral": 2, "Call Center": 1,
    };
    const bestOffline = new Map<string, { channel: string; rank: number }>();
    for (const r of offlineRows) {
      if (!r.resolved_campaign_key) continue;
      const rank = channelRank[r.source_channel] ?? 1;
      const cur = bestOffline.get(r.resolved_campaign_key);
      if (!cur || rank > cur.rank) bestOffline.set(r.resolved_campaign_key, { channel: r.source_channel, rank });
    }
    for (const [key, v] of bestOffline) {
      groups.set(key, v.channel === "Radio" ? "Broadcast" : v.channel === "Billboard" || v.channel === "DOOH" ? "Out-of-Home" : v.channel);
    }
    for (const r of dmRows) {
      if (r.resolved_campaign_key) groups.set(r.resolved_campaign_key, "Direct Mail");
    }
    return groups;
  });
}
