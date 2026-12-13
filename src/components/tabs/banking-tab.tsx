"use client";
import { useAnalyticsQuery } from "@/lib/api";
import type { BankingResponse } from "@/lib/api-types";
import { ChartCard, EmptyState, ErrorState } from "@/components/analytics/chart-card";
import { DataTable, type Column } from "@/components/analytics/data-table";
import { CHART_COLORS, AXIS, GRID_STROKE } from "@/lib/chart-theme";
import { fmtNumber, fmtPct, fmtMonth } from "@/lib/format";
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";

export function BankingTab() {
  const { data, isLoading, isError, error, refetch } = useAnalyticsQuery<BankingResponse>("banking", { filters: ["date", "market", "product"] });
  if (isError) return <ErrorState title="Banking outcomes unavailable" message={error instanceof Error ? error.message : undefined} onRetry={() => refetch()} />;
  const productCols: Column<BankingResponse["byProduct"][number]>[] = [
    { key: "product", header: "Product", cell: (r) => r.product },
    { key: "openedAccounts", header: "Opened", align: "right", cell: (r) => fmtNumber(r.openedAccounts), sortValue: (r) => r.openedAccounts },
    { key: "fundedAccounts", header: "Funded", align: "right", cell: (r) => fmtNumber(r.fundedAccounts), sortValue: (r) => r.fundedAccounts },
    { key: "fundingRate", header: "Funding rate", align: "right", cell: (r) => fmtPct(r.fundingRate), sortValue: (r) => r.fundingRate },
  ];
  const marketCols: Column<BankingResponse["byMarket"][number]>[] = [
    { key: "market", header: "Market", cell: (r) => r.market },
    { key: "openedAccounts", header: "Opened", align: "right", cell: (r) => fmtNumber(r.openedAccounts), sortValue: (r) => r.openedAccounts },
    { key: "fundedAccounts", header: "Funded", align: "right", cell: (r) => fmtNumber(r.fundedAccounts), sortValue: (r) => r.fundedAccounts },
    { key: "fundingRate", header: "Funding rate", align: "right", cell: (r) => fmtPct(r.fundingRate), sortValue: (r) => r.fundingRate },
  ];
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#D2D1D2] bg-[#FFFFFF] px-4 py-3 text-[12px] text-[#5F6168]">
        Banking operational outcome · Apr–Nov 2026 · Opening cohorts by month/product/market. Not marketing-attributed; never combined with marketing CAC.
      </div>
      <ChartCard title="Monthly funding cohorts" subtitle="Opened and funded accounts by opening month" loading={isLoading}>
        {data?.monthly?.length ? (
          <div className="h-64"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data.monthly}><CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} /><XAxis dataKey="month" tickFormatter={fmtMonth} {...AXIS} /><YAxis yAxisId="left" {...AXIS} width={50} /><YAxis yAxisId="right" orientation="right" {...AXIS} width={44} tickFormatter={(v: number) => fmtPct(v)} /><Tooltip cursor={{ fill: "rgba(148,163,184,0.08)" }} /><Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} /><Bar yAxisId="left" dataKey="openedAccounts" name="Opened" fill={CHART_COLORS[3]} maxBarSize={24} /><Bar yAxisId="left" dataKey="fundedAccounts" name="Funded" fill={CHART_COLORS[0]} maxBarSize={24} /><Line yAxisId="right" dataKey="fundingRate" name="Funding rate" stroke={CHART_COLORS[1]} /></ComposedChart></ResponsiveContainer></div>
        ) : <EmptyState message="No banking cohorts" />}
      </ChartCard>
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title="Product funding" subtitle="8 banking products" loading={isLoading}><DataTable columns={productCols} rows={data?.byProduct ?? []} loading={isLoading} dense rowKey={(r) => r.productId} /></ChartCard>
        <ChartCard title="Market funding" subtitle="10 markets" loading={isLoading}><DataTable columns={marketCols} rows={data?.byMarket ?? []} loading={isLoading} dense rowKey={(r) => r.marketId} /></ChartCard>
      </div>
    </div>
  );
}
