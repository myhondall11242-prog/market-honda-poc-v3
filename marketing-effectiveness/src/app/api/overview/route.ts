// GET /api/overview — campaign portfolio, funded relationships and monthly activity.
import { NextResponse } from "next/server";
import { getOverviewData } from "@/lib/queries";
import { withErrorHandler } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

export const GET = withErrorHandler("overview", async (): Promise<Response> =>
  NextResponse.json(await getOverviewData())
);
