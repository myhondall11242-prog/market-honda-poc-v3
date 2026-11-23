"use client";

import { create } from "zustand";

export type RangePreset = "30d" | "90d" | "6m" | "12m" | "ytd" | "all";

export const RANGE_LABELS: Record<RangePreset, string> = {
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  "6m": "Last 6 months",
  "12m": "Last 12 months",
  ytd: "Year to date",
  all: "All time",
};

// Data window in the gold layer: 2024-01-01 .. 2025-06-30
const DATA_MAX = "2025-06-30";
const RANGE_START: Record<RangePreset, string> = {
  "30d": "2025-06-01",
  "90d": "2025-04-01",
  "6m": "2025-01-01",
  "12m": "2024-07-01",
  ytd: "2025-01-01",
  all: "2024-01-01",
};

interface FilterState {
  rangePreset: RangePreset;
  campaignKey: string;
  platform: string;
  marketId: string;
  productId: string;
  segmentId: string;
  setRange: (r: RangePreset) => void;
  setCampaign: (v: string) => void;
  setPlatform: (v: string) => void;
  setMarket: (v: string) => void;
  setProduct: (v: string) => void;
  setSegment: (v: string) => void;
  reset: () => void;
  hasActiveFilters: () => boolean;
  toParams: () => Record<string, string>;
  queryKey: () => string;
}

export const useFilterStore = create<FilterState>((set, get) => ({
  rangePreset: "12m",
  campaignKey: "",
  platform: "",
  marketId: "",
  productId: "",
  segmentId: "",
  setRange: (rangePreset) => set({ rangePreset }),
  setCampaign: (campaignKey) => set({ campaignKey }),
  setPlatform: (platform) => set({ platform }),
  setMarket: (marketId) => set({ marketId }),
  setProduct: (productId) => set({ productId }),
  setSegment: (segmentId) => set({ segmentId }),
  reset: () => set({ rangePreset: "12m", campaignKey: "", platform: "", marketId: "", productId: "", segmentId: "" }),
  hasActiveFilters: () => {
    const s = get();
    return Boolean(s.campaignKey || s.platform || s.marketId || s.productId || s.segmentId);
  },
  toParams: () => {
    const s = get();
    const params: Record<string, string> = {
      from: RANGE_START[s.rangePreset],
      to: DATA_MAX,
    };
    if (s.campaignKey) params.campaign = s.campaignKey;
    if (s.platform) params.platform = s.platform;
    if (s.marketId) params.market = s.marketId;
    if (s.productId) params.product = s.productId;
    if (s.segmentId) params.segment = s.segmentId;
    return params;
  },
  queryKey: () => {
    const p = get().toParams();
    return Object.entries(p).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("&");
  },
}));
