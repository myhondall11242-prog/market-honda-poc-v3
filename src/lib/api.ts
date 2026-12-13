"use client";

import { useQuery } from "@tanstack/react-query";
import { useFilterStore } from "@/lib/store";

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

/** Query hook that automatically applies the global filter store. */
export function useAnalyticsQuery<T>(endpoint: string, opts?: { withFilters?: boolean }) {
  const withFilters = opts?.withFilters ?? true;
  const queryKey = useFilterStore((s) => s.queryKey());
  const toParams = useFilterStore((s) => s.toParams);
  return useQuery<T>({
    queryKey: [endpoint, withFilters ? queryKey : "none"],
    queryFn: () => apiGet<T>(endpoint, withFilters ? toParams() : undefined),
    staleTime: 120_000,
    retry: 1,
  });
}
