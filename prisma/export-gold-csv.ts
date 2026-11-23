// ============================================================
// Export every seeded gold_business table to CSV for the sample
// data package. Column headers are the EXACT snake_case column
// names from upload/07_gold_to_gold_business.csv.
// Run: bun prisma/export-gold-csv.ts
// Output: public/gold-data-package/data/<table>.csv + manifest.json
// ============================================================
import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

// registry: table -> { model, fields: Record<snakeCol, camelField> }
// (mirrors src/lib/server/gold-tables.ts, regenerated from the CSV)
interface GoldTableDef { model: string; fields: Record<string, string> }
function loadRegistry(): Record<string, GoldTableDef> {
  const src = fs.readFileSync(path.join(process.cwd(), "src", "lib", "server", "gold-tables.ts"), "utf-8");
  const m = src.match(/export const GOLD_TABLES: Record<string, GoldTableDef> = (\{[\s\S]*\n\});/);
  if (!m) throw new Error("could not parse GOLD_TABLES");
  return eval(`(${m[1]})`) as Record<string, GoldTableDef>;
}

// ---------- CSV helpers ----------
function csvEscape(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s: string;
  if (v instanceof Date) {
    const midnight =
      v.getUTCHours() === 0 && v.getUTCMinutes() === 0 && v.getUTCSeconds() === 0 && v.getUTCMilliseconds() === 0;
    s = midnight ? v.toISOString().slice(0, 10) : v.toISOString();
  } else if (typeof v === "boolean") {
    s = v ? "true" : "false";
  } else {
    s = String(v);
  }
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function toCsv(headers: string[], rows: Record<string, unknown>[], fieldOf: (h: string) => string): string {
  const lines = [headers.join(",")];
  for (const r of rows) lines.push(headers.map((h) => csvEscape(r[fieldOf(h)])).join(","));
  return lines.join("\n") + "\n";
}

// ---------- main ----------
async function main() {
  const registry = loadRegistry();
  const outDir = path.join(process.cwd(), "public", "gold-data-package", "data");
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const manifest: { table: string; model: string; rows: number; columns: number; file: string }[] = [];
  let totalRows = 0;

  for (const [table, def] of Object.entries(registry).sort(([a], [b]) => a.localeCompare(b))) {
    const delegate = (db as unknown as Record<string, { findMany: () => Promise<Record<string, unknown>[]> }>)[
      def.model.charAt(0).toLowerCase() + def.model.slice(1)
    ];
    if (!delegate) {
      console.warn(`!! no delegate for ${def.model}, skipping`);
      continue;
    }
    const rows = await delegate.findMany();
    const headers = Object.keys(def.fields);
    const csv = toCsv(headers, rows, (h) => def.fields[h]);
    fs.writeFileSync(path.join(outDir, `${table}.csv`), csv);
    manifest.push({ table, model: def.model, rows: rows.length, columns: headers.length, file: `data/${table}.csv` });
    totalRows += rows.length;
    console.log(`${table.padEnd(44)} ${String(rows.length).padStart(7)} rows  ${headers.length} cols`);
  }

  fs.writeFileSync(
    path.join(process.cwd(), "public", "gold-data-package", "manifest.json"),
    JSON.stringify(
      {
        package: "myhonda-gold-business-sample-data",
        source: "upload/07_gold_to_gold_business.csv (catalog media-poc, schema gold_business)",
        generatedAt: new Date().toISOString(),
        tables: manifest.length,
        totalRows,
        description:
          "Sample row-level data for every gold_business table powering the myhonda Marketing IQ analytics app. Column names, order and types follow the uploaded gold_to_gold_business schema file exactly (39 tables / 468 columns).",
        tablesManifest: manifest,
      },
      null,
      2
    )
  );
  console.log(`\nDone: ${manifest.length} tables, ${totalRows} total rows -> public/gold-data-package/`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
