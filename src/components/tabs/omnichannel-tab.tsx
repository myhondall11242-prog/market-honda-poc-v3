"use client";

import { useAnalyticsQuery } from "@/lib/api";
import type { OmnichannelResponse } from "@/lib/api-types";
import { KpiCard } from "@/components/analytics/kpi-card";
import { ChartCard, EmptyState } from "@/components/analytics/chart-card";
import { DataTable, type Column } from "@/components/analytics/data-table";
import { ChartTooltip } from "@/components/analytics/chart-tooltip";
import { CHART_COLORS, AXIS, GRID_STROKE } from "@/lib/chart-theme";
import { fmtCurrency, fmtNumber, fmtPct, fmtMonth, fmtDate } from "@/lib/format";
import {
  ResponsiveContainer, ComposedChart, BarChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  PieChart, Pie, Cell,
} from "recharts";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Mail, MailCheck, Signpost, MonitorPlay, Tv, PhoneCall, Users, Handshake, Building2,
} from "lucide-react";
import { cn } from "@/lib/utils";

export function OmnichannelTab() {
  const { data, isLoading } = useAnalyticsQuery<OmnichannelResponse>("omnichannel");
  const k = data?.kpis;

  // Median cost-per-response across DM campaigns, used for relative cost coloring
  const dmCampaigns = data?.directMailCampaigns ?? [];
  const sortedCpr = dmCampaigns
    .map((c) => c.costPerResponse)
    .filter((v) => Number.isFinite(v))
    .sort((a, b) => a - b);
  const cprMedian = sortedCpr.length > 0 ? sortedCpr[Math.floor(sortedCpr.length / 2)] : 0;

  const dmCols: Column<OmnichannelResponse["directMailCampaigns"][number]>[] = [
    {
      key: "campaignTitle",
      header: "Campaign",
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-700">{r.campaignTitle}</p>
          <p className="text-[11px] text-slate-400">{r.campaignKey}</p>
        </div>
      ),
      sortValue: (r) => r.campaignTitle,
    },
    { key: "jobs", header: "Jobs", align: "right", cell: (r) => fmtNumber(r.jobs), sortValue: (r) => r.jobs },
    { key: "delivered", header: "Delivered", align: "right", cell: (r) => fmtNumber(r.delivered), sortValue: (r) => r.delivered },
    { key: "responses", header: "Responses", align: "right", cell: (r) => fmtNumber(r.responses), sortValue: (r) => r.responses },
    { key: "responseRate", header: "Response Rate", align: "right", cell: (r) => fmtPct(r.responseRate), sortValue: (r) => r.responseRate },
    { key: "qrRate", header: "QR Rate", align: "right", cell: (r) => fmtPct(r.qrRate, 2), sortValue: (r) => r.qrRate },
    { key: "cost", header: "Cost", align: "right", cell: (r) => fmtCurrency(r.cost, { compact: true }), sortValue: (r) => r.cost },
    {
      key: "costPerResponse",
      header: "Cost / Response",
      align: "right",
      cell: (r) => (
        <span
          className={cn(
            "font-semibold tabular-nums",
            cprMedian > 0 && r.costPerResponse <= cprMedian
              ? "text-emerald-600"
              : cprMedian > 0 && r.costPerResponse <= cprMedian * 1.5
                ? "text-amber-600"
                : "text-rose-600"
          )}
        >
          {fmtCurrency(r.costPerResponse)}
        </span>
      ),
      sortValue: (r) => r.costPerResponse,
    },
  ];

  const billboardCols: Column<OmnichannelResponse["billboards"][number]>[] = [
    {
      key: "campaignTitle",
      header: "Campaign",
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-700">{r.campaignTitle}</p>
          <p className="text-[11px] text-slate-400">{r.campaignKey}</p>
        </div>
      ),
      sortValue: (r) => r.campaignTitle,
    },
    { key: "market", header: "Market", cell: (r) => <span className="font-medium text-slate-700">{r.market}</span>, sortValue: (r) => r.market },
    { key: "vendor", header: "Vendor", cell: (r) => r.vendor, sortValue: (r) => r.vendor },
    { key: "format", header: "Format", cell: (r) => r.format, sortValue: (r) => r.format },
    { key: "weeks", header: "Weeks", align: "right", cell: (r) => fmtNumber(r.weeks), sortValue: (r) => r.weeks },
    { key: "impressions", header: "Impressions", align: "right", cell: (r) => fmtNumber(r.impressions, { compact: true }), sortValue: (r) => r.impressions },
    { key: "cost", header: "Cost", align: "right", cell: (r) => fmtCurrency(r.cost, { compact: true }), sortValue: (r) => r.cost },
    { key: "cpm", header: "CPM", align: "right", cell: (r) => fmtCurrency(r.cpm, { decimals: 2 }), sortValue: (r) => r.cpm },
  ];

  const doohCols: Column<OmnichannelResponse["dooh"][number]>[] = [
    {
      key: "campaignTitle",
      header: "Campaign",
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-700">{r.campaignTitle}</p>
          <p className="text-[11px] text-slate-400">{r.campaignKey}</p>
        </div>
      ),
      sortValue: (r) => r.campaignTitle,
    },
    { key: "network", header: "Network", cell: (r) => <span className="font-medium text-slate-700">{r.network}</span>, sortValue: (r) => r.network },
    { key: "plays", header: "Plays", align: "right", cell: (r) => fmtNumber(r.plays, { compact: true }), sortValue: (r) => r.plays },
    { key: "audience", header: "Audience", align: "right", cell: (r) => fmtNumber(r.audience, { compact: true }), sortValue: (r) => r.audience },
    { key: "qrScans", header: "QR Scans", align: "right", cell: (r) => fmtNumber(r.qrScans), sortValue: (r) => r.qrScans },
    { key: "cost", header: "Cost", align: "right", cell: (r) => fmtCurrency(r.cost, { compact: true }), sortValue: (r) => r.cost },
  ];

  const broadcastCols: Column<OmnichannelResponse["broadcast"][number]>[] = [
    {
      key: "campaignTitle",
      header: "Campaign",
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-700">{r.campaignTitle}</p>
          <p className="text-[11px] text-slate-400">{r.campaignKey}</p>
        </div>
      ),
      sortValue: (r) => r.campaignTitle,
    },
    { key: "station", header: "Station", cell: (r) => <span className="font-medium text-slate-700">{r.station}</span>, sortValue: (r) => r.station },
    { key: "tier", header: "Tier", cell: (r) => r.tier, sortValue: (r) => r.tier },
    { key: "spots", header: "Spots Planned", align: "right", cell: (r) => fmtNumber(r.spots), sortValue: (r) => r.spots },
    {
      key: "aired",
      header: "Aired",
      align: "right",
      cell: (r) => {
        const fill = r.spots > 0 ? r.aired / r.spots : 0;
        return (
          <span className={cn("font-medium tabular-nums", fill >= 0.95 ? "text-emerald-600" : fill >= 0.8 ? "text-amber-600" : "text-rose-600")}>
            {fmtNumber(r.aired)}
          </span>
        );
      },
      sortValue: (r) => r.aired,
    },
    { key: "reach", header: "Reach", align: "right", cell: (r) => fmtNumber(r.reach, { compact: true }), sortValue: (r) => r.reach },
    { key: "cost", header: "Cost", align: "right", cell: (r) => fmtCurrency(r.cost, { compact: true }), sortValue: (r) => r.cost },
    { key: "costPerThousand", header: "CPM", align: "right", cell: (r) => fmtCurrency(r.costPerThousand, { decimals: 2 }), sortValue: (r) => r.costPerThousand },
  ];

  const branchCols: Column<OmnichannelResponse["branchEvents"][number]>[] = [
    {
      key: "title",
      header: "Event",
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-700">{r.title}</p>
          <p className="text-[11px] text-slate-400">{r.eventCode}</p>
        </div>
      ),
      sortValue: (r) => r.title,
    },
    { key: "type", header: "Type", cell: (r) => r.type, sortValue: (r) => r.type },
    { key: "market", header: "Market", cell: (r) => r.market, sortValue: (r) => r.market },
    { key: "date", header: "Date", cell: (r) => <span className="text-slate-500">{fmtDate(r.date)}</span>, sortValue: (r) => r.date },
    { key: "registrations", header: "Registrations", align: "right", cell: (r) => fmtNumber(r.registrations), sortValue: (r) => r.registrations },
    { key: "attended", header: "Attended", align: "right", cell: (r) => fmtNumber(r.attended), sortValue: (r) => r.attended },
    { key: "appointments", header: "Appointments", align: "right", cell: (r) => fmtNumber(r.appointments), sortValue: (r) => r.appointments },
    { key: "budget", header: "Budget", align: "right", cell: (r) => fmtCurrency(r.budget, { compact: true }), sortValue: (r) => r.budget },
  ];

  return (
    <div className="space-y-4">
      {/* Offline KPI row */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label="DM Delivered"
          value={fmtNumber(k?.dmDelivered)}
          icon={Mail}
          loading={isLoading}
          accent="teal"
          description={k ? `QR scan rate ${fmtPct(k.qrScanRate)}` : undefined}
        />
        <KpiCard label="DM Response Rate" value={fmtPct(k?.dmResponseRate)} icon={MailCheck} loading={isLoading} accent="cyan" description="responses / delivered" />
        <KpiCard label="Billboard Impressions" value={fmtNumber(k?.billboardImpressions, { compact: true })} icon={Signpost} loading={isLoading} accent="amber" description="static out-of-home panels" />
        <KpiCard label="DOOH Plays" value={fmtNumber(k?.doohPlays, { compact: true })} icon={MonitorPlay} loading={isLoading} accent="violet" description="digital out-of-home networks" />
        <KpiCard label="TV Reach" value={fmtNumber(k?.tvReach, { compact: true })} icon={Tv} loading={isLoading} accent="rose" description={k ? `${fmtNumber(k.tvSpots)} spots aired` : undefined} />
        <KpiCard
          label="Call Connected Rate"
          value={fmtPct(k?.connectedRate)}
          icon={PhoneCall}
          loading={isLoading}
          accent="slate"
          description={k ? `${fmtNumber(k.calls, { compact: true })} calls handled` : undefined}
        />
      </div>

      {/* Channel economics */}
      <ChartCard title="Channel economics" subtitle="Spend and funded accounts by acquisition channel with blended CAC (dual axis)" loading={isLoading}>
        {data?.channelCompare?.length ? (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data.channelCompare} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="channel" {...AXIS} interval={0} angle={-18} textAnchor="end" height={52} tick={{ fontSize: 10, fill: "#64748b" }} />
                <YAxis yAxisId="left" tickFormatter={(v: number) => fmtCurrency(v, { compact: true })} {...AXIS} width={56} />
                <YAxis yAxisId="right" orientation="right" tickFormatter={(v: number) => fmtNumber(v, { decimals: 0 })} {...AXIS} width={44} />
                <Tooltip
                  content={
                    <ChartTooltip
                      valueFormatter={(v, n) => (n === "CAC" ? fmtCurrency(v) : n.includes("Spend") ? fmtCurrency(v, { compact: true }) : fmtNumber(v))}
                    />
                  }
                  cursor={{ fill: "rgba(148,163,184,0.08)" }}
                />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} iconType="circle" iconSize={7} />
                <Bar yAxisId="left" dataKey="spend" name="Spend" fill={CHART_COLORS[0]} radius={[3, 3, 0, 0]} maxBarSize={26} />
                <Bar yAxisId="right" dataKey="fundedAccounts" name="Funded accounts" fill={CHART_COLORS[1]} radius={[3, 3, 0, 0]} maxBarSize={26} />
                <Line yAxisId="right" dataKey="cac" name="CAC" stroke={CHART_COLORS[3]} strokeWidth={2.5} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState message="No channel data in range" />
        )}
      </ChartCard>

      <Tabs defaultValue="direct-mail" className="gap-4">
        <TabsList className="grid w-full grid-cols-3 md:inline-flex md:w-auto">
          <TabsTrigger value="direct-mail" className="gap-1.5">
            <Mail className="h-3.5 w-3.5" />
            Direct Mail
          </TabsTrigger>
          <TabsTrigger value="outdoor" className="gap-1.5">
            <Signpost className="h-3.5 w-3.5" />
            Outdoor
          </TabsTrigger>
          <TabsTrigger value="broadcast" className="gap-1.5">
            <Tv className="h-3.5 w-3.5" />
            TV &amp; Broadcast
          </TabsTrigger>
          <TabsTrigger value="call-center" className="gap-1.5">
            <PhoneCall className="h-3.5 w-3.5" />
            Call Center
          </TabsTrigger>
          <TabsTrigger value="branch" className="gap-1.5">
            <Building2 className="h-3.5 w-3.5" />
            Branch &amp; Referral
          </TabsTrigger>
        </TabsList>

        {/* ---------------- Direct Mail ---------------- */}
        <TabsContent value="direct-mail" className="space-y-4">
          <ChartCard title="Direct mail volume and response" subtitle="Monthly delivered pieces with response trend (dual axis)" loading={isLoading}>
            {data?.directMailMonthly?.length ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={data.directMailMonthly} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                    <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" tickFormatter={fmtMonth} {...AXIS} interval="preserveStartEnd" />
                    <YAxis yAxisId="left" tickFormatter={(v: number) => fmtNumber(v, { compact: true })} {...AXIS} width={48} />
                    <YAxis yAxisId="right" orientation="right" tickFormatter={(v: number) => fmtNumber(v)} {...AXIS} width={44} />
                    <Tooltip content={<ChartTooltip valueFormatter={(v) => fmtNumber(v)} labelFormatter={(l) => fmtMonth(String(l))} />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} iconType="circle" iconSize={7} />
                    <Bar yAxisId="left" dataKey="delivered" name="Delivered" fill={CHART_COLORS[0]} radius={[3, 3, 0, 0]} maxBarSize={26} />
                    <Line yAxisId="right" dataKey="responses" name="Responses" stroke={CHART_COLORS[1]} strokeWidth={2.5} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState message="No direct mail jobs in range" />
            )}
          </ChartCard>

          <ChartCard
            title="Direct mail campaigns"
            subtitle="Jobs, response quality and cost efficiency by campaign"
            loading={isLoading}
            noPadding
            contentClassName="px-4 pb-4 pt-1"
          >
            <DataTable
              columns={dmCols}
              rows={dmCampaigns}
              loading={isLoading}
              maxHeight="max-h-80"
              dense
              initialSort={{ key: "delivered", dir: "desc" }}
              rowKey={(r, i) => `${r.campaignKey}-dm-${i}`}
              emptyMessage="No direct mail campaigns in range"
            />
          </ChartCard>
        </TabsContent>

        {/* ---------------- Outdoor ---------------- */}
        <TabsContent value="outdoor" className="space-y-4">
          <ChartCard
            title="Billboard placements"
            subtitle="Static out-of-home panels with impressions and cost efficiency"
            loading={isLoading}
            noPadding
            contentClassName="px-4 pb-4 pt-1"
          >
            <DataTable
              columns={billboardCols}
              rows={data?.billboards ?? []}
              loading={isLoading}
              maxHeight="max-h-80"
              dense
              initialSort={{ key: "impressions", dir: "desc" }}
              rowKey={(r, i) => `${r.campaignKey}-bb-${i}`}
              emptyMessage="No billboard placements in range"
            />
          </ChartCard>

          <ChartCard
            title="Digital out-of-home (DOOH)"
            subtitle="Programmatic place-based plays, audience reach and QR engagement"
            loading={isLoading}
            noPadding
            contentClassName="px-4 pb-4 pt-1"
          >
            <DataTable
              columns={doohCols}
              rows={data?.dooh ?? []}
              loading={isLoading}
              maxHeight="max-h-80"
              dense
              initialSort={{ key: "plays", dir: "desc" }}
              rowKey={(r, i) => `${r.campaignKey}-dooh-${i}`}
              emptyMessage="No DOOH campaigns in range"
            />
          </ChartCard>
        </TabsContent>

        {/* ---------------- TV & Broadcast ---------------- */}
        <TabsContent value="broadcast" className="space-y-4">
          <ChartCard
            title="Broadcast buys"
            subtitle="Planned vs aired spots, reach and cost per thousand by station"
            loading={isLoading}
            noPadding
            contentClassName="px-4 pb-4 pt-1"
          >
            <DataTable
              columns={broadcastCols}
              rows={data?.broadcast ?? []}
              loading={isLoading}
              maxHeight="max-h-80"
              dense
              initialSort={{ key: "reach", dir: "desc" }}
              rowKey={(r, i) => `${r.campaignKey}-tv-${i}`}
              emptyMessage="No broadcast buys in range"
            />
          </ChartCard>
        </TabsContent>

        {/* ---------------- Call Center ---------------- */}
        <TabsContent value="call-center" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title="Monthly call volume" subtitle="Inbound calls with connected and converted outcomes (dual axis)" loading={isLoading}>
              {data?.callsMonthly?.length ? (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data.callsMonthly} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                      <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="month" tickFormatter={fmtMonth} {...AXIS} interval="preserveStartEnd" />
                      <YAxis yAxisId="left" tickFormatter={(v: number) => fmtNumber(v, { compact: true })} {...AXIS} width={48} />
                      <YAxis yAxisId="right" orientation="right" tickFormatter={(v: number) => fmtNumber(v)} {...AXIS} width={44} />
                      <Tooltip content={<ChartTooltip valueFormatter={(v) => fmtNumber(v)} labelFormatter={(l) => fmtMonth(String(l))} />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
                      <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} iconType="circle" iconSize={7} />
                      <Bar yAxisId="left" dataKey="calls" name="Calls" fill="#94a3b8" radius={[3, 3, 0, 0]} maxBarSize={22} />
                      <Line yAxisId="right" dataKey="connected" name="Connected" stroke={CHART_COLORS[0]} strokeWidth={2.5} dot={false} />
                      <Line yAxisId="right" dataKey="converted" name="Converted" stroke={CHART_COLORS[1]} strokeWidth={2.5} dot={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState message="No call activity in range" />
              )}
            </ChartCard>

            <ChartCard title="Call dispositions" subtitle="Final outcome of handled inbound calls" loading={isLoading}>
              {data?.callDispositions?.length ? (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.callDispositions}
                        dataKey="count"
                        nameKey="disposition"
                        innerRadius="52%"
                        outerRadius="78%"
                        paddingAngle={2}
                        strokeWidth={2}
                      >
                        {data.callDispositions.map((_, i) => (
                          <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip valueFormatter={(v) => `${fmtNumber(v)} calls`} />} />
                      <Legend wrapperStyle={{ fontSize: 10.5 }} iconType="circle" iconSize={7} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState message="No call dispositions in range" />
              )}
            </ChartCard>
          </div>
        </TabsContent>

        {/* ---------------- Branch & Referral ---------------- */}
        <TabsContent value="branch" className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <KpiCard label="Branch Event Attendees" value={fmtNumber(k?.branchAttendees)} icon={Users} loading={isLoading} accent="teal" description="across hosted branch events" />
            <KpiCard label="Referrals Completed" value={fmtNumber(k?.referralCompleted)} icon={Handshake} loading={isLoading} accent="cyan" description="successful referral conversions" />
          </div>

          <ChartCard title="Referral pipeline by month" subtitle="Completed, pending, expired and rejected referrals (stacked)" loading={isLoading}>
            {data?.referrals?.length ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.referrals} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                    <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" tickFormatter={fmtMonth} {...AXIS} interval="preserveStartEnd" />
                    <YAxis tickFormatter={(v: number) => fmtNumber(v)} {...AXIS} width={44} />
                    <Tooltip content={<ChartTooltip valueFormatter={(v) => fmtNumber(v)} labelFormatter={(l) => fmtMonth(String(l))} />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} iconType="circle" iconSize={7} />
                    <Bar dataKey="completed" name="Completed" stackId="ref" fill={CHART_COLORS[0]} maxBarSize={26} />
                    <Bar dataKey="pending" name="Pending" stackId="ref" fill={CHART_COLORS[1]} maxBarSize={26} />
                    <Bar dataKey="expired" name="Expired" stackId="ref" fill={CHART_COLORS[3]} maxBarSize={26} />
                    <Bar dataKey="rejected" name="Rejected" stackId="ref" fill={CHART_COLORS[2]} radius={[3, 3, 0, 0]} maxBarSize={26} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState message="No referral activity in range" />
            )}
          </ChartCard>

          <ChartCard
            title="Branch events"
            subtitle="Registrations, attendance and appointment outcomes by hosted event"
            loading={isLoading}
            noPadding
            contentClassName="px-4 pb-4 pt-1"
          >
            <DataTable
              columns={branchCols}
              rows={data?.branchEvents ?? []}
              loading={isLoading}
              maxHeight="max-h-80"
              dense
              initialSort={{ key: "registrations", dir: "desc" }}
              rowKey={(r) => r.eventCode}
              emptyMessage="No branch events in range"
            />
          </ChartCard>
        </TabsContent>
      </Tabs>
    </div>
  );
}
