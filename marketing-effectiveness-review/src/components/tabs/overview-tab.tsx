"use client";

// Executive overview: campaign portfolio, funded relationships,
// monthly activity trend and the campaign effectiveness table.
import {
  CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { CampaignPortfolioRow, OverviewResponse } from "@/lib/types";
import {
  BarList, DataTable, ErrorBox, Kpi, Loading, SectionHead, fmtInt, fmtPct, fmtUsd, fmtUsd2, useApiData,
} from "@/components/ui";

const topN = <T,>(rows: T[], n: number): T[] => rows.slice(0, n);

export function OverviewTab(): React.ReactNode {
  const { data, error, loading } = useApiData<OverviewResponse>("/api/overview");

  if (loading) return <Loading label="Loading executive overview" />;
  if (error) return <ErrorBox message={error} />;
  if (!data) return <ErrorBox message="No data returned." />;

  const { kpis, portfolio, monthlyTrend } = data;
  const spendBars = topN(portfolio.filter((r: CampaignPortfolioRow) => r.spendUsd > 0), 10).map(
    (r: CampaignPortfolioRow) => ({
      label: r.campaignName,
      value: r.spendUsd,
      display: fmtUsd(r.spendUsd),
    })
  );
  const fundedBars = topN(
    [...portfolio]
      .sort((a: CampaignPortfolioRow, b: CampaignPortfolioRow) => b.fundedAccounts - a.fundedAccounts)
      .filter((r: CampaignPortfolioRow) => r.fundedAccounts > 0),
    10
  ).map((r: CampaignPortfolioRow) => ({
    label: r.campaignName,
    value: r.fundedAccounts,
    tone: "alt" as const,
  }));

  const columns = [
    {
      key: "campaign",
      label: "Campaign",
      render: (r: CampaignPortfolioRow) => (
        <span>
          {r.campaignName}
          {!r.hasPaidData ? <em style={{ color: "var(--text-faint)", fontSize: 11 }}> · funnel only</em> : null}
          {!r.hasFunnelData ? <em style={{ color: "var(--text-faint)", fontSize: 11 }}> · paid only</em> : null}
        </span>
      ),
    },
    { key: "spend", label: "Spend (USD)", num: true, render: (r: CampaignPortfolioRow) => fmtUsd(r.spendUsd) },
    { key: "impressions", label: "Impressions", num: true, render: (r: CampaignPortfolioRow) => fmtInt(r.impressions) },
    { key: "clicks", label: "Link clicks", num: true, render: (r: CampaignPortfolioRow) => fmtInt(r.linkClicks) },
    { key: "ctr", label: "CTR", num: true, render: (r: CampaignPortfolioRow) => (r.impressions ? fmtPct(r.ctr, 2) : "—") },
    { key: "submissions", label: "Submissions", num: true, render: (r: CampaignPortfolioRow) => fmtInt(r.submissions) },
    { key: "qualified", label: "Qualified leads", num: true, render: (r: CampaignPortfolioRow) => fmtInt(r.qualifiedLeads) },
    { key: "applications", label: "Applications", num: true, render: (r: CampaignPortfolioRow) => fmtInt(r.applications) },
    { key: "funded", label: "Funded accounts", num: true, render: (r: CampaignPortfolioRow) => fmtInt(r.fundedAccounts) },
    {
      key: "cpf",
      label: "Cost / funded",
      num: true,
      render: (r: CampaignPortfolioRow) => (r.fundedAccounts ? fmtUsd2(r.costPerFundedUsd) : "—"),
    },
  ];

  return (
    <div>
      <div className="kpi-row">
        <Kpi label="Campaign spend" value={fmtUsd(kpis.totalSpendUsd)} sub="USD rows only, all mapped campaigns" />
        <Kpi label="Qualified leads" value={fmtInt(kpis.totalQualifiedLeads)} sub="Observed funnel records" />
        <Kpi label="Applications" value={fmtInt(kpis.totalApplications)} sub="Observed funnel records" />
        <Kpi label="Funded accounts" value={fmtInt(kpis.totalFundedAccounts)} sub="Bank-verified, campaign-linked" />
        <Kpi
          label="Cost per funded"
          value={kpis.totalFundedAccounts ? fmtUsd2(kpis.costPerFundedUsd) : "—"}
          sub="Observed, not incremental"
        />
        <Kpi label="Campaigns" value={fmtInt(kpis.campaignCount)} sub="With paid or funnel evidence" />
      </div>

      <SectionHead title="Campaign portfolio performance" sub="Spend and outcome signals for canonically mapped campaigns. Campaign grain." />
      <div className="grid">
        <div className="card col-6">
          <div className="card-head">
            <h3 className="card-title">Platform-reported spend by campaign</h3>
            <p className="card-sub">Top campaigns by USD spend</p>
          </div>
          {spendBars.length ? (
            <BarList items={spendBars} format={fmtUsd} />
          ) : (
            <div className="empty-note">No USD spend rows.</div>
          )}
          <p className="card-note">USD rows only; excludes currencies that cannot be safely converted here.</p>
        </div>
        <div className="card col-6">
          <div className="card-head">
            <h3 className="card-title">Funded relationships by campaign</h3>
            <p className="card-sub">Funded accounts tied to approved campaign mappings · Gold · effectiveness</p>
          </div>
          {fundedBars.length ? (
            <BarList items={fundedBars} format={fmtInt} />
          ) : (
            <div className="empty-note">No funded relationships in the observation window.</div>
          )}
          <p className="card-note">Observed account contribution is not interpreted as causal marketing ROI.</p>
        </div>
      </div>

      <SectionHead title="Monthly activity trend" sub="Campaign activity is observed Apr–Jun 2026 in this workspace; downstream banking outcomes mature through Oct–Nov. Monthly view." />
      <div className="grid">
        <div className="card col-12">
          <div className="card-head">
            <h3 className="card-title">Qualified leads, applications and funded accounts by month</h3>
            <p className="card-sub">Separately mapped funnel counts; stages are not proof of individual progression</p>
          </div>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyTrend} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} stroke="var(--text-faint)" />
                <YAxis tick={{ fontSize: 12 }} stroke="var(--text-faint)" width={48} />
                <Tooltip formatter={(v: number | string) => fmtInt(Number(v))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="qualifiedLeads" name="Qualified leads" stroke="var(--accent)" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="applications" name="Applications" stroke="#7a4bce" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="fundedAccounts" name="Funded accounts" stroke="var(--good)" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="chart-note">Counts are separately mapped records, not proof the exact same individuals progressed through every stage. Paid-media and funnel rows cover Apr–Jun 2026; bank-verified outcome months extend through Oct–Nov.</p>
        </div>
      </div>

      <SectionHead title="Campaign effectiveness table" sub="All values synthetic for demonstration · Source availability and mapping status vary by platform." />
      <div className="grid">
        <div className="card col-12">
          <div className="card-head">
            <h3 className="card-title">Spend and observed outcomes per campaign</h3>
            <p className="card-sub">Spend is platform-reported (USD); outcomes are bank-side funnel mappings</p>
          </div>
          <DataTable columns={columns} rows={portfolio} rowKey={(r) => r.campaignKey} />
          <p className="card-note">
            Cost per funded is observed spend over observed funded accounts; it is not incremental lift or
            causal ROI. Campaigns without funded accounts show “—”.
          </p>
        </div>
      </div>
    </div>
  );
}
