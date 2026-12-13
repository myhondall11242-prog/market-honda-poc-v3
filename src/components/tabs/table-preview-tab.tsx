"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type { TablePreviewResponse } from "@/lib/api-types";
import { ChartCard, EmptyState, ErrorState } from "@/components/analytics/chart-card";
import { Badge } from "@/components/ui/badge";
import { Search, Table2 } from "lucide-react";
import { cn } from "@/lib/utils";

const KIND_BADGES: Record<string, string> = {
  Dimension: "border-[#D9BBFF] bg-[#F4ECFD] text-[#814AC8]",
  Mart: "border-[#D9BBFF] bg-[#F4ECFD] text-[#814AC8]",
  Reference: "border-[#D2D1D2] bg-[#F3F3F3] text-[#5F6168]",
};

function CellValue({ value }: { value: string | number | boolean | null }) {
  if (value === null) return <span className="font-mono text-[11px] italic text-[#9A9CA3]">NULL</span>;
  if (typeof value === "boolean") {
    return (
      <Badge variant="outline" className={cn("px-1 text-[9.5px]", value ? "border-[#2E7D5B]/30 bg-[#E3F1EA] text-[#2E7D5B]" : "border-[#B3261E]/30 bg-[#FDECEA] text-[#B3261E]")}>
        {String(value)}
      </Badge>
    );
  }
  if (typeof value === "number") return <span className="font-mono text-[11px] tabular-nums text-[#12151B]">{value}</span>;
  return (
    <span className="block max-w-[220px] truncate font-mono text-[11px] text-[#5F6168]" title={String(value)}>
      {String(value)}
    </span>
  );
}

export function TablePreviewTab({ initialTable }: { initialTable?: string }) {
  const [selected, setSelected] = useState(initialTable ?? "dim_campaign");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (initialTable) setSelected(initialTable);
  }, [initialTable]);

  const catalog = useQuery<TablePreviewResponse>({
    queryKey: ["table-preview-catalog"],
    queryFn: () => apiGet<TablePreviewResponse>("table-preview"),
    staleTime: 600_000,
    retry: 1,
  });

  const preview = useQuery<TablePreviewResponse>({
    queryKey: ["table-preview", selected],
    queryFn: () => apiGet<TablePreviewResponse>("table-preview", { table: selected }),
    staleTime: 120_000,
    retry: 1,
  });

  const tables = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (catalog.data?.tables ?? []).filter((t) => !q || t.name.toLowerCase().includes(q));
  }, [catalog.data?.tables, search]);

  if (catalog.isError) {
    return (
      <ErrorState
        title="Unable to load the gold table catalog"
        message={catalog.error instanceof Error ? catalog.error.message : undefined}
        onRetry={() => catalog.refetch()}
      />
    );
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
      <ChartCard
        title="Governed tables"
        subtitle={`${catalog.data?.tables.length ?? 43} gold_business tables — click one to inspect its records`}
        loading={catalog.isLoading}
      >
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#74767C]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tables…"
            className="h-8 w-full rounded-md border border-[#D2D1D2] bg-[#FFFFFF] pl-8 pr-3 text-[12.5px] text-[#12151B] placeholder:text-[#9A9CA3] focus:border-[#814AC8] focus:outline-none focus:ring-2 focus:ring-[#814AC8]/15"
          />
        </div>
        <div className="mt-2 max-h-[520px] space-y-1 overflow-y-auto pr-1 scrollbar-thin">
          {tables.map((t) => (
            <button
              key={t.name}
              onClick={() => setSelected(t.name)}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left transition-colors",
                t.name === selected
                  ? "border-[#814AC8]/40 bg-[#F4ECFD]"
                  : "border-transparent bg-[#F3F3F3]/60 hover:border-[#D2D1D2] hover:bg-[#F3F3F3]"
              )}
            >
              <span className={cn("truncate font-mono text-[11px]", t.name === selected ? "font-semibold text-[#814AC8]" : "text-[#5F6168]")}>
                {t.name}
              </span>
              <Badge variant="outline" className={cn("shrink-0 px-1 text-[9.5px]", KIND_BADGES[t.kind] ?? KIND_BADGES.Reference)}>
                {t.kind}
              </Badge>
            </button>
          ))}
        </div>
      </ChartCard>

      <ChartCard
        title={`First 20 records — ${selected}`}
        subtitle="Raw governed rows with gold column names and types; preview only, no aggregation"
        loading={preview.isLoading}
        noPadding
        contentClassName="px-4 pb-4 pt-1"
        actions={
          <Badge variant="outline" className="shrink-0 border-[#D2D1D2] bg-[#FFFFFF] text-[10px] tabular-nums text-[#5F6168]">
            {preview.data?.rows?.length ?? 0} / 20 rows
          </Badge>
        }
      >
        {preview.isError ? (
          <ErrorState
            title="Unable to load records"
            message={preview.error instanceof Error ? preview.error.message : undefined}
            onRetry={() => preview.refetch()}
          />
        ) : preview.data?.rows?.length ? (
          <div className="max-h-[560px] overflow-auto scrollbar-thin">
            <table className="w-full border-separate border-spacing-0 text-left">
              <thead>
                <tr>
                  <th className="sticky top-0 z-20 border-b border-[#D2D1D2] bg-[#F3F3F3] px-2 py-1.5 text-left text-[10px] font-semibold uppercase tracking-wide text-[#5F6168]">#</th>
                  {preview.data.columns.map((c) => (
                    <th
                      key={c.name}
                      className="sticky top-0 z-10 min-w-[130px] border-b border-[#D2D1D2] bg-[#F3F3F3] px-2 py-1.5"
                    >
                      <span className="block truncate font-mono text-[11px] font-semibold text-[#12151B]">{c.name}</span>
                      <span className="block text-[9.5px] font-medium text-[#74767C]">{c.type}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.data.rows.map((row, i) => (
                  <tr key={i} className={cn(i % 2 === 0 ? "bg-[#FFFFFF]" : "bg-[#FAFAFB]")}>
                    <td className="border-b border-[#EDEDEF] px-2 py-1 font-mono text-[10.5px] text-[#9A9CA3]">{i + 1}</td>
                    {preview.data!.columns.map((c) => (
                      <td key={c.name} className="border-b border-[#EDEDEF] px-2 py-1">
                        <CellValue value={row[c.name] ?? null} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState message="No records in this table for the current source snapshot" />
        )}
        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[#74767C]">
          <Table2 className="h-3.5 w-3.5 shrink-0" />
          {preview.data?.sourceNote ?? "Select a table to preview its first 20 records."}
        </p>
      </ChartCard>
    </div>
  );
}
