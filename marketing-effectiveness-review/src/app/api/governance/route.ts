// GET /api/governance — mapping coverage, finance reconciliation and exceptions.
import { NextResponse } from "next/server";
import { getGovernanceData } from "@/lib/queries";
import { withErrorHandler } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

export const GET = withErrorHandler("governance", async (): Promise<Response> =>
  NextResponse.json(await getGovernanceData())
);
