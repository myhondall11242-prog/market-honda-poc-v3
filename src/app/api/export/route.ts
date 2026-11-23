import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { GOLD_TABLES } from "@/lib/server/gold-tables";

export const dynamic = "force-dynamic";

type Delegate = { findMany: (...args: any[]) => Promise<Record<string, unknown>[]>; count: () => Promise<number> };

function csvEscape(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s: string;
  if (v instanceof Date) {
    const midnight =
      v.getUTCHours() === 0 && v.getUTCMinutes() === 0 && v.getUTCSeconds() === 0 && v.getUTCMilliseconds() === 0;
    s = midnight ? v.toISOString().slice(0, 10) : v.toISOString();
  } else if (typeof v === "boolean") {
    s = v ? "true" : "false";
  } else if (typeof v === "number") {
    s = String(v);
  } else {
    s = String(v);
  }
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function toCsv(headers: string[], rows: Record<string, unknown>[]): string {
  const lines = [headers.join(",")];
  for (const r of rows) lines.push(headers.map((h) => csvEscape(r[h])).join(","));
  return lines.join("\n") + "\n";
}

function delegateFor(model: string): Delegate | null {
  return (db as any)[model.charAt(0).toLowerCase() + model.slice(1)] ?? null;
}

/**
 * GET /api/export                  -> list of exportable gold tables (the materialized ones)
 * GET /api/export?table=dim_campaign -> CSV attachment with that table's sample rows
 */
export async function GET(req: Request) {
  const table = new URL(req.url).searchParams.get("table");

  if (!table) {
    const tables: { table: string; columns: number; rows: number }[] = [];
    for (const [t, def] of Object.entries(GOLD_TABLES).sort(([a], [b]) => a.localeCompare(b))) {
      const delegate = delegateFor(def.model);
      const rows = delegate ? await delegate.count() : 0;
      tables.push({ table: t, columns: def.columns.length, rows });
    }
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
  const csv = toCsv(def.columns, rows);

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="gold_${table}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
