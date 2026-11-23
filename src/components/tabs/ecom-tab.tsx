"use client";

import { useAnalyticsQuery } from "@/lib/api";
import type { EcomResponse } from "@/lib/api-types";
import { KpiCard } from "@/components/analytics/kpi-card";
import { ChartCard, EmptyState } from "@/components/analytics/chart-card";
import { DataTable, type Column } from "@/components/analytics/data-table";
import { ChartTooltip } from "@/components/analytics/chart-tooltip";
import { CHART_COLORS, AXIS, GRID_STROKE } from "@/lib/chart-theme";
import { fmtCurrency, fmtNumber, fmtPct, fmtX, fmtMonth } from "@/lib/format";
import {
  ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  PieChart, Pie, Cell, LabelList, BarChart,
} from "recharts";
import { ShoppingCart, DollarSign, Tag, RotateCcw, Target, Package } from "lucide-react";
import { cn } from "@/lib/utils";

const STATUS_COLORS: Record<string, string> = {
  Completed: "#059669",
  Cancelled: "#94a3b8",
  Returned: "#f59e0b",
  Refunded: "#e11d48",
  Pending: "#7c3aed",
};

export function EcomTab() {
  const { data, isLoading } = useAnalyticsQuery<EcomResponse>("ecom");
  const k = data?.kpis;

  const categoryCols: Column<EcomResponse["categories"][number]>[] = [
    { key: "category", header: "Category", cell: (r) => <span className="font-medium text-slate-700">{r.category}</span> },
    { key: "revenue", header: "Revenue", align: "right", cell: (r) => fmtCurrency(r.revenue, { compact: true }), sortValue: (r) => r.revenue },
    { key: "units", header: "Units", align: "right", cell: (r) => fmtNumber(r.units), sortValue: (r) => r.units },
    { key: "orders", header: "Orders", align: "right", cell: (r) => fmtNumber(r.orders), sortValue: (r) => r.orders },
  ];

  const productCols: Column<EcomResponse["topProducts"][number]>[] = [
    { key: "sku", header: "SKU", cell: (r) => <span className="font-mono text-xs text-slate-500">{r.sku}</span> },
    {
      key: "name", header: "Product", cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-700">{r.name}</p>
          <p className="text-[11px] text-slate-400">{r.category}</p>
        </div>
      ), sortValue: (r) => r.name,
    },
    { key: "units", header: "Units", align: "right", cell: (r) => fmtNumber(r.units), sortValue: (r) => r.units },
    { key: "revenue", header: "Revenue", align: "right", cell: (r) => fmtCurrency(r.revenue, { compact: true }), sortValue: (r) => r.revenue },
    {
      key: "margin", header: "Margin", align: "right", cell: (r) => (
        <span
          className={cn(
            "font-semibold tabular-nums",
            r.margin >= 0.4 ? "text-emerald-600" : r.margin >= 0.25 ? "text-amber-600" : "text-rose-600"
          )}
        >
          {fmtPct(r.margin)}
        </span>
      ), sortValue: (r) => r.margin,
    },
  ];

  const campaignCols: Column<EcomResponse["byCampaign"][number]>[] = [
    {
      key: "campaignTitle", header: "Campaign", cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-700">{r.campaignTitle}</p>
          <p className="text-[11px] text-slate-400">{r.campaignKey}</p>
        </div>
      ), sortValue: (r) => r.campaignTitle,
    },
    { key: "orders", header: "Orders", align: "right", cell: (r) => fmtNumber(r.orders), sortValue: (r) => r.orders },
    { key: "revenue", header: "Revenue", align: "right", cell: (r) => fmtCurrency(r.revenue, { compact: true }), sortValue: (r) => r.revenue },
    { key: "aov", header: "AOV", align: "right", cell: (r) => fmtCurrency(r.aov), sortValue: (r) => r.aov },
    { key: "spend", header: "Spend", align: "right", cell: (r) => fmtCurrency(r.spend, { compact: true }), sortValue: (r) => r.spend },
    {
      key: "roas", header: "ROAS", align: "right", cell: (r) => (
        <span className={cn("font-semibold tabular-nums", r.roas >= 4 ? "text-emerald-600" : r.roas >= 2 ? "text-amber-600" : "text-rose-600")}>
          {fmtX(r.roas)}
        </span>
      ), sortValue: (r) => r.roas,
    },
  ];

  return (
    <div className="space-y-4">
      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Orders" value={fmtNumber(k?.orders)} icon={ShoppingCart} loading={isLoading} accent="teal" description="all statuses" />
        <KpiCard label="Net Sales" value={fmtCurrency(k?.netSales, { compact: true })} icon={DollarSign} loading={isLoading} accent="cyan" description="after returns" />
        <KpiCard label="Avg Order Value" value={fmtCurrency(k?.aov)} icon={Tag} loading={isLoading} accent="amber" description="net basis" />
        <KpiCard label="Return Rate" value={fmtPct(k?.returnRate)} icon={RotateCcw} loading={isLoading} accent="rose" description="returned + refunded" />
        <KpiCard label="ROAS" value={fmtX(k?.roas)} icon={Target} loading={isLoading} accent="violet" description="net sales / spend" />
        <KpiCard label="Units Sold" value={fmtNumber(k?.unitsSold)} icon={Package} loading={isLoading} accent="slate" description="net of returns" />
      </div>

      {/* Monthly orders + net sales */}
      <ChartCard title="Monthly performance" subtitle="Order volume and net sales by month" loading={isLoading}>
        {data?.monthly?.length ? (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data.monthly} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" tickFormatter={fmtMonth} {...AXIS} interval="preserveStartEnd" />
                <YAxis yAxisId="left" tickFormatter={(v: number) => fmtNumber(v, { compact: true })} {...AXIS} width={44} />
                <YAxis yAxisId="right" orientation="right" tickFormatter={(v: number) => fmtCurrency(v, { compact: true })} {...AXIS} width={56} />
                <Tooltip
                  content={
                    <ChartTooltip
                      valueFormatter={(v, n) => (n.includes("Net sales") ? fmtCurrency(v, { compact: true }) : fmtNumber(v))}
                      labelFormatter={(l) => fmtMonth(String(l))}
                    />
                  }
                  cursor={{ fill: "rgba(148,163,184,0.08)" }}
                />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} iconType="circle" iconSize={7} />
                <Bar yAxisId="left" dataKey="orders" name="Orders" fill={CHART_COLORS[0]} radius={[3, 3, 0, 0]} maxBarSize={26} />
                <Line yAxisId="right" dataKey="net" name="Net sales" stroke={CHART_COLORS[1]} strokeWidth={2.5} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState message="No orders in the selected range" />
        )}
      </ChartCard>

      {/* Status mix / payments / categories */}
      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard title="Order status mix" subtitle="Share of orders by fulfillment status" loading={isLoading}>
          {data?.statusMix?.length ? (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.statusMix}
                    dataKey="orders"
                    nameKey="status"
                    innerRadius="52%"
                    outerRadius="78%"
                    paddingAngle={2}
                    strokeWidth={2}
                  >
                    {data.statusMix.map((s, i) => (
                      <Cell key={i} fill={STATUS_COLORS[s.status] ?? CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip valueFormatter={(v) => `${fmtNumber(v)} orders`} />} />
                  <Legend wrapperStyle={{ fontSize: 10.5 }} iconType="circle" iconSize={7} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState message="No orders to break down" />
          )}
        </ChartCard>

        <ChartCard title="Payment methods" subtitle="Order value by payment method at checkout" loading={isLoading}>
          {data?.payments?.length ? (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.payments} layout="vertical" margin={{ top: 5, right: 56, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tickFormatter={(v: number) => fmtCurrency(v, { compact: true })} {...AXIS} />
                  <YAxis type="category" dataKey="method" width={72} {...AXIS} tick={{ fontSize: 11, fill: "#64748b" }} interval={0} />
                  <Tooltip content={<ChartTooltip valueFormatter={(v) => fmtCurrency(v, { compact: true })} />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
                  <Bar dataKey="amount" name="Order value" radius={[0, 3, 3, 0]} maxBarSize={18}>
                    {data.payments.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                    <LabelList dataKey="amount" position="right" fontSize={10} fill="#475569" formatter={(v) => (typeof v === "number" ? fmtCurrency(v, { compact: true }) : String(v))} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState message="No payment data" />
          )}
        </ChartCard>

        <ChartCard title="Revenue by category" subtitle="Net product revenue by merchandise category" loading={isLoading}>
          {data?.categories?.length ? (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.categories} layout="vertical" margin={{ top: 5, right: 56, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tickFormatter={(v: number) => fmtCurrency(v, { compact: true })} {...AXIS} />
                  <YAxis type="category" dataKey="category" width={84} {...AXIS} tick={{ fontSize: 11, fill: "#64748b" }} interval={0} />
                  <Tooltip content={<ChartTooltip valueFormatter={(v) => fmtCurrency(v, { compact: true })} />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
                  <Bar dataKey="revenue" name="Revenue" fill={CHART_COLORS[0]} radius={[0, 3, 3, 0]} maxBarSize={18}>
                    <LabelList dataKey="revenue" position="right" fontSize={10} fill="#475569" formatter={(v) => (typeof v === "number" ? fmtCurrency(v, { compact: true }) : String(v))} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState message="No category data" />
          )}
        </ChartCard>
      </div>

      {/* Top products + category table */}
      <div className="grid gap-4 xl:grid-cols-5">
        <ChartCard
          title="Top products"
          subtitle="Best-selling SKUs by net revenue"
          className="xl:col-span-3"
          loading={isLoading}
          noPadding
          contentClassName="px-4 pb-4 pt-1"
        >
          <DataTable
            columns={productCols}
            rows={data?.topProducts ?? []}
            loading={isLoading}
            maxHeight="max-h-80"
            dense
            initialSort={{ key: "revenue", dir: "desc" }}
            rowKey={(r) => r.sku}
            emptyMessage="No products sold in range"
          />
        </ChartCard>

        <ChartCard
          title="Category detail"
          subtitle="Revenue, units and orders by category"
          className="xl:col-span-2"
          loading={isLoading}
          noPadding
          contentClassName="px-4 pb-4 pt-1"
        >
          <DataTable
            columns={categoryCols}
            rows={data?.categories ?? []}
            loading={isLoading}
            maxHeight="max-h-80"
            dense
            initialSort={{ key: "revenue", dir: "desc" }}
            rowKey={(r) => r.category}
            emptyMessage="No category data"
          />
        </ChartCard>
      </div>

      {/* Campaign ROAS */}
      <ChartCard
        title="Campaign ROAS"
        subtitle="E-commerce orders, revenue and return on ad spend by attributed campaign"
        loading={isLoading}
        noPadding
        contentClassName="px-4 pb-4 pt-1"
      >
        <DataTable
          columns={campaignCols}
          rows={data?.byCampaign ?? []}
          loading={isLoading}
          maxHeight="max-h-80"
          dense
          initialSort={{ key: "roas", dir: "desc" }}
          rowKey={(r) => r.campaignKey}
          emptyMessage="No attributed campaigns in range"
        />
      </ChartCard>
    </div>
  );
}
