"use client";

import { useQuery } from "@tanstack/react-query";
import { useFilterStore, type FilterKey } from "@/lib/store";

export async function apiGet<T>(endpoint: string, params?: Record<string, string | undefined>): Promise<T> {
  const qs = new URLSearchParams();
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== "") qs.set(k, v);
    }
  }
  const res = await fetch(`/api/${endpoint}${qs.toString() ? `?${qs.toString()}` : ""}`);
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    let msg = body.slice(0, 200);
    try {
      const parsed = JSON.parse(body) as { error?: string };
      if (parsed && typeof parsed.error === "string" && parsed.error) {
        msg = parsed.error;
      }
    } catch {
      // keep raw text slice when body is not JSON
    }
    throw new Error(msg || `Request to /api/${endpoint} failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

/** Query hook that applies only the filters supported by the endpoint's gold_business tables. */
export function useAnalyticsQuery<T>(endpoint: string, opts?: { withFilters?: boolean; filters?: FilterKey[] }) {
  const allowed = opts?.filters;
  const withFilters = (opts?.withFilters ?? true) && (!allowed || allowed.length > 0);
  const queryKey = useFilterStore((s) => (withFilters ? s.queryKey(allowed) : "none"));
  const toParams = useFilterStore((s) => s.toParams);
  return useQuery<T>({
    queryKey: [endpoint, queryKey],
    queryFn: () => apiGet<T>(endpoint, withFilters ? toParams(allowed) : undefined),
    staleTime: 120_000,
    retry: 1,
  });
}
