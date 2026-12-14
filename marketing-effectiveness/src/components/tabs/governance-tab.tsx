"use client";

// Governance & quality: unresolved keys, duplicated events,
// invoice candidates and attribution limitations are first-class
// reporting metrics. Trust & controls.
import type { GovernanceResponse } from "@/lib/types";
import {
  Badge, DataTable, ErrorBox, Kpi, Loading, SectionHead, fmtInt, fmtUsd, useApiData,
} from "@/components/ui";

const isException = (status: string): boolean =>
  !/match|balanced|reconciled|^ok$|approved|resolved/i.test(status);

export function GovernanceTab(): React.ReactNode {
  const { data, error, loading } = useApiData<GovernanceResponse>("/api/governance");

  if (loading) return <Loading label="Loading governance and quality" />;
  if (error) return <ErrorBox message={error} />;
  if (!data) return <ErrorBox message="No data returned." />;

  const { coverage, finance, resolutionSummary, exceptionCount } = data;
  const financeExceptions = finance.filter((r) => isException(r.status));
  const coverageByPlatform = new Map<string, { rows: number; spend: number }>();
  for (const row of coverage) {
    const entry = coverageByPlatform.get(row.platform) ?? { rows: 0, spend: 0 };
    entry.rows += row.sourceRows;
    entry.spend += row.spendUsd;
    coverageByPlatform.set(row.platform, entry);
  }

  return (
    <div>
      <div className="kpi-row">
        <Kpi
          label="Open quality exceptions"
          value={<span style={{ color: exceptionCount > 0 ? "var(--bad)" : "var(--good)" }}>{fmtInt(exceptionCount)}</span>}
          sub="Review-required finance and mapping rows"
        />
        <Kpi label="Sources tracked" value={fmtInt(coverageByPlatform.size)} sub="In mapping coverage mart" />
        <Kpi label="Finance recon rows" value={fmtInt(finance.length)} sub="Invoice vs GL by month and currency" />
      </div>

      <SectionHead
        title="Highest-priority quality exceptions"
        sub="Review-required/unmatched records stay visible; they are not silently assigned to canonical campaigns."
      />
      <div className="grid">
        <div className="card col-12">
          <div className="card-head">
            <h3 className="card-title">Finance reconciliation exceptions</h3>
            <p className="card-sub">Invoice vs GL net by month and currency</p>
          </div>
          <DataTable
            columns={[
              { key: "m", label: "Month", render: (r: (typeof finance)[number]) => r.month },
              { key: "c", label: "Currency", render: (r: (typeof finance)[number]) => r.currency || "—" },
              {
                key: "s",
                label: "Status",
                render: (r: (typeof finance)[number]) => (
                  <Badge tone={isException(r.status) ? "bad" : "ok"}>{r.status || "unknown"}</Badge>
                ),
              },
              { key: "l", label: "Finance links", num: true, render: (r: (typeof finance)[number]) => fmtInt(r.financeLinks) },
              { key: "i", label: "Invoice net", num: true, render: (r: (typeof finance)[number]) => fmtUsd(r.invoiceNetUsd) },
              { key: "g", label: "GL net", num: true, render: (r: (typeof finance)[number]) => fmtUsd(r.glNetUsd) },
              {
                key: "d",
                label: "Invoice − GL",
                num: true,
                render: (r: (typeof finance)[number]) => (
                  <span style={{ color: r.invoiceMinusGlUsd !== 0 ? "var(--bad)" : "inherit" }}>
                    {fmtUsd(r.invoiceMinusGlUsd)}
                  </span>
                ),
              },
            ]}
            rows={financeExceptions.length ? financeExceptions : finance}
            rowKey={(r) => `${r.month}|${r.currency}|${r.status}`}
          />
          <p className="card-note">
            {financeExceptions.length
              ? "Showing exception-status rows first. Balanced rows are omitted from this view but remain in the mart."
              : "No exception-status finance rows; showing all reconciliation rows."}
          </p>
        </div>
      </div>

      <SectionHead
        title="Mapping coverage by source"
        sub="Coverage counts at source-record grain. Counts across sources are not additive customer counts."
      />
      <div className="grid">
        <div className="card col-12">
          <div className="card-head">
            <h3 className="card-title">Campaign resolution by platform and month</h3>
            <p className="card-sub">Source rows and spend by resolution status</p>
          </div>
          <DataTable
            columns={[
              { key: "m", label: "Month", render: (r: (typeof coverage)[number]) => r.month },
              { key: "p", label: "Platform", render: (r: (typeof coverage)[number]) => r.platform },
              {
                key: "s",
                label: "Resolution status",
                render: (r: (typeof coverage)[number]) => (
                  <Badge tone={isException(r.resolutionStatus) ? "warn" : "ok"}>{r.resolutionStatus || "unknown"}</Badge>
                ),
              },
              { key: "r", label: "Source rows", num: true, render: (r: (typeof coverage)[number]) => fmtInt(r.sourceRows) },
              { key: "sp", label: "Spend amount", num: true, render: (r: (typeof coverage)[number]) => fmtUsd(r.spendUsd) },
            ]}
            rows={coverage}
            rowKey={(r) => `${r.month}|${r.platform}|${r.resolutionStatus}`}
          />
          <p className="card-note">Spend amounts are shown as reported, including non-USD rows; they are not converted here.</p>
        </div>
      </div>

      <SectionHead title="Data quality exception table" sub="Use this to prioritize campaign stewardship and finance reconciliation." />
      <div className="grid">
        <div className="card col-12">
          <div className="card-head">
            <h3 className="card-title">Campaign resolution status by source system</h3>
            <p className="card-sub">Source-record counts; not additive across sources</p>
          </div>
          <DataTable
            columns={[
              { key: "src", label: "Source", render: (r: (typeof resolutionSummary)[number]) => r.source },
              {
                key: "st",
                label: "Status",
                render: (r: (typeof resolutionSummary)[number]) => (
                  <Badge tone={isException(r.status) ? "warn" : "ok"}>{r.status || "unknown"}</Badge>
                ),
              },
              { key: "n", label: "Rows", num: true, render: (r: (typeof resolutionSummary)[number]) => fmtInt(r.rows) },
            ]}
            rows={resolutionSummary}
            rowKey={(r) => `${r.source}|${r.status}`}
          />
          <p className="card-note">Unresolved keys and duplicated events are first-class reporting metrics, not noise to be cleaned silently.</p>
        </div>
      </div>

      <div className="principle" role="note">
        <span className="p-icon">⬡</span>
        <div>
          <strong>Production controls to add:</strong> governed definitions for campaign attribution
          windows, consent/suppression enforcement, small-cell suppression, Finance-approved economics,
          identity-linkage permissions, data retention, fair-lending review, data freshness SLAs and
          automated cross-layer reconciliation.
        </div>
      </div>
    </div>
  );
}
