"use client";

// Business outcomes: bank-verified stages, new funded customers,
// observed relationship economics, and product/market breakdown.
import {
  Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { OutcomesResponse } from "@/lib/types";
import {
  DataTable, ErrorBox, Kpi, Loading, SectionHead, fmtInt, fmtUsd, useApiData,
} from "@/components/ui";

export function OutcomesTab(): React.ReactNode {
  const { data, error, loading } = useApiData<OutcomesResponse>("/api/outcomes");

  if (loading) return <Loading label="Loading business outcomes" />;
  if (error) return <ErrorBox message={error} />;
  if (!data) return <ErrorBox message="No data returned." />;

  const { banking, newFunded, contribution, byProduct, byMarket } = data;

  const totalFunded = banking.reduce((a, r) => a + r.fundedAccounts, 0);
  const totalOpened = banking.reduce((a, r) => a + r.openedAccounts, 0);
  const totalNewFunded = newFunded.reduce((a, r) => a + r.newFundedCustomers, 0);
  const totalLinked = newFunded.reduce((a, r) => a + r.linked, 0);
  const totalContribution = contribution.reduce((a, r) => a + r.netContributionUsd, 0);

  return (
    <div>
      <div className="kpi-row">
        <Kpi label="Opened accounts" value={fmtInt(totalOpened)} sub="Bank-verified, observation window" />
        <Kpi label="Funded accounts" value={fmtInt(totalFunded)} sub="Bank-verified, observation window" />
        <Kpi label="New funded customers" value={fmtInt(totalNewFunded)} sub={`${fmtInt(totalLinked)} linked to campaigns`} />
        <Kpi label="Observed contribution" value={fmtUsd(totalContribution)} sub="Not incremental or causal ROI" />
      </div>

      <SectionHead
        title="Observed activity by stage"
        sub="Counts are separately mapped records, not proof the exact same individuals progressed through every stage."
      />
      <div className="grid">
        <div className="card col-6">
          <div className="card-head">
            <h3 className="card-title">Opened vs funded accounts by month</h3>
            <p className="card-sub">Bank outcome records</p>
          </div>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={banking} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} stroke="var(--text-faint)" />
                <YAxis tick={{ fontSize: 12 }} stroke="var(--text-faint)" width={44} />
                <Tooltip formatter={(v: number | string) => fmtInt(Number(v))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="openedAccounts" name="Opened" fill="var(--accent)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="fundedAccounts" name="Funded" fill="var(--good)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="chart-note">Bank outcomes mature after campaign activity; later months include downstream account maturation.</p>
        </div>
        <div className="card col-6">
          <div className="card-head">
            <h3 className="card-title">New funded customers by acquisition month</h3>
            <p className="card-sub">Campaign-linked vs not linked to an approved mapping</p>
          </div>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={newFunded} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} stroke="var(--text-faint)" />
                <YAxis tick={{ fontSize: 12 }} stroke="var(--text-faint)" width={44} />
                <Tooltip formatter={(v: number | string) => fmtInt(Number(v))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="linked" name="Campaign-linked" stackId="a" fill="var(--accent)" />
                <Bar dataKey="unlinked" name="Not campaign-linked" stackId="a" fill="#b9c4cf" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="chart-note">Unlinked customers acquired by other routes remain visible rather than being attributed to campaigns.</p>
        </div>
      </div>

      <SectionHead
        title="Relationship contribution by month"
        sub="Finance-style relationship economics; deposit/loan balances are not revenue."
      />
      <div className="grid">
        <div className="card col-12">
          <div className="card-head">
            <h3 className="card-title">Observed accounts, net interest income and net contribution</h3>
            <p className="card-sub">Observed across the supplied window; includes customers acquired by other routes</p>
          </div>
          <DataTable
            columns={[
              { key: "m", label: "Month", render: (r: (typeof contribution)[number]) => r.month },
              { key: "a", label: "Observed accounts", num: true, render: (r: (typeof contribution)[number]) => fmtInt(r.observedAccounts) },
              { key: "nii", label: "Net interest income", num: true, render: (r: (typeof contribution)[number]) => fmtUsd(r.netInterestIncomeUsd) },
              { key: "nc", label: "Net contribution", num: true, render: (r: (typeof contribution)[number]) => fmtUsd(r.netContributionUsd) },
            ]}
            rows={contribution}
            rowKey={(r) => r.month}
          />
          <p className="card-note">
            Observed contribution can include customers acquired by other routes and reflects the
            supplied observation window. It is not incremental contribution or causal campaign ROI.
          </p>
        </div>
      </div>

      <SectionHead
        title="Product and market breakdown"
        sub="Lead, application, account and funding counts by product/market, with unlinked activity kept visible in governance."
      />
      <div className="grid">
        <div className="card col-6">
          <div className="card-head">
            <h3 className="card-title">Product breakdown: two evidence streams</h3>
            <p className="card-sub">Campaign-linked new funded customers vs bank-verified account records</p>
          </div>
          <DataTable
            columns={[
              { key: "k", label: "Product", render: (r: (typeof byProduct)[number]) => r.key },
              { key: "t", label: "New funded", num: true, render: (r: (typeof byProduct)[number]) => fmtInt(r.newFundedCustomers) },
              { key: "l", label: "Linked", num: true, render: (r: (typeof byProduct)[number]) => fmtInt(r.linked) },
              { key: "u", label: "Unlinked", num: true, render: (r: (typeof byProduct)[number]) => fmtInt(r.unlinked) },
              { key: "o", label: "Opened accounts", num: true, render: (r: (typeof byProduct)[number]) => fmtInt(r.openedAccounts) },
              { key: "f", label: "Funded accounts", num: true, render: (r: (typeof byProduct)[number]) => fmtInt(r.fundedAccounts) },
            ]}
            rows={byProduct}
            rowKey={(r) => r.key}
          />
          <p className="card-note">
            New-funded-customer counts (campaign mapping view) and bank-verified account counts are
            separate evidence streams and are not blended. Lead and application counts by product
            are not available in this workspace.
          </p>
        </div>
        <div className="card col-6">
          <div className="card-head">
            <h3 className="card-title">Market breakdown: two evidence streams</h3>
            <p className="card-sub">Campaign-linked new funded customers vs bank-verified account records</p>
          </div>
          <DataTable
            columns={[
              { key: "k", label: "Market", render: (r: (typeof byMarket)[number]) => r.key },
              { key: "t", label: "New funded", num: true, render: (r: (typeof byMarket)[number]) => fmtInt(r.newFundedCustomers) },
              { key: "l", label: "Linked", num: true, render: (r: (typeof byMarket)[number]) => fmtInt(r.linked) },
              { key: "u", label: "Unlinked", num: true, render: (r: (typeof byMarket)[number]) => fmtInt(r.unlinked) },
              { key: "o", label: "Opened accounts", num: true, render: (r: (typeof byMarket)[number]) => fmtInt(r.openedAccounts) },
              { key: "f", label: "Funded accounts", num: true, render: (r: (typeof byMarket)[number]) => fmtInt(r.fundedAccounts) },
            ]}
            rows={byMarket}
            rowKey={(r) => r.key}
          />
          <p className="card-note">Market and product labels come from bank outcome records; “(unspecified)” marks missing values, not a real market. Lead and application counts by market are not available in this workspace.</p>
        </div>
      </div>
    </div>
  );
}
