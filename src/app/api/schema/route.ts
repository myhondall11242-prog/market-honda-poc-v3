// ============================================================
// GET /api/schema — Gold-layer schema explorer: tables, column
// catalogs, mart registry and coverage stats.
// (SchemaResponse contract; see src/lib/api-types.ts)
// Query params are intentionally ignored: the schema is static.
// ============================================================
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { SchemaResponse, SchemaTableDto } from "@/lib/api-types";
import { parseFilters } from "@/lib/server/filters";
import { groupBy, bump } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const f = await parseFilters(req); // filters intentionally ignored for the schema explorer

  const [columns, catalog, marts] = await Promise.all([
    db.schemaColumn.findMany({ orderBy: { id: "asc" } }),
    db.goldEntityCatalog.findMany(),
    db.goldMartCatalog.findMany(),
  ]);

  const catalogByTable = new Map(catalog.map((c) => [c.goldTable, c]));
  const columnsByTable = groupBy(columns, (c) => c.tableName);

  // Union of tables documented in schema_column and the gold entity catalog, so
  // catalog-only registrations (no column documentation) still appear.
  const tableNames = new Set<string>([
    ...columnsByTable.keys(),
    ...catalog.map((c) => c.goldTable),
  ]);

  const tables: SchemaTableDto[] = Array.from(tableNames)
    .sort((a, b) => a.localeCompare(b))
    .map((name) => {
      const cat = catalogByTable.get(name);
      const cols = columnsByTable.get(name) ?? [];
      return {
        tableName: name,
        tableKind: cat?.tableKind ?? cols[0]?.tableKind ?? "Metadata",
        domain: cat?.domain ?? cols[0]?.domain ?? "Unknown",
        rowCount: cat?.rowCount ?? 0,
        grain: cat?.grainColumns ?? "-",
        note: cat?.note ?? "",
        columns: cols.map((c) => ({ name: c.columnName, type: c.dataType })),
      };
    });

  const kindCounts = new Map<string, number>();
  for (const t of tables) bump(kindCounts, t.tableKind, 1);
  const groups = Array.from(kindCounts.entries())
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind));

  const martRows = marts
    .map((m) => ({
      martTable: m.martTable,
      grainColumns: m.grainColumns,
      modelSources: m.modelSources,
      rowCount: m.rowCount,
      metricNotes: m.metricNotes,
    }))
    .sort((a, b) => a.martTable.localeCompare(b.martTable));

  const stats: SchemaResponse["stats"] = {
    tables: tables.length,
    columns: columns.length,
    materialized: catalog.filter((c) => c.rowCount > 0).length,
    totalRows: catalog.reduce((a, c) => a + c.rowCount, 0),
  };

  const res: SchemaResponse = { groups, tables, marts: martRows, stats };
  return NextResponse.json(res);
}
