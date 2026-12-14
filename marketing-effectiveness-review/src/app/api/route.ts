// GET /api — health check: verifies the Databricks SQL warehouse connection.
import { NextResponse } from "next/server";
import { executeSql, getDatabricksConfig } from "@/lib/databricks";
import { withErrorHandler } from "@/lib/server/helpers";
import type { HealthResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

export const GET = withErrorHandler("health", async (): Promise<Response> => {
  const cfg = getDatabricksConfig();
  await executeSql("SELECT 1");
  const res: HealthResponse = { status: "ok", catalog: cfg.catalog, schema: cfg.schema };
  return NextResponse.json(res);
});
