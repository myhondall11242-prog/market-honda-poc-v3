"use client";
import { useState } from "react";
import { useAnalyticsQuery } from "@/lib/api";
import type { CreativeResponse } from "@/lib/api-types";
import { KpiCard } from "@/components/analytics/kpi-card";
import { ChartCard, EmptyState, ErrorState } from "@/components/analytics/chart-card";
import { DataTable, type Column } from "@/components/analytics/data-table";
import { fmtNumber, fmtDate } from "@/lib/format";
import { Layers, Clock, CheckCheck, Link2Off } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function CreativeTab() {
  const { data, isLoading, isError, error, refetch } = useAnalyticsQuery<CreativeResponse>("creative", { filters: [] });
  const [query, setQuery] = useState("");
  const [approval, setApproval] = useState("ALL");
  if (isError) return <ErrorState title="Creative registry unavailable" message={error instanceof Error ? error.message : undefined} onRetry={() => refetch()} />;
  const q = query.trim().toLowerCase();
  const assets = (data?.assets ?? []).filter((a) => approval === "ALL" || a.legalApprovalStatus === approval).filter((a) => !q || [a.assetName, a.creativeAssetId, a.campaignTitle, a.adFormat].some((v) => v?.toLowerCase().includes(q)));
  const cols: Column<CreativeResponse["assets"][number]>[] = [
    { key: "assetName", header: "Asset", cell: (r) => <div><p className="font-medium">{r.assetName}</p><p className="text-[11px] text-[#74767C]">{r.creativeAssetId}</p></div> },
    { key: "legalApprovalStatus", header: "Legal", cell: (r) => <Badge variant="outline" className={cn("text-[10px]", r.legalApprovalStatus === "PENDING" ? "border-[#B3261E]/30 bg-[#FDECEA] text-[#B3261E]" : "border-[#2E7D5B]/30 bg-[#E3F1EA] text-[#2E7D5B]")}>{r.legalApprovalStatus}</Badge> },
    { key: "campaignResolutionStatus", header: "Campaign", cell: (r) => <div><Badge variant="outline" className="text-[10px]">{r.campaignResolutionStatus}</Badge><p className="mt-1 text-[11px]">{r.campaignTitle}</p></div> },
    { key: "adFormat", header: "Format", cell: (r) => `${r.adFormat} · ${r.dimensions}` },
    { key: "effectiveStart", header: "Effective", cell: (r) => <span className="text-[#5F6168]">{fmtDate(r.effectiveStart)} → {fmtDate(r.effectiveEnd)}</span> },
    { key: "sourceSystem", header: "Source", cell: (r) => r.sourceSystem },
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Assets" value={fmtNumber(data?.kpis.total)} icon={Layers} loading={isLoading} accent="slate" />
        <KpiCard label="Pending legal" value={fmtNumber(data?.kpis.pendingLegal)} icon={Clock} loading={isLoading} accent="rose" />
        <KpiCard label="Approved legal" value={fmtNumber(data?.kpis.approvedLegal)} icon={CheckCheck} loading={isLoading} accent="teal" />
        <KpiCard label="Unmapped campaigns" value={fmtNumber(data?.kpis.unmapped)} icon={Link2Off} loading={isLoading} accent="amber" />
      </div>
      <ChartCard title="Creative operations queue" subtitle="Pending legal first; search and filter the operational registry" loading={isLoading}>
        <div className="mb-3 flex flex-col gap-2 sm:flex-row">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search asset, ID, format or campaign" className="flex-1 rounded-md border border-[#D2D1D2] bg-[#FFFFFF] px-3 py-2 text-sm" />
          <select value={approval} onChange={(e) => setApproval(e.target.value)} className="rounded-md border border-[#D2D1D2] bg-[#FFFFFF] px-3 py-2 text-sm">
            <option value="ALL">All approvals</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option>
          </select>
        </div>
        {assets.length ? <DataTable columns={cols} rows={assets} dense maxHeight="max-h-96" rowKey={(r) => r.creativeAssetId} /> : <EmptyState message="No creative assets match the filters" />}
        <p className="mt-2 text-[11px] text-[#74767C]">Operational metadata only — no spend, CAC, ROI or performance inference.</p>
      </ChartCard>
    </div>
  );
}
