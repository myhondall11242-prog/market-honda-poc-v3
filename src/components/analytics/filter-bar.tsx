"use client";

import { useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { useFilterStore, RANGE_LABELS } from "@/lib/store";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type { FiltersResponse } from "@/lib/api-types";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { CalendarDays, FilterX, SlidersHorizontal } from "lucide-react";

const ANY = "__any__";

export function FilterBar() {
  const store = useFilterStore();
  const { data: filters } = useQuery<FiltersResponse>({
    queryKey: ["filters"],
    queryFn: () => apiGet<FiltersResponse>("filters"),
    staleTime: 600_000,
  });

  useEffect(() => {
    if (filters?.dateRange?.min && filters?.dateRange?.max) {
      store.setDataBounds(filters.dateRange.min, filters.dateRange.max);
    }
  }, [filters?.dateRange?.min, filters?.dateRange?.max]);

  const selectCls = "h-8 w-full rounded-md border-[#D2D1D2] bg-[#FFFFFF] text-xs text-[#12151B] focus:border-[#814AC8] focus:ring-[#814AC8]/25";
  const activeCount = [store.campaignKey, store.platform, store.marketId, store.productId, store.segmentId].filter(Boolean).length;

  return (
    <div className="border-b border-[#D2D1D2] bg-[#F3F3F3] px-4 py-2.5 md:px-8">
      <div className="mx-auto flex max-w-[1320px] flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#5F6168]">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#814AC8]" />
          <span className="hidden sm:inline">Filters</span>
        </div>

        <div className="w-[164px]">
          <Select value={store.rangePreset} onValueChange={(v) => store.setRange(v as typeof store.rangePreset)}>
            <SelectTrigger className={selectCls}><CalendarDays className="mr-1 h-3.5 w-3.5 text-[#814AC8]" /><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(RANGE_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k} className="text-xs">{v}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-[190px]">
          <Select value={store.campaignKey || ANY} onValueChange={(v) => store.setCampaign(v === ANY ? "" : v)}>
            <SelectTrigger className={selectCls}><SelectValue placeholder="All campaigns" /></SelectTrigger>
            <SelectContent className="max-h-72">
              <SelectItem value={ANY} className="text-xs">All campaigns</SelectItem>
              {(filters?.campaigns ?? []).map((c) => (
                <SelectItem key={c.campaignKey} value={c.campaignKey} className="text-xs">
                  {c.campaignTitle}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-[140px]">
          <Select value={store.platform || ANY} onValueChange={(v) => store.setPlatform(v === ANY ? "" : v)}>
            <SelectTrigger className={selectCls}><SelectValue placeholder="All platforms" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY} className="text-xs">All platforms</SelectItem>
              {(filters?.platforms ?? []).map((p) => (
                <SelectItem key={p} value={p} className="text-xs">{p}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-[150px]">
          <Select value={store.marketId || ANY} onValueChange={(v) => store.setMarket(v === ANY ? "" : v)}>
            <SelectTrigger className={selectCls}><SelectValue placeholder="All markets" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY} className="text-xs">All markets</SelectItem>
              {(filters?.markets ?? []).map((m) => (
                <SelectItem key={m.marketId} value={m.marketId} className="text-xs">{m.marketDisplayName}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-[150px]">
          <Select value={store.productId || ANY} onValueChange={(v) => store.setProduct(v === ANY ? "" : v)}>
            <SelectTrigger className={selectCls}><SelectValue placeholder="All products" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY} className="text-xs">All products</SelectItem>
              {(filters?.products ?? []).map((p) => (
                <SelectItem key={p.productId} value={p.productId} className="text-xs">{p.productName}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-[150px]">
          <Select value={store.segmentId || ANY} onValueChange={(v) => store.setSegment(v === ANY ? "" : v)}>
            <SelectTrigger className={selectCls}><SelectValue placeholder="All segments" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY} className="text-xs">All segments</SelectItem>
              {(filters?.segments ?? []).map((s) => (
                <SelectItem key={s.segmentId} value={s.segmentId} className="text-xs">{s.segment}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {activeCount > 0 ? (
          <button
            onClick={() => { store.setCampaign(""); store.setPlatform(""); store.setMarket(""); store.setProduct(""); store.setSegment(""); }}
            className="flex h-8 items-center gap-1 rounded-md border border-[#D2D1D2] bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#814AC8] transition-colors hover:border-[#814AC8] hover:bg-[#F4ECFD]"
          >
            <FilterX className="h-3.5 w-3.5" />
            Clear ({activeCount})
          </button>
        ) : null}

        <div className="ml-auto hidden items-center gap-2 md:flex">
          <Badge className="border-0 bg-[#D9BBFF] text-[11px] font-medium text-[#12151B]">
            Unity Catalog · Gold
          </Badge>
          <Badge variant="outline" className="border-[#D2D1D2] bg-[#FFFFFF] text-[11px] font-medium text-[#5F6168]">
            Databricks SQL
          </Badge>
        </div>
      </div>
    </div>
  );
}
