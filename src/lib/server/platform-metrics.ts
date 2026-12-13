// ============================================================
// Platform metrics shared across the marketing app.
// Canonicalizes platform identifiers between the vendor and
// modeled gold_business marts and prevents overlap double counting.
// ============================================================

export const PLATFORM_LABELS: Record<string, string> = {
  google_ads: "Google Ads",
  linkedin: "LinkedIn",
  meta: "Meta",
  pinterest: "Pinterest",
  programmatic: "Programmatic",
  reddit: "Reddit",
  snapchat: "Snapchat",
  tiktok: "TikTok",
  x: "X",
  youtube: "YouTube",
};

const PLATFORM_ALIASES: Record<string, string> = {
  "google ads": "google_ads",
  "googleads": "google_ads",
  "linkedin ads": "linkedin",
  "meta ads": "meta",
  "instagram": "meta",
  "tiktok ads": "tiktok",
  "pinterest ads": "pinterest",
  "snapchat ads": "snapchat",
  "reddit ads": "reddit",
  "youtube ads": "youtube",
  "the trade desk": "programmatic",
  "trade desk": "programmatic",
  "twitter": "x",
};

/** Normalize a raw platform name to the canonical identifier used by the app. */
export function normalizePlatform(raw: string | null | undefined): string {
  const key = (raw ?? "").trim().toLowerCase().replace(/\s+/g, "_");
  if (!key) return "";
  const direct = key in PLATFORM_LABELS ? key : null;
  const aliased = key in PLATFORM_ALIASES ? PLATFORM_ALIASES[key] : null;
  return direct ?? aliased ?? key;
}

/** Human-readable platform label for display; falls back to the identifier. */
export function platformLabel(id: string): string {
  return PLATFORM_LABELS[id] ?? id;
}

/** Union of platform identifiers from the vendor and model marts, deduplicated and sorted. */
export function mergePlatformIds(vendorIds: string[], modelIds: string[]): string[] {
  const set = new Set<string>();
  for (const id of [...vendorIds, ...modelIds]) {
    const normalized = normalizePlatform(id);
    if (normalized) set.add(normalized);
  }
  return [...set].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export interface VendorDeliveryRow {
  platform: string;
  spendAmount: number;
  reportedImpressions: number;
  reportedClicks: number;
  reportedConversions: number;
}

export interface PlatformDeliverySummary {
  platform: string;
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
}

/**
 * Aggregate vendor delivery rows to one row per canonical platform.
 * The vendor mart is the system of record for platform spend and delivery;
 * modeled rows are reconciled separately so overlap never inflates totals.
 */
export function summarizeVendorByPlatform(rows: VendorDeliveryRow[]): PlatformDeliverySummary[] {
  const map = new Map<string, PlatformDeliverySummary>();
  for (const row of rows) {
    const id = normalizePlatform(row.platform);
    if (!id) continue;
    const current = map.get(id) ?? { platform: id, spend: 0, impressions: 0, clicks: 0, conversions: 0 };
    current.spend += row.spendAmount ?? 0;
    current.impressions += row.reportedImpressions ?? 0;
    current.clicks += row.reportedClicks ?? 0;
    current.conversions += row.reportedConversions ?? 0;
    map.set(id, current);
  }
  return [...map.values()].sort((a, b) => b.spend - a.spend || (a.platform < b.platform ? -1 : 1));
}

/** Safe ratio helpers for platform metrics. */
export function safeRate(numerator: number, denominator: number): number {
  if (!denominator || !Number.isFinite(numerator) || !Number.isFinite(denominator)) return 0;
  const result = numerator / denominator;
  return Number.isFinite(result) ? result : 0;
}

export function ctr(impressions: number, clicks: number): number {
  return safeRate(clicks, impressions);
}

export function cpc(spend: number, clicks: number): number {
  return safeRate(spend, clicks);
}

export function cpm(spend: number, impressions: number): number {
  return safeRate(spend, impressions) * 1000;
}
