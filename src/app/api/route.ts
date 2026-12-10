import { NextResponse } from "next/server";
import { executeSql, getDatabricksConfig } from "@/lib/databricks";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = getDatabricksConfig();
  try {
    await executeSql("SELECT 1 AS ok");
    return NextResponse.json({
      status: "ok",
      backend: "databricks-sql",
      catalog: cfg.catalog,
      schema: cfg.schema,
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        backend: "databricks-sql",
        catalog: cfg.catalog,
        schema: cfg.schema,
        error: err instanceof Error ? err.message : String(err),
      },
      { status: 503 }
    );
  }
}
