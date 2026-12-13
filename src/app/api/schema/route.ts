// ============================================================
// GET /api/schema — Live Databricks Unity Catalog schema explorer:
// Queries <catalog>.information_schema.columns and live table
// row counts directly from the connected SQL Warehouse.
// ============================================================
import { NextResponse } from "next/server";
import { executeSql, getDatabricksConfig, quoteIdent } from "@/lib/databricks";
import { getTableRowCounts } from "@/lib/db";
import type { SchemaResponse, SchemaTableDto } from "@/lib/api-types";
import { parseFilters } from "@/lib/server/filters";
import { bump , withErrorHandler } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

/** Dimension tables whose primary job is campaign resolution. */
const RESOLUTION_DIMS = new Set([
  "dim_email_campaign",
  "dim_paid_ad",
  "dim_paid_source_campaign",
  "dim_programmatic_creative",
  "dim_social_campaign",
  "dim_vendor_campaign",
  "dim_web_experiment_variant",
]);

/** Declared grain (business key) per gold_business table. */
const GRAIN: Record<string, string> = {
  dim_branch: "branch_code",
  dim_campaign: "campaign_key",
  dim_customer: "customer_id",
  dim_customer_segment: "segment_id",
  dim_date: "calendar_date",
  dim_demo_customer: "customer_id",
  dim_demo_experiment_variant: "experiment_id, variant_id",
  dim_ecom_product: "sku",
  dim_email_campaign: "mapping_source_system, campaignid",
  dim_market: "market_id",
  dim_paid_ad: "source_campaign_id, ad_id",
  dim_paid_source_campaign: "mapping_source_system, campaign_match_token",
  dim_product: "product_id",
  dim_programmatic_creative: "mapping_source_system, creative_asset_id",
  dim_region: "region_id",
  dim_social_campaign: "mapping_source_system, post_campaign_ref",
  dim_vendor_campaign: "mapping_source_system, source_table, source_campaign_id",
  dim_web_experiment_variant: "test_key, variant_id",
  dim_zip_geography: "zip_code",
  mart_banking_funded_accounts_monthly: "opening_month, product_id, market_id",
  mart_brand_survey_wave: "survey_wave_id",
  mart_campaign_attribution_coverage: "report_month, platform, campaign_resolution_status",
  mart_demo_experiment_variant: "experiment_id, variant_id",
  mart_demo_finance_reconciliation_monthly: "spend_month, currency, reconciliation_status",
  mart_demo_paid_media_daily: "campaign_key, report_date, platform, format",
  mart_demo_paid_reach_window: "ad_id, window_type, reach_scope",
  mart_demo_relationship_value_monthly: "campaign_key, value_month, product_id, market_id",
  mart_demo_submission_funnel: "campaign_key, submission_month, platform, format",
  mart_direct_mail_performance_monthly: "mail_month, mapping_source_campaign_id, addr_market",
  mart_ecom_orders_monthly: "order_month, order_status",
  mart_email_engagement_daily: "cmpgn_id, send_dt",
  mart_new_funded_customers_monthly: "acquisition_month, product_id, market_id, segment_id",
  mart_offline_activity_monthly: "observation_month, source_channel, mapping_source_campaign_id, metric",
  mart_sales_target_attainment_monthly: "target_month, product_id, market_id, plan_version",
  mart_vendor_media_daily: "source_table, report_date, source_campaign_id",
  mart_website_engagement_daily: "session_date, landing_page_path, device_category",
  otel_annotations: "annotation_id",
  otel_logs: "record_id",
  otel_metrics: "record_id",
  otel_spans: "record_id",
  ref_fx_rate: "rate_date, base_ccy, quote_ccy",
  ref_sales_target_override_candidate: "target_month, product_id, market_id, plan_version",
  ref_source_acceptance_check: "check_id",
};

/** Source lineage + metric notes for the consumption marts. */
const MART_META: Record<string, { modelSources: string; metricNotes: string }> = {
  mart_banking_funded_accounts_monthly: {
    modelSources: "fact_banking_account, dim_product, dim_market",
    metricNotes: "Monthly opened vs funded accounts by product and market.",
  },
  mart_brand_survey_wave: {
    modelSources: "fact_brand_lift_survey, dim_campaign, dim_market",
    metricNotes: "Wave-level awareness, consideration and recall by market and campaign.",
  },
  mart_campaign_attribution_coverage: {
    modelSources: "bridge_campaign_source, fact_paid_ad_delivery_daily",
    metricNotes: "Monthly source-row coverage and resolution status by platform.",
  },
  mart_demo_experiment_variant: {
    modelSources: "dim_web_experiment_variant, fact_demo_experiment_event",
    metricNotes: "Experiment/variant eligible and converted units with primary-event rates.",
  },
  mart_demo_finance_reconciliation_monthly: {
    modelSources: "fact_demo_finance_reconciliation, fact_demo_invoice, fact_demo_gl_posting",
    metricNotes: "Monthly invoice-to-GL reconciliation status, link counts and variance.",
  },
  mart_demo_paid_media_daily: {
    modelSources: "dim_paid_ad, dim_paid_source_campaign, fact_paid_ad_delivery_daily",
    metricNotes: "Daily spend, impressions, clicks and reported submissions by campaign/platform/format.",
  },
  mart_demo_paid_reach_window: {
    modelSources: "dim_paid_ad, fact_paid_reach_window",
    metricNotes: "Unique reach and impressions per 7/28-day window by ad.",
  },
  mart_demo_relationship_value_monthly: {
    modelSources: "fact_demo_relationship_monthly, dim_campaign, dim_product",
    metricNotes: "Monthly net interest income and relationship contribution per campaign/product/market.",
  },
  mart_demo_submission_funnel: {
    modelSources: "dim_campaign, fact_paid_submission, fact_crm_lead, fact_banking_account",
    metricNotes: "Monthly submission-to-funded funnel counts with duplicate and CRM-match detail.",
  },
  mart_direct_mail_performance_monthly: {
    modelSources: "fact_direct_mail_order, fact_direct_mail_fulfillment, fact_direct_mail_response",
    metricNotes: "Monthly mail jobs, delivery, response and QR-scan performance by market.",
  },
  mart_ecom_orders_monthly: {
    modelSources: "fact_ecom_order, dim_ecom_product",
    metricNotes: "Monthly order counts and gross/tax/shipping amounts by order status.",
  },
  mart_email_engagement_daily: {
    modelSources: "dim_email_campaign, fact_email_daily",
    metricNotes: "Daily sends, delivery, opens, clicks, bounces and opt-outs per campaign.",
  },
  mart_new_funded_customers_monthly: {
    modelSources: "fact_crm_lead, fact_banking_account, dim_customer_segment",
    metricNotes: "Monthly newly funded customers by product, market and segment.",
  },
  mart_offline_activity_monthly: {
    modelSources: "fact_billboard_delivery, fact_dooh_play, fact_broadcast_as_run, fact_call, fact_branch_event",
    metricNotes: "Monthly offline channel metrics (OOH, broadcast, events, call center).",
  },
  mart_sales_target_attainment_monthly: {
    modelSources: "fact_sales_target_monthly, ref_sales_target_override_candidate, fact_banking_account",
    metricNotes: "Monthly target vs actual funded accounts and contribution by plan version.",
  },
  mart_vendor_media_daily: {
    modelSources: "dim_vendor_campaign, fact_vendor_delivery",
    metricNotes: "Vendor-reported weekly spend, impressions, clicks and conversions.",
  },
  mart_website_engagement_daily: {
    modelSources: "fact_web_session, fact_web_event",
    metricNotes: "Daily sessions, engaged sessions and application submits by page/device.",
  },
};

interface ColumnMeta {
  column_name: string;
  data_type: string;
  ordinal_position: number;
}

function normalizeSqlType(raw: string): string {
  const upper = raw.toUpperCase().trim();
  if (upper.startsWith("DECIMAL")) return "DECIMAL";
  if (upper === "BIGINT") return "LONG";
  if (upper === "SMALLINT" || upper === "TINYINT" || upper === "INTEGER") return "INT";
  if (upper === "FLOAT") return "DOUBLE";
  if (upper.startsWith("ARRAY")) return "ARRAY";
  if (upper.startsWith("STRUCT")) return "STRUCT";
  if (upper.startsWith("TIMESTAMP")) return "TIMESTAMP";
  if (upper === "VARIANT") return "VARIANT";
  return upper;
}

/** Query live Databricks Unity Catalog information_schema.columns for the configured catalog & schema. */
async function fetchLiveSchemaColumns(catalog: string, schema: string): Promise<Map<string, ColumnMeta[]>> {
  const sql = `
    SELECT table_name, column_name, data_type, ordinal_position
    FROM ${quoteIdent(catalog)}.information_schema.columns
    WHERE table_schema = :schemaName
    ORDER BY table_name, ordinal_position
  `;
  const rows = await executeSql<{
    table_name: string;
    column_name: string;
    data_type: string;
    ordinal_position: number | bigint;
  }>(sql, { schemaName: schema });

  const out = new Map<string, ColumnMeta[]>();
  for (const r of rows) {
    const t = String(r.table_name);
    const list = out.get(t) ?? [];
    list.push({
      column_name: String(r.column_name),
      data_type: normalizeSqlType(String(r.data_type ?? "STRING")),
      ordinal_position: Number(r.ordinal_position ?? 0),
    });
    out.set(t, list);
  }
  return out;
}

function tableKind(name: string): string {
  if (name.startsWith("dim_")) return "Dimension";
  if (name.startsWith("fact_")) return "Fact";
  if (name.startsWith("mart_")) return "Mart";
  if (name.startsWith("bridge_")) return "Bridge";
  if (name.startsWith("audit_")) return "Audit";
  if (name.startsWith("otel_")) return "Telemetry";
  if (name.startsWith("ref_")) return "Reference";
  return "Metadata";
}

function domainFor(name: string): string {
  if (RESOLUTION_DIMS.has(name) || name.startsWith("bridge_") || name.startsWith("audit_") || name.includes("resolution")) {
    return "Campaign Resolution";
  }
  if (name.startsWith("dim_")) return "Conformed Dimensions";
  if (name.startsWith("fact_")) return "Atomic Facts";
  if (name.startsWith("mart_")) return "Consumption Marts";
  if (name.startsWith("otel_")) return "Observability (OTel)";
  if (name.startsWith("ref_")) return "Reference Data";
  return "Catalog Metadata";
}

export const GET = withErrorHandler("schema", async (req: Request) => {
  await parseFilters(req); // filters intentionally ignored for the schema explorer

  const cfg = getDatabricksConfig();
  let columnsByTable: Map<string, ColumnMeta[]>;
  try {
    columnsByTable = await fetchLiveSchemaColumns(cfg.catalog, cfg.schema);
  } catch (err) {
    return NextResponse.json(
      {
        error: `Failed to read live Unity Catalog schema "${cfg.catalog}.${cfg.schema}": ${
          err instanceof Error ? err.message : String(err)
        }`,
      },
      { status: 503 }
    );
  }

  const tableNames = Array.from(columnsByTable.keys()).sort();
  const rowCounts = await getTableRowCounts(tableNames);
  const fullSchema = `${cfg.catalog}.${cfg.schema}`;

  const tables: SchemaTableDto[] = tableNames.map((name) => {
    const rowCount = rowCounts.get(name) ?? 0;
    return {
      tableName: name,
      tableKind: tableKind(name),
      domain: domainFor(name),
      rowCount,
      grain: GRAIN[name] ?? "-",
      note: `Live in Unity Catalog (${fullSchema}) — ${rowCount.toLocaleString("en-US")} rows`,
      columns: (columnsByTable.get(name) ?? []).map((c) => ({
        name: c.column_name,
        type: c.data_type,
      })),
    };
  });

  const kindCounts = new Map<string, number>();
  for (const t of tables) bump(kindCounts, t.tableKind, 1);
  const groups = Array.from(kindCounts.entries())
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind));

  const marts = tables
    .filter((t) => t.tableKind === "Mart")
    .map((t) => {
      const meta = MART_META[t.tableName];
      return {
        martTable: t.tableName,
        grainColumns: GRAIN[t.tableName] ?? "-",
        modelSources: meta?.modelSources ?? `${cfg.schema} conformed dimensions + facts`,
        rowCount: t.rowCount,
        metricNotes:
          meta?.metricNotes ?? `Aggregated metrics materialized in ${fullSchema}.`,
      };
    })
    .sort((a, b) => a.martTable.localeCompare(b.martTable));

  const stats: SchemaResponse["stats"] = {
    tables: tables.length,
    columns: tables.reduce((a, t) => a + t.columns.length, 0),
    materialized: tables.filter((t) => t.rowCount > 0).length,
    totalRows: tables.reduce((a, t) => a + t.rowCount, 0),
  };

  const res: SchemaResponse = { groups, tables, marts, stats };
  return NextResponse.json(res);
});
