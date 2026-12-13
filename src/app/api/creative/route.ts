import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { dateKey, withErrorHandler } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

export const GET = withErrorHandler("creative", async () => {
  const [rows, campaigns] = await Promise.all([
    db.programmaticCreative.findMany(),
    db.campaign.findMany({ select: { campaignKey: true, campaignTitle: true } }),
  ]);
  const campaignTitle = new Map(campaigns.map((c) => [c.campaignKey, c.campaignTitle]));
  const assets = rows
    .map((r) => ({
      creativeAssetId: r.creativeAssetId,
      assetName: r.assetName,
      sourceSystem: r.mappingSourceSystem,
      adFormat: r.adFormat,
      dimensions: r.assetDimensions,
      legalApprovalStatus: (r.legalApprovalStatus ?? "UNKNOWN").toUpperCase(),
      campaignResolutionStatus: (r.campaignResolutionStatus ?? "UNKNOWN").toUpperCase(),
      resolvedCampaignKey: r.resolvedCampaignKey,
      campaignTitle: campaignTitle.get(r.resolvedCampaignKey ?? "") ?? r.resolvedCampaignKey ?? "Unmapped",
      effectiveStart: dateKey(r.effectiveStart),
      effectiveEnd: dateKey(r.effectiveEnd),
      destinationUrl: r.destinationUrl,
    }))
    .sort(
      (a, b) =>
        (a.legalApprovalStatus === "PENDING" ? 0 : 1) - (b.legalApprovalStatus === "PENDING" ? 0 : 1) ||
        (a.campaignTitle < b.campaignTitle ? -1 : a.campaignTitle > b.campaignTitle ? 1 : 0)
    );
  return NextResponse.json({
    assets,
    kpis: {
      total: assets.length,
      pendingLegal: assets.filter((a) => a.legalApprovalStatus === "PENDING").length,
      approvedLegal: assets.filter((a) => a.legalApprovalStatus === "APPROVED").length,
      unmapped: assets.filter((a) => !a.resolvedCampaignKey).length,
    },
    sourceNote: "Operational creative registry only; no spend or performance is inferred from asset metadata.",
  });
});
