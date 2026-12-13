// ============================================================
// GET /api/table-preview — governed raw-record inspector.
// No table param: returns the sorted gold_business table catalog.
// ?table=<name>: returns the first 20 records with gold column
// names and types. Table names are validated against GOLD_TABLES
// before SQL is built, and every identifier is backtick-quoted.
// ============================================================
import { NextResponse } from "next/server";
import { executeSql, quoteIdent, qualifyTable } from "@/lib/databricks";
import { GOLD_TABLES, type GoldTableDef } from "@/lib/server/gold-tables";
import { withErrorHandler } from "@/lib/server/helpers";
import type { TablePreviewResponse } from "@/lib/api-types";

export const dynamic = "force-dynamic";

const PREVIEW_LIMIT = 20;

function tableKind(name: string): string {
  if (name.startsWith("dim_")) return "Dimension";
  if (name.startsWith("mart_")) return "Mart";
  return "Reference";
}

function tableCatalog() {
  return Object.keys(GOLD_TABLES)
    .sort()
    .map((name) => ({ name, kind: tableKind(name) }));
}

/** JSON-safe value for preview cells (Date, bigint, nested structs). */
function previewValue(value: unknown): string | number | boolean | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return JSON.stringify(value);
}

function emptyResponse(): TablePreviewResponse {
  return {
    tables: tableCatalog(),
    table: null,
    columns: [],
    rows: [],
    sourceNote: "Catalog of governed gold_business tables. Select a table to preview its first 20 records.",
  };
}

export const GET = withErrorHandler("table-preview", async (req: Request) => {
  const table = new URL(req.url).searchParams.get("table")?.trim();

  if (!table) {
    return NextResponse.json(emptyResponse());
  }

  const def: GoldTableDef | undefined = GOLD_TABLES[table];
  if (!def) {
    return NextResponse.json(
      { error: `Unknown or ungoverned table: ${table}`, endpoint: "table-preview" },
      { status: 400 }
    );
  }

  const columns = Object.keys(def.types);
  const rows = await executeSql<Record<string, unknown>>(
    `SELECT ${columns.map((c) => quoteIdent(c)).join(", ")} FROM ${qualifyTable(table)} LIMIT ${PREVIEW_LIMIT}`
  );

  const previewRows = rows.map((row) => {
    const out: Record<string, string | number | boolean | null> = {};
    for (const col of columns) out[col] = previewValue(row[col]);
    return out;
  });

  const res: TablePreviewResponse = {
    tables: tableCatalog(),
    table,
    columns: columns.map((name) => ({ name, type: def.types[name] })),
    rows: previewRows,
    sourceNote: `First ${PREVIEW_LIMIT} records from the governed gold table ${table}. Preview only — no filtering, aggregation, or joins.`,
  };
  return NextResponse.json(res);
});
