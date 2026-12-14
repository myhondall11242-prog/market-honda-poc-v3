"use client";

// ============================================================
// Marketing effectiveness dashboard shell.
// Midwest Regional Bank (fictional) — synthetic demo data.
// ============================================================
import { useMemo, useState } from "react";
import type { HealthResponse } from "@/lib/types";
import { OverviewTab } from "@/components/tabs/overview-tab";
import { ChannelsTab } from "@/components/tabs/channels-tab";
import { ExperimentsTab } from "@/components/tabs/experiments-tab";
import { OutcomesTab } from "@/components/tabs/outcomes-tab";
import { GovernanceTab } from "@/components/tabs/governance-tab";
import { Badge, useApiData } from "@/components/ui";

interface TabDef {
  id: string;
  label: string;
  icon: string;
  title: string;
  lede: string;
}

const TABS: TabDef[] = [
  {
    id: "overview",
    label: "Executive overview",
    icon: "▦",
    title: "Executive overview",
    lede: "Campaign investment, customer acquisition, funded relationships and observed economics.",
  },
  {
    id: "channels",
    label: "Channel performance",
    icon: "◉",
    title: "Channel performance",
    lede: "Paid digital, email, offline media and owned social — native platform metrics kept as separate evidence.",
  },
  {
    id: "experiments",
    label: "Experiment lab",
    icon: "⚗",
    title: "Experiment results",
    lede: "Treatment lift vs control from randomized assignments. Lift is descriptive; no significance is implied.",
  },
  {
    id: "outcomes",
    label: "Business outcomes",
    icon: "↗",
    title: "Customer acquisition and business outcomes",
    lede: "Bank-verified outcome records linked to approved campaign mappings, plus observed relationship economics.",
  },
  {
    id: "governance",
    label: "Governance & quality",
    icon: "⬡",
    title: "Governance and data quality",
    lede: "Unresolved keys, duplicated events, invoice candidates and attribution limitations are first-class reporting metrics.",
  },
];

export default function Home() {
  const [activeId, setActiveId] = useState("overview");
  const active = useMemo(() => TABS.find((t) => t.id === activeId) ?? TABS[0], [activeId]);
  const health = useApiData<HealthResponse>("/api");

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">MR</span>
          <h1>Midwest Regional Bank</h1>
          <p>Marketing intelligence · Analytics workspace</p>
        </div>
        <nav className="nav" aria-label="Report navigation">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`nav-item ${tab.id === activeId ? "active" : ""}`}
              onClick={() => setActiveId(tab.id)}
              aria-current={tab.id === activeId ? "page" : undefined}
            >
              <span className="nav-icon" aria-hidden>{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          {health.loading ? "Connecting to workspace…" : null}
          {health.error ? `Workspace connection issue: ${health.error}` : null}
          {health.data && health.data.status === "ok"
            ? `Live · ${health.data.catalog}.${health.data.schema}`
            : null}
        </div>
      </aside>

      <main className="main">
        <div className="page-head">
          <p className="crumb">Marketing effectiveness / analytics</p>
          <h2>{active.title}</h2>
          <p className="lede">{active.lede}</p>
          <p style={{ marginTop: 10 }}>
            {health.data && health.data.status === "ok" ? (
              <Badge tone="ok">Live workspace connection · gold layer</Badge>
            ) : health.error ? (
              <Badge tone="bad">Workspace connection unavailable</Badge>
            ) : null}{" "}
            <Badge tone="demo">DEMO ENVIRONMENT · SYNTHETIC DATA</Badge>
          </p>
        </div>

        <div className="principle" role="note">
          <span className="p-icon">ⓘ</span>
          <div>
            <strong>Measurement principle.</strong> Platform-attributed conversions, verified banking
            outcomes, and randomized experiment lift are shown as distinct evidence. Observed account
            contribution is not interpreted as causal marketing ROI.
          </div>
        </div>

        {activeId === "overview" ? <OverviewTab /> : null}
        {activeId === "channels" ? <ChannelsTab /> : null}
        {activeId === "experiments" ? <ExperimentsTab /> : null}
        {activeId === "outcomes" ? <OutcomesTab /> : null}
        {activeId === "governance" ? <GovernanceTab /> : null}

        <div className="footer">
          Data source: <code>media-poc.gold_business</code> marts (shallow clones; campaign activity
          spans Apr–Sep 2026 with some downstream account outcomes maturing later). Midwest Regional
          Bank is fictional. No real customer, account, campaign or financial information is
          represented.
        </div>
      </main>
    </div>
  );
}
