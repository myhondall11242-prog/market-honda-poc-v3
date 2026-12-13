"use client";

import { create } from "zustand";

export type RangePreset = "30d" | "90d" | "6m" | "12m" | "ytd" | "all";
export type FilterKey = "date" | "campaign" | "platform" | "market" | "product" | "segment";

export const RANGE_LABELS: Record<RangePreset, string> = {
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  "6m": "Last 6 months",
  "12m": "Last 12 months",
  ytd: "Year to date",
  all: "All time",
};

function computeRangeStart(preset: RangePreset, maxDateStr: string, minDateStr: string): string {
  if (preset === "all") return minDateStr;
  const max = new Date(`${maxDateStr}T00:00:00.000Z`);
  if (Number.isNaN(max.getTime())) return minDateStr;

  let start: Date;
  switch (preset) {
    case "30d":
      start = new Date(Date.UTC(max.getUTCFullYear(), max.getUTCMonth(), 1));
      break;
    case "90d":
      start = new Date(Date.UTC(max.getUTCFullYear(), max.getUTCMonth() - 2, 1));
      break;
    case "6m":
      start = new Date(Date.UTC(max.getUTCFullYear(), max.getUTCMonth() - 5, 1));
      break;
    case "12m":
      start = new Date(Date.UTC(max.getUTCFullYear(), max.getUTCMonth() - 11, 1));
      break;
    case "ytd":
      start = new Date(Date.UTC(max.getUTCFullYear(), 0, 1));
      break;
  }
  const iso = start.toISOString().slice(0, 10);
  return minDateStr && iso < minDateStr ? minDateStr : iso;
}

interface FilterState {
  rangePreset: RangePreset;
  dataMin: string;
  dataMax: string;
  campaignKey: string;
  platform: string;
  marketId: string;
  productId: string;
  segmentId: string;
  setRange: (r: RangePreset) => void;
  setDataBounds: (min: string, max: string) => void;
  setCampaign: (v: string) => void;
  setPlatform: (v: string) => void;
  setMarket: (v: string) => void;
  setProduct: (v: string) => void;
  setSegment: (v: string) => void;
  reset: () => void;
  hasActiveFilters: () => boolean;
  toParams: (allowed?: FilterKey[]) => Record<string, string>;
  queryKey: (allowed?: FilterKey[]) => string;
}

export const useFilterStore = create<FilterState>((set, get) => ({
  rangePreset: "all",
  dataMin: "",
  dataMax: "",
  campaignKey: "",
  platform: "",
  marketId: "",
  productId: "",
  segmentId: "",
  setRange: (rangePreset) => set({ rangePreset }),
  setDataBounds: (dataMin, dataMax) =>
    set((s) => (s.dataMin === dataMin && s.dataMax === dataMax ? s : { dataMin, dataMax })),
  setCampaign: (campaignKey) => set({ campaignKey }),
  setPlatform: (platform) => set({ platform }),
  setMarket: (marketId) => set({ marketId }),
  setProduct: (productId) => set({ productId }),
  setSegment: (segmentId) => set({ segmentId }),
  reset: () =>
    set({ rangePreset: "all", campaignKey: "", platform: "", marketId: "", productId: "", segmentId: "" }),
  hasActiveFilters: () => {
    const s = get();
    return Boolean(s.campaignKey || s.platform || s.marketId || s.productId || s.segmentId);
  },
  toParams: (allowed) => {
    const s = get();
    const allow = (k: FilterKey) => !allowed || allowed.includes(k);
    const params: Record<string, string> = {};
    if (allow("date") && s.rangePreset !== "all" && s.dataMax) {
      const from = computeRangeStart(s.rangePreset, s.dataMax, s.dataMin);
      if (from) params.from = from;
      params.to = s.dataMax;
    }
    if (allow("campaign") && s.campaignKey) params.campaign = s.campaignKey;
    if (allow("platform") && s.platform) params.platform = s.platform;
    if (allow("market") && s.marketId) params.market = s.marketId;
    if (allow("product") && s.productId) params.product = s.productId;
    if (allow("segment") && s.segmentId) params.segment = s.segmentId;
    return params;
  },
  queryKey: (allowed) => {
    const p = get().toParams(allowed);
    return Object.entries(p).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("&");
  },
}));
