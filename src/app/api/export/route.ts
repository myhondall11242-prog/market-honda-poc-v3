// ============================================================
// GET /api/export                  -> exportable gold_business tables + row counts
// GET /api/export?table=dim_campaign -> CSV attachment with that
//    table's rows (snake_case headers in registry column order).
// Registry: GOLD_TABLES (table -> { model, fields: snake->camel }).
// ============================================================
import { NextResponse } from "next/server";
import { withErrorHandler } from "@/lib/server/helpers";
import { db, getTableRowCounts } from "@/lib/db";
import { GOLD_TABLES } from "@/lib/server/gold-tables";

export const dynamic = "force-dynamic";

type Delegate = {
  findMany: () => Promise<Record<string, unknown>[]>;
  count: () => Promise<number>;
};

/** Dates print as YYYY-MM-DD at UTC midnight, full ISO otherwise. */
function csvEscape(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s: string;
  if (v instanceof Date) {
    const midnight =
      v.getUTCHours() === 0 &&
      v.getUTCMinutes() === 0 &&
      v.getUTCSeconds() === 0 &&
      v.getUTCMilliseconds() === 0;
    s = midnight ? v.toISOString().slice(0, 10) : v.toISOString();
  } else if (typeof v === "boolean") {
    s = v ? "true" : "false";
  } else if (typeof v === "object") {
    s = JSON.stringify(v);
  } else {
    s = String(v);
  }
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Table delegate for a PascalCase model name (e.g. "Branch" -> db.branch). */
function delegateFor(model: string): Delegate | null {
  return (db as unknown as Record<string, Delegate>)[
    model.charAt(0).toLowerCase() + model.slice(1)
  ] ?? null;
}

export const GET = withErrorHandler("export", async (req: Request) => {
  const table = new URL(req.url).searchParams.get("table");

  if (!table) {
    const rowCounts = await getTableRowCounts();
    const tables = Object.entries(GOLD_TABLES)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([t, def]) => ({
        table: t,
        columns: Object.keys(def.fields).length,
        rows: rowCounts.get(t) ?? 0,
      }));
    return NextResponse.json({
      tables,
      count: tables.length,
      totalRows: tables.reduce((acc, t) => acc + t.rows, 0),
    });
  }

  const def = GOLD_TABLES[table];
  if (!def) {
    return NextResponse.json(
      { error: `Unknown gold table "${table}"`, available: Object.keys(GOLD_TABLES).sort() },
      { status: 404 }
    );
  }
  const delegate = delegateFor(def.model);
  if (!delegate) {
    return NextResponse.json({ error: `No data model for table "${table}"` }, { status: 404 });
  }

  const rows = await delegate.findMany();
  // Registry order: snake_case header -> camelCase field.
  const entries = Object.entries(def.fields);
  const lines = [entries.map(([snake]) => snake).join(",")];
  for (const r of rows) lines.push(entries.map(([, camel]) => csvEscape(r[camel])).join(","));
  const csv = lines.join("\n") + "\n";

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="gold_${table}.csv"`,
      "Cache-Control": "no-store",
    },
  });
});
