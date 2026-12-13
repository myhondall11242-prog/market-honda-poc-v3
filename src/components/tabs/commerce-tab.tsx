"use client";
import { useAnalyticsQuery } from "@/lib/api";
import type { CommerceResponse } from "@/lib/api-types";
import { KpiCard } from "@/components/analytics/kpi-card";
import { ChartCard, EmptyState, ErrorState } from "@/components/analytics/chart-card";
import { DataTable, type Column } from "@/components/analytics/data-table";
import { CHART_COLORS, AXIS, GRID_STROKE } from "@/lib/chart-theme";
import { fmtCurrency, fmtNumber, fmtMonth } from "@/lib/format";
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import { ShoppingBag, PackageCheck, ReceiptText, Percent } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function CommerceTab() {
  const { data, isLoading, isError, error, refetch } = useAnalyticsQuery<CommerceResponse>("commerce", { filters: [] });
  if (isError) return <ErrorState title="Commerce unavailable" message={error instanceof Error ? error.message : undefined} onRetry={() => refetch()} />;
  const k = data?.kpis;
  const currencyCols: Column<CommerceResponse["byCurrency"][number]>[] = [
    { key: "currency", header: "Currency", cell: (r) => <span className="font-medium">{r.currency}</span> },
    { key: "orders", header: "All orders", align: "right", cell: (r) => fmtNumber(r.orders), sortValue: (r) => r.orders },
    { key: "recognizedOrders", header: "Recognized orders", align: "right", cell: (r) => fmtNumber(r.recognizedOrders), sortValue: (r) => r.recognizedOrders },
    { key: "recognizedNativeAmount", header: "Recognized native", align: "right", cell: (r) => `${fmtNumber(r.recognizedNativeAmount, { decimals: 2 })} ${r.currency}` },
    { key: "recognizedSalesUsd", header: "Recognized USD", align: "right", cell: (r) => fmtCurrency(r.recognizedSalesUsd) },
    { key: "missingFxRows", header: "FX", cell: (r) => <Badge variant="outline" className="text-[10px]">{r.missingFxRows ? `${r.missingFxRows} row(s) unnormalized` : "Covered"}</Badge> },
  ];
  const statusCols: Column<CommerceResponse["byStatus"][number]>[] = [
    { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="text-[10px]">{r.status}</Badge> },
    { key: "orders", header: "Orders", align: "right", cell: (r) => fmtNumber(r.orders), sortValue: (r) => r.orders },
    { key: "nativeAmount", header: "Native amount (mixed currency)", align: "right", cell: (r) => fmtNumber(r.nativeAmount, { decimals: 2 }) },
  ];
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#D2D1D2] bg-[#FFFFFF] px-4 py-3 text-[12px] text-[#5F6168]">
        Commerce orders · Apr–Aug 2026 · Native amounts and USD-normalized recognized sales are reported separately. Completed + shipped = recognized; cancelled + refunded remain excluded and visible.
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Orders" value={fmtNumber(k?.totalOrders)} icon={ShoppingBag} loading={isLoading} accent="slate" />
        <KpiCard label="Recognized orders" value={fmtNumber(k?.recognizedOrders)} icon={PackageCheck} loading={isLoading} accent="teal" />
        <KpiCard label="Recognized sales" value={fmtCurrency(k?.recognizedSalesUsd)} icon={ReceiptText} loading={isLoading} accent="violet" description="USD-normalized" />
        <KpiCard label="AOV" value={fmtCurrency(k?.aovUsd)} icon={Percent} loading={isLoading} accent="amber" description="Recognized sales ÷ recognized orders" />
      </div>
      <ChartCard title="Monthly order economics" subtitle="Recognized and excluded statuses shown separately; USD-normalized" loading={isLoading}>
        {data?.monthly?.length ? (
          <div className="h-64"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data.monthly}><CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} /><XAxis dataKey="month" tickFormatter={fmtMonth} {...AXIS} /><YAxis yAxisId="left" {...AXIS} width={58} /><YAxis yAxisId="right" orientation="right" {...AXIS} width={40} /><Tooltip cursor={{ fill: "rgba(148,163,184,0.08)" }} /><Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} /><Bar yAxisId="left" dataKey="recognizedSalesUsd" name="Recognized sales" fill={CHART_COLORS[0]} maxBarSize={26} /><Bar yAxisId="left" dataKey="otherSalesUsd" name="Cancelled/refunded" fill={CHART_COLORS[2]} maxBarSize={26} /><Line yAxisId="right" dataKey="recognizedOrders" name="Recognized orders" stroke={CHART_COLORS[1]} /></ComposedChart></ResponsiveContainer></div>
        ) : <EmptyState message="No commerce data" />}
      </ChartCard>
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title="Currency coverage" subtitle="Native values are never mixed into one headline" loading={isLoading}><DataTable columns={currencyCols} rows={data?.byCurrency ?? []} loading={isLoading} dense rowKey={(r) => r.currency} /></ChartCard>
        <ChartCard title="Order status" subtitle="Recognized sales excludes cancelled and refunded" loading={isLoading}><DataTable columns={statusCols} rows={data?.byStatus ?? []} loading={isLoading} dense rowKey={(r) => r.status} /></ChartCard>
      </div>
    </div>
  );
}
