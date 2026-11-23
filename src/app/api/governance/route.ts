import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { GovernanceResponse } from "@/lib/api-types";
import { round2, groupBy, sumBy } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

/** Parse a JSON array string; fall back to comma-split when not valid JSON. */
function parseList(raw: string): string[] {
  try {
    const v = JSON.parse(raw);
    if (Array.isArray(v)) return v.map((x) => String(x));
  } catch {
    // fall through to comma split
  }
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function GET() {
  const [crosswalkRows, unresolvedRows, coverageMartRows, srcCoverageRows, acceptanceRows, useCaseRows, martCatalogRows] =
    await Promise.all([
      db.auditCampaignCrosswalk.findMany({
        select: { sourceSystem: true, mappingStatus: true, sourceRecordCount: true },
      }),
      db.auditUnresolvedCampaignId.findMany({
        select: {
          mappingSourceSystem: true,
          campaignMatchToken: true,
          campaignResolutionStatus: true,
          affectedRows: true,
          modelTable: true,
        },
      }),
      db.attributionCoverageMart.findMany({
        select: { campaignResolutionStatus: true, sourceRowCount: true, spendAmount: true },
      }),
      db.goldSourceCoverage.findMany({
        select: {
          dqTable: true,
          dqRows: true,
          goldTables: true,
          useCases: true,
          silverContractSha: true,
        },
      }),
      db.refSourceAcceptanceCheck.findMany({
        select: {
          checkId: true,
          acceptanceCriterion: true,
          observedResult: true,
          expectedResult: true,
          status: true,
        },
      }),
      db.goldUseCaseTable.findMany({
        select: { useCase: true, goldTable: true, tableKind: true },
      }),
      db.goldMartCatalog.findMany({ select: { martTable: true } }),
    ]);

  // ---------- crosswalk ----------
  const total = crosswalkRows.length;
  let approved = 0;
  let proposed = 0;
  for (const r of crosswalkRows) {
    if (r.mappingStatus === "approved") approved++;
    else if (r.mappingStatus.includes("proposed")) proposed++;
  }
  const pending = total - approved - proposed;
  const bySourceGroup = groupBy(crosswalkRows, (r) => r.sourceSystem);
  const bySource = Array.from(bySourceGroup.entries()).map(([sourceSystem, rows]) => ({
    sourceSystem,
    rows: sumBy(rows, (r) => r.sourceRecordCount),
    approved: rows.filter((r) => r.mappingStatus === "approved").length,
  }));
  const crosswalk = { total, approved, proposed, pending, bySource };

  // ---------- unresolved ----------
  const unresolved = unresolvedRows
    .map((r) => ({
      token: r.campaignMatchToken,
      system: r.mappingSourceSystem,
      status: r.campaignResolutionStatus,
      affectedRows: r.affectedRows,
      modelTable: r.modelTable,
    }))
    .sort((a, b) => b.affectedRows - a.affectedRows);

  // ---------- resolutionStatus ----------
  const rsGroup = groupBy(coverageMartRows, (r) => r.campaignResolutionStatus);
  const resolutionStatus = Array.from(rsGroup.entries()).map(([status, rows]) => ({
    status,
    rows: sumBy(rows, (r) => r.sourceRowCount),
    spend: round2(sumBy(rows, (r) => r.spendAmount)),
  }));

  // ---------- coverage ----------
  const coverage = srcCoverageRows.map((r) => ({
    dqTable: r.dqTable,
    dqRows: r.dqRows,
    goldTables: parseList(r.goldTables),
    useCases: parseList(r.useCases),
    sha: r.silverContractSha,
  }));

  // ---------- acceptance ----------
  const acceptance = acceptanceRows.map((r) => ({
    checkId: r.checkId,
    criterion: r.acceptanceCriterion,
    observed: r.observedResult,
    expected: r.expectedResult,
    status: r.status,
  }));

  // ---------- useCaseMap ----------
  const ucGroup = groupBy(useCaseRows, (r) => r.useCase);
  const useCaseMap = Array.from(ucGroup.entries()).map(([useCase, rows]) => ({
    useCase,
    tables: rows.map((r) => ({ table: r.goldTable, kind: r.tableKind })),
  }));

  // ---------- kpiDictionary (reference metadata) ----------
  const kpiDictionary = [
    {
      kpi: "CAC / CPA",
      definition:
        "Customer Acquisition Cost (Cost per Acquisition): total attributed campaign spend divided by funded new-to-bank accounts in the period.",
      useCases: "UC01, UC06, UC09",
    },
    {
      kpi: "ROI",
      definition:
        "Return on Investment: (net contribution - marketing spend) / marketing spend, measured over the campaign attribution window.",
      useCases: "UC01, UC07",
    },
    {
      kpi: "CTR",
      definition:
        "Click-Through Rate: link clicks divided by impressions on paid ad delivery, per platform, format or campaign.",
      useCases: "UC02, UC03",
    },
    {
      kpi: "CPC",
      definition: "Cost per Click: paid media spend divided by link clicks delivered.",
      useCases: "UC02",
    },
    {
      kpi: "CPM",
      definition:
        "Cost per Mille: paid media spend divided by impressions delivered, expressed per thousand impressions.",
      useCases: "UC02",
    },
    {
      kpi: "Conversion Rate",
      definition:
        "Stage-to-stage funnel ratio, primarily form submissions divided by paid clicks; also lead-to-application and application-to-funded rates.",
      useCases: "UC01, UC02, UC04",
    },
    {
      kpi: "Funded Account",
      definition:
        "A banking account that reached funded state (initial deposit booked) after application approval; the primary acquisition success event.",
      useCases: "UC01, UC06, UC09",
    },
    {
      kpi: "Net Contribution",
      definition:
        "Interest income plus fee income minus funding and servicing costs, aggregated per customer-account-month from the relationship ledger.",
      useCases: "UC01, UC07, UC09",
    },
    {
      kpi: "ROAS",
      definition:
        "Return on Ad Spend: e-commerce net sales revenue divided by the ad spend attributed to the orders.",
      useCases: "UC11",
    },
    {
      kpi: "Brand Lift",
      definition:
        "Change in aided brand awareness (or consideration / message recall) between pre- and post-exposure survey waves, in percentage points.",
      useCases: "UC10",
    },
    {
      kpi: "Attainment",
      definition:
        "Actual funded accounts (or contribution) divided by the plan target for the same month, product and market; 1.0 means on plan.",
      useCases: "UC09",
    },
    {
      kpi: "Reconciliation Rate",
      definition:
        "Share of campaign-month finance links whose vendor invoice net equals GL posted net within tolerance (status 'Matched').",
      useCases: "UC08",
    },
    {
      kpi: "Match Rate",
      definition:
        "Share of source campaign ids resolved to the enterprise campaign key via the approved crosswalk bridge (source rows matched / total source rows).",
      useCases: "UC01, UC08",
    },
    {
      kpi: "Frequency",
      definition:
        "Average ad exposures per unique user in the reach window: impressions divided by unique reach.",
      useCases: "UC02",
    },
  ];

  // ---------- lineage ----------
  const lineage = [
    {
      layer: "Bronze",
      items: [
        "Google Ads exports",
        "Meta insights",
        "Email platform",
        "Web analytics",
        "CRM",
        "Core banking",
        "GL ledger",
        "Vendor invoices",
      ],
    },
    {
      layer: "Silver",
      items: [
        "DQX data quality checks",
        "Identity resolution",
        "Campaign crosswalk mapping",
        "Standardization & conformance contracts",
      ],
    },
    {
      layer: "Gold",
      items: [
        ...martCatalogRows.map((r) => r.martTable),
        "Conformed dimensions (dim_campaign, dim_product, dim_market, dim_customer, dim_date)",
      ],
    },
  ];

  const res: GovernanceResponse = {
    crosswalk,
    unresolved,
    resolutionStatus,
    coverage,
    acceptance,
    useCaseMap,
    kpiDictionary,
    lineage,
  };
  return NextResponse.json(res);
}
