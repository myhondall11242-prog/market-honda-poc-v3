// GET /api/outcomes — bank-verified stages, new funded customers and observed economics.
import { NextResponse } from "next/server";
import { getOutcomesData } from "@/lib/queries";
import { withErrorHandler } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

export const GET = withErrorHandler("outcomes", async (): Promise<Response> =>
  NextResponse.json(await getOutcomesData())
);
