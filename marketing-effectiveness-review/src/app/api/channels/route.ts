// GET /api/channels — paid digital, vendor detail, email, offline and owned social.
import { NextResponse } from "next/server";
import { getChannelsData } from "@/lib/queries";
import { withErrorHandler } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

export const GET = withErrorHandler("channels", async (): Promise<Response> =>
  NextResponse.json(await getChannelsData())
);
