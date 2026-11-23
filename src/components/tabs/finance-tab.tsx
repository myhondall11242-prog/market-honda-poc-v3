"use client";

import { useMemo } from "react";
import { useAnalyticsQuery } from "@/lib/api";
import type { FinanceResponse } from "@/lib/api-types";
import { KpiCard } from "@/components/analytics/kpi-card";
import { ChartCard, EmptyState } from "@/components/analytics/chart-card";
import { DataTable, type Column } from "@/components/analytics/data-table";
import { ChartTooltip } from "@/components/analytics/chart-tooltip";
import { CHART_COLORS, AXIS, GRID_STROKE, NEUTRAL } from "@/lib/chart-theme";
import { fmtCurrency, fmtNumber, fmtPct, fmtMonth, fmtDate, safeDiv } from "@/lib/format";
import {
  ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  PieChart, Pie, Cell,
} from "recharts";
import { DollarSign, ReceiptText, BookOpenCheck, Scale, CheckCheck, Hourglass } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

const KPI_ACCENTS: Record<string, string> = {
  teal: "bg-teal-50 text-teal-600",
  amber: "bg-amber-50 text-amber-600",
  rose: "bg-rose-50 text-rose-600",
  violet: "bg-violet-50 text-violet-600",
  cyan: "bg-cyan-50 text-cyan-600",
  slate: "bg-slate-100 text-slate-600",
};

/** KpiCard variant that allows a colored value (mirrors KpiCard layout). */
function KpiValueCard({
  label, value, valueClassName, icon: Icon, accent = "teal", description, loading,
}: {
  label: string;
  value: string;
  valueClassName?: string;
  icon: LucideIcon;
  accent?: "teal" | "amber" | "rose" | "violet" | "cyan" | "slate";
  description?: string;
  loading?: boolean;
}) {
  if (loading) {
    return (
      <Card>
        <CardContent className="p-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="mt-3 h-8 w-32" />
          <Skeleton className="mt-2 h-3 w-20" />
        </CardContent>
      </Card>
    );
  }
  return (
    <Card className="group transition-shadow hover:shadow-md">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</p>
            <p className={cn("mt-1.5 truncate text-2xl font-semibold tracking-tight tabular-nums text-slate-900", valueClassName)}>{value}</p>
          </div>
          <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", KPI_ACCENTS[accent])}>
            <Icon size={18} />
          </div>
        </div>
        {description ? <p className="mt-2 truncate text-[11px] text-slate-400">{description}</p> : null}
      </CardContent>
    </Card>
  );
}

function varianceTone(v: number): string {
  if (v > 0) return "text-emerald-600";
  if (v < 0) return "text-rose-600";
  return "text-slate-500";
}

/** Tone by variance magnitude relative to a base amount (e.g. invoiced total). */
function magnitudeTone(v: number, base: number): string {
  const mag = Math.abs(safeDiv(v, base));
  if (mag < 0.005) return "text-emerald-600";
  if (mag < 0.02) return "text-amber-600";
  return "text-rose-600";
}

function reconStatusClass(status: string): string {
  const s = status.toLowerCase();
  if (s.includes("unmatched")) return "border-rose-200 bg-rose-50 text-rose-700";
  if (s.includes("matched")) return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (s.includes("pending") || s.includes("invoice only")) return "border-amber-200 bg-amber-50 text-amber-700";
  if (s.includes("platform only") || s.includes("missing")) return "border-rose-200 bg-rose-50 text-rose-700";
  return "border-slate-200 bg-slate-100 text-slate-600";
}

function invoiceStatusClass(status: string): string {
  const s = status.toLowerCase();
  if (s.includes("disput")) return "border-rose-200 bg-rose-50 text-rose-700";
  if (s.includes("pend")) return "border-amber-200 bg-amber-50 text-amber-700";
  if (s.includes("paid")) return "border-emerald-200 bg-emerald-50 text-emerald-700";
  return "border-slate-200 bg-slate-100 text-slate-600";
}

function lineTypeClass(lineType: string): string {
  const s = lineType.toLowerCase();
  if (s.includes("media")) return "border-cyan-200 bg-cyan-50 text-cyan-700";
  if (s.includes("fee")) return "border-amber-200 bg-amber-50 text-amber-700";
  if (s.includes("production") || s.includes("creative")) return "border-violet-200 bg-violet-50 text-violet-700";
  return "border-slate-200 bg-slate-100 text-slate-600";
}

function fmtPeriod(period: string): string {
  return /^\d{4}-\d{2}$/.test(period) ? fmtMonth(period) : period;
}

export function FinanceTab() {
  const { data, isLoading } = useAnalyticsQuery<FinanceResponse>("finance");
  const k = data?.kpis;

  const glTop = useMemo(
    () => [...(data?.gl ?? [])].sort((a, b) => b.debit - a.debit).slice(0, 15),
    [data?.gl]
  );

  const varianceCols: Column<FinanceResponse["varianceByCampaign"][number]>[] = [
    {
      key: "campaignTitle", header: "Campaign", cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-700">{r.campaignTitle}</p>
          <p className="text-[11px] text-slate-400">{r.campaignKey}</p>
        </div>
      ), sortValue: (r) => r.campaignTitle,
    },
    { key: "platformSpend", header: "Platform Spend", align: "right", cell: (r) => fmtCurrency(r.platformSpend, { compact: true }), sortValue: (r) => r.platformSpend },
    { key: "invoiced", header: "Invoiced", align: "right", cell: (r) => fmtCurrency(r.invoiced, { compact: true }), sortValue: (r) => r.invoiced },
    {
      key: "variance", header: "Variance", align: "right", cell: (r) => (
        <span className={cn("font-semibold tabular-nums", varianceTone(r.variance))}>
          {r.variance > 0 ? "+" : ""}{fmtCurrency(r.variance, { compact: true })}
        </span>
      ), sortValue: (r) => r.variance,
    },
    {
      key: "variancePct", header: "Variance %", align: "right", cell: (r) => (
        <span className={cn("font-semibold tabular-nums", varianceTone(r.variancePct))}>{fmtPct(r.variancePct)}</span>
      ), sortValue: (r) => r.variancePct,
    },
  ];

  const invoiceCols: Column<FinanceResponse["invoices"][number]>[] = [
    { key: "invoiceNo", header: "Invoice #", cell: (r) => <span className="font-mono text-[11px] text-slate-500">{r.invoiceNo}</span> },
    { key: "supplier", header: "Supplier", cell: (r) => <span className="font-medium text-slate-700">{r.supplier}</span>, sortValue: (r) => r.supplier },
    { key: "campaignTitle", header: "Campaign", cell: (r) => <span className="block max-w-[150px] truncate text-slate-600">{r.campaignTitle}</span> },
    { key: "period", header: "Period", cell: (r) => <span className="font-mono text-[11px] text-slate-500">{fmtPeriod(r.period)}</span> },
    {
      key: "lineType", header: "Line Type", cell: (r) => (
        <Badge variant="outline" className={cn("text-[10px]", lineTypeClass(r.lineType))}>{r.lineType}</Badge>
      ),
    },
    { key: "amount", header: "Amount", align: "right", cell: (r) => fmtCurrency(r.amount, { compact: true }), sortValue: (r) => r.amount },
    {
      key: "status", header: "Status", cell: (r) => (
        <Badge variant="outline" className={cn("text-[10px]", invoiceStatusClass(r.status))}>{r.status}</Badge>
      ),
    },
    { key: "received", header: "Received", align: "right", cell: (r) => <span className="text-slate-500">{fmtDate(r.received)}</span>, sortValue: (r) => r.received },
  ];

  const glCols: Column<FinanceResponse["gl"][number]>[] = [
    { key: "month", header: "Month", cell: (r) => <span className="text-slate-600">{fmtMonth(r.month)}</span>, sortValue: (r) => r.month },
    { key: "account", header: "Account", cell: (r) => <span className="font-mono text-[11px] text-slate-600">{r.account}</span> },
    { key: "debit", header: "Debit", align: "right", cell: (r) => fmtCurrency(r.debit, { compact: true }), sortValue: (r) => r.debit },
    { key: "credit", header: "Credit", align: "right", cell: (r) => fmtCurrency(r.credit, { compact: true }), sortValue: (r) => r.credit },
  ];

  return (
    <div className="space-y-4">
      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Platform Spend" value={fmtCurrency(k?.platformSpend, { compact: true })} icon={DollarSign} loading={isLoading} accent="slate" description="vendor platform totals" />
        <KpiCard label="Invoiced" value={fmtCurrency(k?.invoiced, { compact: true })} icon={ReceiptText} loading={isLoading} accent="cyan" description="net invoice lines" />
        <KpiCard label="GL Posted" value={fmtCurrency(k?.glPosted, { compact: true })} icon={BookOpenCheck} loading={isLoading} accent="violet" description="posted to general ledger" />
        <KpiValueCard
          label="Invoice−GL Variance"
          value={fmtCurrency(k?.invoiceGlVariance, { compact: true })}
          valueClassName={k ? magnitudeTone(k.invoiceGlVariance, k.invoiced || k.glPosted || 1) : undefined}
          icon={Scale}
          accent="amber"
          description="invoice net minus GL posted"
          loading={isLoading}
        />
        <KpiCard label="Reconciliation Rate" value={fmtPct(k?.reconciliationRate)} icon={CheckCheck} loading={isLoading} accent="teal" description="invoice lines matched to GL" />
        <KpiCard label="Pending Invoices" value={fmtNumber(k?.pendingInvoices)} icon={Hourglass} loading={isLoading} accent="rose" description="awaiting GL posting" />
      </div>

      {/* Three-way reconciliation + status mix */}
      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Three-way reconciliation"
          subtitle="Platform spend vs invoiced net vs GL posted by month, with invoice−GL variance on the right axis"
          loading={isLoading}
        >
          {data?.monthly?.length ? (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data.monthly} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" tickFormatter={fmtMonth} {...AXIS} interval="preserveStartEnd" />
                  <YAxis yAxisId="left" tickFormatter={(v: number) => fmtCurrency(v, { compact: true })} {...AXIS} width={62} />
                  <YAxis yAxisId="right" orientation="right" tickFormatter={(v: number) => fmtCurrency(v, { compact: true })} {...AXIS} width={56} />
                  <Tooltip
                    content={<ChartTooltip valueFormatter={(v) => fmtCurrency(v, { compact: true })} labelFormatter={(l) => fmtMonth(String(l))} />}
                    cursor={{ fill: "rgba(148,163,184,0.08)" }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} iconType="circle" iconSize={7} />
                  <Bar yAxisId="left" dataKey="platformSpend" name="Platform spend" fill={CHART_COLORS[0]} radius={[3, 3, 0, 0]} maxBarSize={20} />
                  <Bar yAxisId="left" dataKey="invoiceNet" name="Invoiced net" fill={CHART_COLORS[1]} radius={[3, 3, 0, 0]} maxBarSize={20} />
                  <Line yAxisId="left" dataKey="glNet" name="GL posted" stroke={CHART_COLORS[3]} strokeWidth={2.5} dot={false} />
                  <Line yAxisId="right" dataKey="variance" name="Variance" stroke={NEUTRAL} strokeWidth={1.8} strokeDasharray="5 3" dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState message="No reconciliation activity in the selected range" />
          )}
        </ChartCard>

        <ChartCard title="Reconciliation status mix" subtitle="Campaign-month linkage by reconciliation status" loading={isLoading}>
          {data?.statusMix?.length ? (
            <div className="max-h-72 space-y-2 overflow-y-auto scrollbar-thin py-1 pr-1">
              {data.statusMix.map((s) => (
                <div key={s.status} className="rounded-lg border border-slate-100 bg-slate-50/60 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className={cn("max-w-[72%] truncate text-[10.5px]", reconStatusClass(s.status))}>{s.status}</Badge>
                    <span className="shrink-0 text-[11px] text-slate-500 tabular-nums">{fmtNumber(s.links)} links</span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">Invoiced</p>
                      <p className="mt-0.5 text-xs font-semibold text-slate-700 tabular-nums">{fmtCurrency(s.invoiceNet, { compact: true })}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">GL posted</p>
                      <p className="mt-0.5 text-xs font-semibold text-slate-700 tabular-nums">{fmtCurrency(s.glNet, { compact: true })}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="No reconciliation statuses to show" />
          )}
        </ChartCard>
      </div>

      {/* Variance by campaign */}
      <ChartCard
        title="Variance by campaign"
        subtitle="Platform spend vs invoiced amounts by campaign, ranked by open variance"
        loading={isLoading}
        noPadding
        contentClassName="px-4 pb-4 pt-1"
      >
        <DataTable
          columns={varianceCols}
          rows={data?.varianceByCampaign ?? []}
          loading={isLoading}
          maxHeight="max-h-80"
          dense
          initialSort={{ key: "variance", dir: "desc" }}
          rowKey={(r) => r.campaignKey}
          emptyMessage="No campaign variance in range"
        />
      </ChartCard>

      {/* Vendor invoices + GL postings */}
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard
          title="Vendor invoices"
          subtitle="Invoice register with supplier, campaign and payment status"
          loading={isLoading}
          noPadding
          contentClassName="px-4 pb-4 pt-1"
        >
          <DataTable
            columns={invoiceCols}
            rows={data?.invoices ?? []}
            loading={isLoading}
            maxHeight="max-h-80"
            dense
            initialSort={{ key: "received", dir: "desc" }}
            rowKey={(r) => r.invoiceNo}
            emptyMessage="No invoices in range"
          />
        </ChartCard>

        <ChartCard title="GL postings by account" subtitle="Debit mix by GL account with monthly posting detail" loading={isLoading}>
          {data?.accountMix?.length || glTop.length ? (
            <div className="space-y-3 pt-1">
              {data?.accountMix?.length ? (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.accountMix}
                        dataKey="debit"
                        nameKey="account"
                        innerRadius="52%"
                        outerRadius="78%"
                        paddingAngle={2}
                        strokeWidth={2}
                      >
                        {data.accountMix.map((_, i) => (
                          <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip valueFormatter={(v) => fmtCurrency(v, { compact: true })} />} />
                      <Legend wrapperStyle={{ fontSize: 10.5 }} iconType="circle" iconSize={7} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : null}
              {glTop.length ? (
                <div>
                  <Separator className="mb-2 bg-slate-100" />
                  <p className="mb-1.5 text-[10px] font-semibold tracking-[0.1em] text-slate-400 uppercase">Monthly postings — top 15 by debit</p>
                  <DataTable
                    columns={glCols}
                    rows={glTop}
                    maxHeight="max-h-48"
                    dense
                    initialSort={{ key: "debit", dir: "desc" }}
                    rowKey={(r, i) => `${r.month}-${r.account}-${i}`}
                    emptyMessage="No GL postings"
                  />
                </div>
              ) : null}
            </div>
          ) : (
            <EmptyState message="No GL postings in range" />
          )}
        </ChartCard>
      </div>
    </div>
  );
}
