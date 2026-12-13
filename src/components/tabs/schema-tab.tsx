"use client";

import { useMemo, useState } from "react";
import { useAnalyticsQuery } from "@/lib/api";
import type { SchemaResponse, SchemaTableDto } from "@/lib/api-types";
import { ChartCard, EmptyState } from "@/components/analytics/chart-card";
import { DataTable, type Column } from "@/components/analytics/data-table";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmtNumber } from "@/lib/format";
import { Database, Braces, PackageCheck, Hash, Search, Download } from "lucide-react";
import { cn } from "@/lib/utils";

interface ExportListResponse {
  tables: { table: string; columns: number; rows: number }[];
  count: number;
  totalRows: number;
}

const KIND_ORDER = ["Dimension", "Fact", "Mart", "Bridge", "Reference", "Telemetry", "Audit", "Metadata"];

const KIND_BADGES: Record<string, string> = {
  Dimension: "border-[#D9BBFF] bg-[#F4ECFD] text-[#814AC8]",
  Fact: "border-[#DCE6FA] bg-[#DCE6FA] text-[#12151B]",
  Mart: "border-[#D9BBFF] bg-[#F4ECFD] text-[#814AC8]",
  Bridge: "border-[#FFE8BF] bg-[#FFE8BF] text-[#12151B]",
  Audit: "border-[#B3261E]/30 bg-[#FDECEA] text-[#B3261E]",
  Telemetry: "border-[#D9BBFF] bg-[#F4ECFD] text-[#814AC8]",
  Reference: "border-[#D2D1D2] bg-[#F3F3F3] text-[#5F6168]",
  Metadata: "border-[#D2D1D2] bg-[#F3F3F3] text-[#5F6168]",
};

const TYPE_BADGES: Record<string, string> = {
  STRING: "border-[#D2D1D2] bg-[#F3F3F3] text-[#5F6168]",
  INT: "border-[#DCE6FA] bg-[#DCE6FA] text-[#12151B]",
  LONG: "border-[#DCE6FA] bg-[#DCE6FA] text-[#12151B]",
  DOUBLE: "border-[#FFE8BF] bg-[#FFE8BF] text-[#12151B]",
  DECIMAL: "border-[#FFE8BF] bg-[#FFE8BF] text-[#12151B]",
  DATE: "border-[#D9BBFF] bg-[#F4ECFD] text-[#814AC8]",
  TIMESTAMP: "border-[#D9BBFF] bg-[#F4ECFD] text-[#814AC8]",
  BOOLEAN: "border-[#2E7D5B]/30 bg-[#E3F1EA] text-[#2E7D5B]",
  VARIANT: "border-[#D9BBFF] bg-[#F4ECFD] text-[#814AC8]",
  STRUCT: "border-[#D9BBFF] bg-[#F4ECFD] text-[#814AC8]",
  ARRAY: "border-[#B3261E]/30 bg-[#FDECEA] text-[#B3261E]",
};

export function SchemaTab() {
  const { data, isLoading } = useAnalyticsQuery<SchemaResponse>("schema", { withFilters: false });
  const { data: exportList } = useAnalyticsQuery<ExportListResponse>("export", { withFilters: false });

  const exportableTables = useMemo(
    () => new Set((exportList?.tables ?? []).map((t) => t.table)),
    [exportList]
  );

  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("All");
  const [domain, setDomain] = useState("all");
  const [selected, setSelected] = useState("dim_campaign");

  const tables = data?.tables ?? [];
  const stats = data?.stats;

  const domains = useMemo(() => [...new Set(tables.map((t) => t.domain))].sort(), [tables]);

  const kindCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of tables) counts.set(t.tableKind, (counts.get(t.tableKind) ?? 0) + 1);
    return counts;
  }, [tables]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tables.filter((t) => {
      if (kind !== "All" && t.tableKind !== kind) return false;
      if (domain !== "all" && t.domain !== domain) return false;
      if (!q) return true;
      return (
        t.tableName.toLowerCase().includes(q) ||
        t.note.toLowerCase().includes(q) ||
        t.domain.toLowerCase().includes(q) ||
        t.columns.some((c) => c.name.toLowerCase().includes(q))
      );
    });
  }, [tables, search, kind, domain]);

  const grouped = useMemo(() => {
    const groups = new Map<string, SchemaTableDto[]>();
    for (const t of filtered) {
      const list = groups.get(t.tableKind) ?? [];
      list.push(t);
      groups.set(t.tableKind, list);
    }
    return [...groups.entries()].sort((a, b) => {
      const ai = KIND_ORDER.indexOf(a[0]);
      const bi = KIND_ORDER.indexOf(b[0]);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi) || a[0].localeCompare(b[0]);
    });
  }, [filtered]);

  const selectedTable = useMemo(
    () => tables.find((t) => t.tableName === selected) ?? tables[0] ?? null,
    [tables, selected]
  );

  const martCols: Column<SchemaResponse["marts"][number]>[] = [
    { key: "martTable", header: "Mart table", cell: (r) => <span className="font-mono text-xs font-medium text-[#814AC8]">{r.martTable}</span> },
    { key: "grainColumns", header: "Grain", cell: (r) => <span className="font-mono text-[11px] text-[#5F6168]">{r.grainColumns}</span> },
    {
      key: "modelSources", header: "Model sources", cell: (r) => (
        <div className="flex max-w-[320px] flex-wrap gap-1">
          {r.modelSources.split(",").map((s) => (
            <span key={s} className="rounded bg-[#F3F3F3] px-1.5 py-0.5 font-mono text-[10px] text-[#5F6168]">{s.trim()}</span>
          ))}
        </div>
      ),
    },
    { key: "rowCount", header: "Rows", align: "right", cell: (r) => fmtNumber(r.rowCount), sortValue: (r) => r.rowCount },
    {
      key: "metricNotes", header: "Metric notes", cell: (r) => (
        <span className="block max-w-[340px] whitespace-normal text-[#5F6168]">{r.metricNotes}</span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Stats band */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MiniStat icon={Database} label="Tables" value={stats ? fmtNumber(stats.tables) : "-"} accent="teal" loading={isLoading} />
        <MiniStat icon={Braces} label="Columns" value={stats ? fmtNumber(stats.columns) : "-"} accent="cyan" loading={isLoading} />
        <MiniStat icon={PackageCheck} label="Populated Tables" value={stats ? fmtNumber(stats.materialized) : "-"} accent="amber" loading={isLoading} />
        <MiniStat icon={Hash} label="Total Rows" value={stats ? fmtNumber(stats.totalRows, { compact: true }) : "-"} accent="violet" loading={isLoading} />
      </div>

      {/* Live Unity Catalog banner */}
      <Card className="tj-masthead border-[#D2D1D2]">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#814AC8] text-white shadow-sm">
              <Database size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#12151B]">Databricks Unity Catalog Gold Schema</p>
              <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-[#5F6168]">
                Live metadata and row counts across{" "}
                <span className="font-semibold text-[#12151B] tabular-nums">{exportList ? fmtNumber(exportList.count) : "43"} tables</span>{" "}
                /{" "}
                <span className="font-semibold text-[#12151B] tabular-nums">
                  {exportList ? fmtNumber(exportList.totalRows) : "-"} rows
                </span>{" "}
                queried directly from your configured Databricks SQL Warehouse. Select any table below to inspect columns or export live CSV.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Search + filters */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
            <div className="relative w-full xl:max-w-sm">
              <Search className="absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-[#74767C]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tables, columns or notes..."
                className="pl-8 text-sm"
                aria-label="Search schema tables"
              />
            </div>
            <div className="flex items-center gap-2">
              <Select value={domain} onValueChange={setDomain}>
                <SelectTrigger className="w-full min-w-[190px] text-sm xl:w-[230px]" aria-label="Filter by domain">
                  <SelectValue placeholder="All domains" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value="all">All domains</SelectItem>
                  {domains.map((d) => (
                    <SelectItem key={d} value={d}>{d}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="ml-auto shrink-0 text-[11px] text-[#74767C] tabular-nums">
              {filtered.length} of {tables.length} tables
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {["All", ...KIND_ORDER.filter((k) => kindCounts.has(k)), ...[...kindCounts.keys()].filter((k) => !KIND_ORDER.includes(k))].map(
              (k, i) => (
                <button
                  key={`${k}-${i}`}
                  type="button"
                  aria-pressed={kind === k}
                  onClick={() => setKind(k)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                    kind === k
                      ? "border-[#814AC8] bg-[#814AC8] text-white"
                      : "border-[#D2D1D2] bg-white text-[#5F6168] hover:border-[#D2D1D2] hover:bg-[#F3F3F3]"
                  )}
                >
                  {k}
                  <span className={cn("rounded-full px-1 text-[10px] tabular-nums", kind === k ? "bg-white/20" : "bg-[#F3F3F3] text-[#5F6168]")}>
                    {k === "All" ? tables.length : kindCounts.get(k) ?? 0}
                  </span>
                </button>
              )
            )}
          </div>
        </CardContent>
      </Card>

      {/* Browser: list + detail */}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(300px,340px)_1fr]">
        {/* Table list */}
        <Card>
          <CardContent className="p-3">
            {isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 10 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : grouped.length ? (
              <div className="max-h-[560px] space-y-3 overflow-y-auto scrollbar-thin pr-1" role="listbox" aria-label="Schema tables">
                {grouped.map(([groupKind, groupTables]) => (
                  <div key={groupKind}>
                    <p className="sticky top-0 z-10 bg-white/95 py-1 text-[10px] font-semibold tracking-[0.1em] text-[#5F6168] uppercase backdrop-blur-sm">
                      {groupKind}
                      <span className="ml-1.5 rounded bg-[#F3F3F3] px-1 py-px text-[9.5px] text-[#74767C] tabular-nums">{groupTables.length}</span>
                    </p>
                    <div className="mt-1 space-y-0.5">
                      {groupTables.map((t) => (
                        <button
                          key={t.tableName}
                          type="button"
                          role="option"
                          aria-selected={selectedTable?.tableName === t.tableName}
                          onClick={() => setSelected(t.tableName)}
                          className={cn(
                            "w-full rounded-md border px-2.5 py-2 text-left transition-colors",
                            selectedTable?.tableName === t.tableName
                              ? "border-[#814AC8] bg-[#F4ECFD]"
                              : "border-transparent hover:border-[#D2D1D2] hover:bg-[#F3F3F3]"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                "truncate font-mono text-xs",
                                selectedTable?.tableName === t.tableName ? "font-semibold text-[#814AC8]" : "text-[#12151B]"
                              )}
                            >
                              {t.tableName}
                            </span>
                            <span className="flex shrink-0 items-center gap-1">
                              {exportableTables.has(t.tableName) ? (
                                <a
                                  href={`/api/export?table=${t.tableName}`}
                                  download
                                  aria-label={`Download ${t.tableName} live CSV`}
                                  title="Download live CSV"
                                  onClick={(e) => e.stopPropagation()}
                                  className="rounded p-0.5 text-[#9A9CA3] transition-colors hover:bg-[#F4ECFD] hover:text-[#814AC8]"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </a>
                              ) : null}
                              <Badge variant="outline" className="px-1 text-[9.5px] text-[#5F6168] tabular-nums">
                                {fmtNumber(t.rowCount, { compact: true })}
                              </Badge>
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[10px] text-[#74767C]">{t.domain}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState message="No tables match your search" />
            )}
          </CardContent>
        </Card>

        {/* Detail panel */}
        <Card className="min-h-[560px]">
          <CardContent className="p-5">
            {isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-7 w-64" />
                <Skeleton className="h-4 w-80" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-64 w-full" />
              </div>
            ) : selectedTable ? (
              <TableDetail table={selectedTable} exportable={exportableTables.has(selectedTable.tableName)} />
            ) : (
              <EmptyState message="Select a table to inspect it" />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Mart catalog */}
      <Card>
        <Accordion type="single" collapsible>
          <AccordionItem value="mart-catalog" className="border-b-0">
            <AccordionTrigger className="px-5 pb-0 hover:no-underline">
              <div className="text-left">
                <p className="text-sm font-semibold text-[#12151B]">Gold mart catalog</p>
                <p className="mt-0.5 text-xs font-normal text-[#5F6168]">
                  Consumption marts with grain, model sources and metric notes
                </p>
              </div>
              <Badge variant="outline" className="mr-2 shrink-0 border-[#D9BBFF] bg-[#F4ECFD] text-[#814AC8]">
                {data?.marts?.length ?? 0} marts
              </Badge>
            </AccordionTrigger>
            <AccordionContent className="px-5 pb-5">
              <DataTable
                columns={martCols}
                rows={data?.marts ?? []}
                loading={isLoading}
                maxHeight="max-h-96"
                dense
                initialSort={{ key: "rowCount", dir: "desc" }}
                rowKey={(r) => r.martTable}
                emptyMessage="No marts registered"
              />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </Card>
    </div>
  );
}

function MiniStat({
  icon: Icon, label, value, accent, loading,
}: {
  icon: typeof Database;
  label: string;
  value: string;
  accent: "teal" | "cyan" | "amber" | "violet";
  loading?: boolean;
}) {
  const accents: Record<string, string> = {
    teal: "bg-[#F4ECFD] text-[#814AC8]",
    cyan: "bg-[#DCE6FA] text-[#12151B]",
    amber: "bg-[#FFE8BF] text-[#12151B]",
    violet: "bg-[#F4ECFD] text-[#814AC8]",
  };
  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 p-4">
          <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-3 w-14" />
          </div>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card className="transition-colors hover:border-[#814AC8] hover:shadow-[0_0_0_1px_#814AC8]">
      <CardContent className="flex items-center gap-3 p-4">
        <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", accents[accent])}>
          <Icon size={18} />
        </div>
        <div className="min-w-0">
          <p className="truncate text-xl font-semibold tracking-tight text-[#12151B] tabular-nums">{value}</p>
          <p className="truncate text-[11px] text-[#5F6168]">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function TableDetail({ table, exportable }: { table: SchemaTableDto; exportable: boolean }) {
  const materialized = !table.note.toLowerCase().includes("not materialized");
  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-mono text-lg font-semibold break-words text-[#12151B]">{table.tableName}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className={cn("text-[11px]", KIND_BADGES[table.tableKind] ?? KIND_BADGES.Metadata)}>
              {table.tableKind}
            </Badge>
            <Badge variant="outline" className="border-[#D2D1D2] bg-white text-[11px] text-[#5F6168]">
              {table.domain}
            </Badge>
            {materialized ? (
              <Badge className="border-transparent bg-[#2E7D5B] text-[11px] text-white">Materialized</Badge>
            ) : (
              <Badge variant="outline" className="border-[#D2D1D2] bg-[#F3F3F3] text-[11px] text-[#5F6168]">Registered only</Badge>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge variant="outline" className="border-[#D2D1D2] bg-[#F3F3F3] text-[#5F6168] tabular-nums">
            {fmtNumber(table.rowCount)} rows
          </Badge>
          {exportable ? (
            <a
              href={`/api/export?table=${table.tableName}`}
              download
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D2D1D2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#12151B] transition-colors hover:border-[#814AC8] hover:bg-[#F4ECFD] hover:text-[#814AC8]"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </a>
          ) : null}
        </div>
      </div>

      {/* Grain + note */}
      <div className="grid gap-2.5 rounded-lg border border-[#D2D1D2]/60 bg-[#F3F3F3]/60 p-3 sm:grid-cols-[auto_1fr] sm:gap-4">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.1em] text-[#74767C] uppercase">Grain</p>
          <p className="mt-0.5 font-mono text-xs text-[#12151B]">{table.grain && table.grain !== "-" ? table.grain : "n/a (not materialized)"}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold tracking-[0.1em] text-[#74767C] uppercase">Note</p>
          <p className="mt-0.5 text-xs leading-relaxed text-[#5F6168]">{table.note}</p>
        </div>
      </div>

      {/* Columns */}
      <div>
        <p className="text-[10px] font-semibold tracking-[0.1em] text-[#74767C] uppercase">
          Columns <span className="ml-1 rounded bg-[#F3F3F3] px-1 py-px text-[9.5px] text-[#5F6168] tabular-nums">{table.columns.length}</span>
        </p>
        <div className="mt-2 max-h-[400px] overflow-y-auto scrollbar-thin pr-1">
          <div className="grid gap-1 sm:grid-cols-2">
            {table.columns.map((col) => (
              <div key={col.name} className="flex items-center justify-between gap-2 rounded-md border border-[#D2D1D2]/60 bg-[#F3F3F3]/50 px-2 py-1">
                <span className="truncate font-mono text-[11px] text-[#5F6168]">{col.name}</span>
                <Badge variant="outline" className={cn("shrink-0 px-1 text-[9.5px]", TYPE_BADGES[col.type] ?? TYPE_BADGES.STRING)}>
                  {col.type}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
