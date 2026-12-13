import { NextResponse } from "next/server";
import { executeSql, getDatabricksConfig, quoteIdent } from "@/lib/databricks";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = getDatabricksConfig();
  const authMode = cfg.token
    ? "access-token"
    : cfg.clientId && cfg.clientSecret
      ? "databricks-oauth-m2m"
      : "databricks-oauth";

  try {
    const rows = await executeSql<{ current_catalog: string; current_schema: string; table_count: number | bigint | string }>(
      `SELECT current_catalog() AS current_catalog, current_schema() AS current_schema,
              (SELECT COUNT(*) FROM ${quoteIdent(cfg.catalog)}.information_schema.tables WHERE table_schema = :schemaName) AS table_count`,
      { schemaName: cfg.schema }
    );
    const info = rows[0];
    return NextResponse.json({
      status: "ok",
      backend: "databricks-sql",
      host: cfg.host,
      httpPath: cfg.httpPath,
      authMode,
      catalog: cfg.catalog,
      schema: cfg.schema,
      currentCatalog: info?.current_catalog ?? cfg.catalog,
      currentSchema: info?.current_schema ?? cfg.schema,
      tableCount: Number(info?.table_count ?? 0),
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        backend: "databricks-sql",
        host: cfg.host || null,
        httpPath: cfg.httpPath || null,
        authMode,
        catalog: cfg.catalog,
        schema: cfg.schema,
        error: err instanceof Error ? err.message : String(err),
      },
      { status: 503 }
    );
  }
}
