// GET /api/experiments — descriptive treatment lift vs control; no p-values.
import { NextResponse } from "next/server";
import { getExperimentsData } from "@/lib/queries";
import { withErrorHandler } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

export const GET = withErrorHandler("experiments", async (): Promise<Response> =>
  NextResponse.json(await getExperimentsData())
);
