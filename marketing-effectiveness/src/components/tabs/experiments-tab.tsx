"use client";

// Experiment lab: descriptive treatment lift vs control.
// No p-values or statistical significance is implied.
import type { ExperimentsResponse } from "@/lib/types";
import {
  BarList, Badge, ErrorBox, Kpi, Loading, SectionHead, fmtInt, fmtPct, useApiData,
} from "@/components/ui";

export function ExperimentsTab(): React.ReactNode {
  const { data, error, loading } = useApiData<ExperimentsResponse>("/api/experiments");

  if (loading) return <Loading label="Loading experiment results" />;
  if (error) return <ErrorBox message={error} />;
  if (!data) return <ErrorBox message="No data returned." />;

  const { experiments, catalog, summary } = data;

  return (
    <div>
      <div className="kpi-row">
        <Kpi label="Experiments" value={fmtInt(summary.total)} sub="Randomized assignments observed" />
        <Kpi label="Assignment denominator" value={fmtInt(summary.totalEligible)} sub="Eligible units across all variants" />
        <Kpi label="Primary events" value={fmtInt(summary.totalConverted)} sub="Counted once per assignment after assignment time" />
      </div>

      <SectionHead
        title="Treatment lift vs control"
        sub="Absolute percentage-point lift; positive values exceed the control conversion rate in this synthetic sample."
      />
      <div className="grid">
        {experiments.map((exp) => (
          <div className="card col-6" key={exp.experimentId}>
            <div className="card-head">
              <h3 className="card-title">{exp.name}</h3>
              <p className="card-sub">
                {exp.experimentId} · {exp.windowLabel || "window unavailable"}
                {exp.campaignName ? ` · ${exp.campaignName}` : ""}
              </p>
            </div>
            <p style={{ margin: "0 0 10px", fontSize: 12.5, color: "var(--text-muted)" }}>
              <strong style={{ color: "var(--text)" }}>Primary metric:</strong> {exp.primaryMetric || "—"}
              {exp.hypothesis ? <> · <strong style={{ color: "var(--text)" }}>Hypothesis:</strong> {exp.hypothesis}</> : null}
            </p>
            <BarList
              items={exp.variants.map((v) => ({
                label: v.variant,
                value: v.isControl ? 0 : v.liftPctPoints,
                display: v.isControl ? "control" : `${v.liftPctPoints >= 0 ? "+" : ""}${v.liftPctPoints.toFixed(1)} pp`,
                tone: v.isControl ? ("alt" as const) : undefined,
              }))}
            />
            <p className="card-note">
              Control rate {fmtPct(exp.controlRate, 2)} · lift is descriptive; no p-value or statistical
              significance is implied.
            </p>
          </div>
        ))}
        {experiments.length === 0 ? (
          <div className="card col-12">
            <div className="empty-note">No experiment assignments found in the observation window.</div>
          </div>
        ) : null}
      </div>

      <SectionHead title="Selected experiment comparisons" sub="Sample size and conversion rates by variant." />
      <div className="grid">
        <div className="card col-12">
          <div className="card-head">
            <h3 className="card-title">Variant detail by experiment</h3>
            <p className="card-sub">Allocation, eligible units, conversions and observed rate</p>
          </div>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Experiment</th>
                  <th>Variant</th>
                  <th className="num">Allocation</th>
                  <th className="num">Eligible</th>
                  <th className="num">Converted</th>
                  <th className="num">Rate</th>
                  <th className="num">Lift vs control</th>
                </tr>
              </thead>
              <tbody>
                {experiments.flatMap((exp) =>
                  exp.variants.map((v, i) => (
                    <tr key={`${exp.experimentId}|${v.variantId}`}>
                      <td>{i === 0 ? <strong>{exp.name}</strong> : ""}</td>
                      <td>
                        {v.isControl ? <Badge tone="neutral">{v.variantId === "A" && !/control/i.test(v.variant) ? "Baseline" : "Control"}</Badge> : null} {v.variant}
                      </td>
                      <td className="num">{v.allocationPct}%</td>
                      <td className="num">{fmtInt(v.eligible)}</td>
                      <td className="num">{fmtInt(v.converted)}</td>
                      <td className="num">{fmtPct(v.rate, 2)}</td>
                      <td className="num">{v.isControl ? "—" : `${v.liftPctPoints >= 0 ? "+" : ""}${v.liftPctPoints.toFixed(1)} pp`}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <p className="card-note">
            The primary event is counted once per assignment after assignment time. Sample sizes are
            synthetic for demonstration.
          </p>
        </div>
      </div>

      <SectionHead
        title="Experiment catalog (website experiments)"
        sub="Registered experiments and variants from the dimension; no observed assignment data in the mart yet — shown as separate evidence."
      />
      <div className="grid">
        <div className="card col-12">
          <div className="card-head">
            <h3 className="card-title">Registered experiments by variant</h3>
            <p className="card-sub">Hypothesis, primary metric, owner and proposed campaign mapping</p>
          </div>
          {catalog.length ? (
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Experiment</th>
                    <th>Variant</th>
                    <th className="num">Allocation</th>
                    <th>Primary metric</th>
                    <th>Status</th>
                    <th>Owner team</th>
                    <th>Window</th>
                    <th>Proposed campaign</th>
                  </tr>
                </thead>
                <tbody>
                  {catalog.map((row, i, arr) => (
                    <tr key={`${row.experimentId}|${row.variantId}`}>
                      <td>{i === 0 || arr[i - 1].experimentId !== row.experimentId ? <strong>{row.name || row.experimentId}</strong> : ""}</td>
                      <td>{row.variant || row.variantId}</td>
                      <td className="num">{row.allocationPct}%</td>
                      <td>{row.primaryMetric || "—"}</td>
                      <td>{row.status || "—"}</td>
                      <td>{row.ownerTeam || "—"}</td>
                      <td>{row.windowLabel || "—"}</td>
                      <td>{row.proposedCampaignKey || <Badge tone="warn">unresolved</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-note">No registered experiments found.</div>
          )}
          <p className="card-note">
            Catalog rows carry a proposed (not approved) campaign mapping; no outcomes are attributed
            to these experiments.
          </p>
        </div>
      </div>

      <div className="principle" role="note">
        <span className="p-icon">⚗</span>
        <div>
          <strong>Before making a decision:</strong> check randomization integrity, sample-ratio mismatch,
          eligibility consistency, exposure timing, experiment duration and a pre-specified primary
          metric. Banking outcomes involving credit eligibility must not be optimized using protected
          or sensitive attributes.
        </div>
      </div>
    </div>
  );
}
