// ============================================================
// Export every seeded gold table to CSV for the sample-data package.
// Run: bun prisma/export-gold-csv.ts
// Output: public/gold-data-package/data/<gold_table>.csv + manifest.json
// ============================================================
import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

// ---------- parse schema.prisma for model <-> gold table mapping ----------
interface ModelDef {
  model: string;       // Prisma model name
  table: string;       // gold table name from @@map
  fields: string[];    // declared scalar field order (excludes relations)
}

function parseSchema(): ModelDef[] {
  const src = fs.readFileSync(path.join(__dirname, "schema.prisma"), "utf-8");
  const out: ModelDef[] = [];
  const modelRe = /^model\s+(\w+)\s*\{/gm;
  let m: RegExpExecArray | null;
  while ((m = modelRe.exec(src))) {
    const modelName = m[1];
    const start = m.index + m[0].length;
    const end = src.indexOf("\n}", start);
    const body = src.slice(start, end);
    const mapMatch = body.match(/@@map\("([^"]+)"\)/);
    if (!mapMatch) continue;
    const fields: string[] = [];
    for (const line of body.split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith("@@") || t.startsWith("//")) continue;
      const fm = t.match(/^(\w+)\s+/);
      if (fm && !fm[1].startsWith("/*")) fields.push(fm[1]);
    }
    out.push({ model: modelName, table: mapMatch[1], fields });
  }
  return out;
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
  for (const r of rows) {
    lines.push(headers.map((h) => csvEscape(r[h])).join(","));
  }
  return lines.join("\n") + "\n";
}

// ---------- main ----------
async function main() {
  const defs = parseSchema();
  const outDir = path.join(process.cwd(), "public", "gold-data-package", "data");
  fs.mkdirSync(outDir, { recursive: true });

  const manifest: { table: string; model: string; rows: number; columns: number; file: string }[] = [];
  let totalRows = 0;

  for (const def of defs) {
    const delegate = (db as any)[def.model.charAt(0).toLowerCase() + def.model.slice(1)];
    if (!delegate) {
      console.warn(`!! no delegate for ${def.model}, skipping`);
      continue;
    }
    const rows = (await delegate.findMany()) as Record<string, unknown>[];
    // drop the surrogate autoincrement id; keep the declared gold columns in order
    const headers = def.fields.filter((f) => f !== "id");
    const csv = toCsv(headers, rows);
    const file = `data/${def.table}.csv`;
    fs.writeFileSync(path.join(outDir, `${def.table}.csv`), csv);
    manifest.push({ table: def.table, model: def.model, rows: rows.length, columns: headers.length, file });
    totalRows += rows.length;
    console.log(`${def.table.padEnd(42)} ${String(rows.length).padStart(7)} rows  ${headers.length} cols`);
  }

  manifest.sort((a, b) => a.table.localeCompare(b.table));
  fs.writeFileSync(
    path.join(process.cwd(), "public", "gold-data-package", "manifest.json"),
    JSON.stringify(
      {
        package: "myhonda-gold-sample-data",
        generatedAt: new Date().toISOString(),
        tables: manifest.length,
        totalRows,
        description:
          "Sample row-level data for every materialized gold table powering the myhonda Marketing IQ analytics app. Generated from the app's working database; schema follows the uploaded gold schema CSV (99 tables / 1,403 columns).",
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
