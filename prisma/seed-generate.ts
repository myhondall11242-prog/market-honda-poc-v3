// ============================================================
// Seed generation: dimensions, paid media, digital, offline
// ============================================================
import {
  CAMPAIGN_BLUEPRINTS, CampaignBlueprint, ECOM_SKUS, FORMATS, GLOBAL_END, GLOBAL_START, MARKETS, MARKET_BY_ID,
  PLATFORMS, PLATFORM_BY_NAME, PRODUCTS, PRODUCT_BY_ID, REGIONS, SEGMENTS, SEGMENT_BY_ID, US_HOLIDAYS,
  addDays, addMonths, chance, d, eachDate, jitter, monthKey, monthStarts, pick, ri, rr, rand, startOfMonth, weighted,
} from "./seed-support";

// ---------------- row types (match Prisma models minus auto ids) ----------------
export interface CampaignRow {
  campaignKey: string; campaignTitle: string; campaignName: string; initiativeType: string; productCd: string;
  marketScope: string; planCurrency: string; startDt: Date; endDt: Date; approvalStatus: string; businessOwner: string;
  productCategory: string; estimatedValueUsd: number; plannedBudget: number; channelGroup: string; platform: string | null;
  dataMode: string; packVersion: string;
}
export interface CustomerRow {
  customerId: string; partyId: string; valueSegment: string; relationshipTenureMonths: number; homeMarketCd: string;
  homeBranchCd: string; digitalBankingFlag: boolean; emailOptIn: boolean; smsOptIn: boolean; directMailEligible: boolean;
  contactPreference: string; customerSince: Date; segmentId: string; zipCode: number; marketId: string; regionId: string;
}
export interface DeliveryRow {
  adId: string; reportDate: Date; impressions: number; linkClicks: number; reactions: number; comments: number;
  shares: number; videoStarts: number; videoCompletes: number; responseStarts: number; responseSubmissions: number;
  spendUsd: number; sourceCampaignId: string; platform: string; campaignKey: string; marketId: string; format: string;
}
export interface SubmissionPlaceholder {
  submissionId: string; submittedAt: Date; formId: string; responseType: string; isDuplicate: boolean;
  sourceCampaignId: string; platform: string; campaignKey: string | null; marketId: string; format: string;
  unresolved: boolean;
}
export interface Opportunity {
  date: Date; campaignKey: string | null; channel: string; platform: string | null; marketId: string;
  productId: string; quality: number; kind: string; sourceRef: string | null;
}

export interface GenCtx {
  campaigns: CampaignRow[];
  customers: CustomerRow[];          // existing base
  newCustomers: CustomerRow[];       // acquired during funnel
  delivery: DeliveryRow[];
  submissions: SubmissionPlaceholder[];
  opportunities: Opportunity[];
  spendByCampaignMonth: Map<string, number>; // campaignKey|month -> usd
  zipPool: Record<string, number[]>;
  branchByMarket: Record<string, string[]>;
  seq: Record<string, number>;
  campaignBlueprints: CampaignBlueprint[];
  sourceCampaignIds: Record<string, string>;
}

export function nextId(ctx: GenCtx, kind: string, prefix: string, width = 6): string {
  ctx.seq[kind] = (ctx.seq[kind] ?? 0) + 1;
  return `${prefix}${String(ctx.seq[kind]).padStart(width, "0")}`;
}

export interface BranchRow { branchCode: string; branchName: string; marketCode: string; stateCode: string; branchType: string; openStatus: string; latitude: number; longitude: number; regionId: string }
export interface DateRow { calendarDate: Date; calendarYear: number; calendarQuarter: number; monthStart: Date; weekStart: Date; isWeekend: boolean; holidayName: string | null }

const OWNERS = ["R. Sharma", "M. Chen", "D. Okafor", "S. Patel", "J. Whitfield", "L. Nguyen", "T. Brooks", "K. Alvarez"];
const NEIGHBORHOODS = ["Midtown", "Riverside", "Downtown", "Westgate", "Northgate", "Lakeview", "Harbor", "Sunset"];

function campaignMarkets(bp: CampaignBlueprint): string[] {
  if (bp.marketScope === "National") return MARKETS.map((m) => m.marketId);
  return bp.markets ?? MARKETS.slice(0, 3).map((m) => m.marketId);
}
export function pickMarket(bp: CampaignBlueprint): string {
  if (bp.marketScope === "National") {
    return weighted(MARKETS.map((m) => [m.marketId, m.weight] as [string, number]));
  }
  return pick(campaignMarkets(bp));
}
export function pickSegmentForProduct(productId: string): string {
  switch (productId) {
    case "PRD-MTG": return weighted([["SEG-02", 5], ["SEG-03", 4], ["SEG-05", 3], ["SEG-01", 2]] as [string, number][]);
    case "PRD-WM": return weighted([["SEG-04", 5], ["SEG-03", 4], ["SEG-02", 2]] as [string, number][]);
    case "PRD-CD": return weighted([["SEG-07", 4], ["SEG-02", 3], ["SEG-01", 2], ["SEG-03", 1]] as [string, number][]);
    case "PRD-BIZ": return weighted([["SEG-02", 4], ["SEG-03", 3], ["SEG-01", 2]] as [string, number][]);
    case "PRD-PL": case "PRD-HELOC": return weighted([["SEG-02", 4], ["SEG-01", 3], ["SEG-03", 2], ["SEG-05", 1]] as [string, number][]);
    case "PRD-CC": return weighted([["SEG-01", 4], ["SEG-05", 3], ["SEG-02", 3], ["SEG-03", 1]] as [string, number][]);
    default: return weighted(SEGMENTS.map((s) => [s.segmentId, s.weight] as [string, number]));
  }
}

// ---------------- dimension generation ----------------
export function genDimensions(): Pick<GenCtx, "campaigns" | "customers" | "zipPool" | "branchByMarket" | "seq" | "campaignBlueprints"> & {
  dateRows: DateRow[];
  productRows: { productId: string; productName: string; productFamily: string; productType: string; primarySuccessEvent: string; productCategory: string; estimatedValueUsd: number; isActive: boolean }[];
  marketRows: { marketId: string; marketDisplayName: string; stateAbbr: string; salesRegion: string; marketTier: string; regionId: string; primaryCity: string }[];
  regionRows: { regionId: string; regionName: string; regionDescription: string }[];
  segmentRows: { segmentId: string; segment: string; segmentGroup: string; segmentDescription: string; suggestedMessageTheme: string }[];
  branchRows: BranchRow[];
  ecomProductRows: { sku: string; productName: string; category: string; brand: string; listPriceUsd: number; unitCostUsd: number; isActive: boolean }[];
} {
  const campaigns: CampaignRow[] = CAMPAIGN_BLUEPRINTS.map((bp, i) => ({
    campaignKey: bp.campaignKey,
    campaignTitle: bp.campaignTitle,
    campaignName: bp.campaignName,
    initiativeType: bp.initiativeType,
    productCd: bp.productCd,
    marketScope: bp.marketScope,
    planCurrency: "USD",
    startDt: d(bp.start),
    endDt: d(bp.end),
    approvalStatus: i % 17 === 5 ? "In Review" : "Approved",
    businessOwner: OWNERS[i % OWNERS.length],
    productCategory: PRODUCT_BY_ID[bp.productCd]?.productCategory ?? "Deposits",
    estimatedValueUsd: PRODUCT_BY_ID[bp.productCd]?.estimatedValueUsd ?? 100,
    plannedBudget: bp.budget,
    channelGroup: bp.channelGroup,
    platform: bp.platform ?? null,
    dataMode: "SYNTHETIC",
    packVersion: "v1.4.0",
  }));

  const dateRows = eachDate(GLOBAL_START, GLOBAL_END).map((dt) => {
    const dow = dt.getUTCDay();
    const weekStart = addDays(dt, -dow);
    return {
      calendarDate: dt, calendarYear: dt.getUTCFullYear(), calendarQuarter: Math.floor(dt.getUTCMonth() / 3) + 1,
      monthStart: startOfMonth(dt), weekStart, isWeekend: dow === 0 || dow === 6,
      holidayName: US_HOLIDAYS[dt.toISOString().slice(0, 10)] ?? null,
    };
  });

  const productRows = PRODUCTS.map((p) => ({
    productId: p.productId, productName: p.productName, productFamily: p.productFamily, productType: p.productType,
    primarySuccessEvent: p.primarySuccessEvent, productCategory: p.productCategory, estimatedValueUsd: p.estimatedValueUsd, isActive: true,
  }));

  const marketRows = MARKETS.map((m) => ({
    marketId: m.marketId, marketDisplayName: m.marketDisplayName, stateAbbr: m.stateAbbr, salesRegion: m.salesRegion,
    marketTier: m.marketTier, regionId: m.regionId, primaryCity: m.primaryCity,
  }));
  const regionRows = REGIONS.map((r) => ({ ...r }));
  const segmentRows = SEGMENTS.map((s) => ({
    segmentId: s.segmentId, segment: s.segment, segmentGroup: s.segmentGroup,
    segmentDescription: s.segmentDescription, suggestedMessageTheme: s.suggestedMessageTheme,
  }));

  const zipPool: Record<string, number[]> = {};
  const branchByMarket: Record<string, string[]> = {};
  const branchRows: BranchRow[] = [];
  MARKETS.forEach((m, mi) => {
    const zips: number[] = [];
    for (let i = 0; i < 10; i++) zips.push(ri(10001, 97999));
    zipPool[m.marketId] = zips;
    const branches: string[] = [];
    for (let i = 0; i < 3; i++) {
      const code = `BR-${m.stateAbbr}-${String(mi * 3 + i + 1).padStart(2, "0")}`;
      branches.push(code);
      branchRows.push({
        branchCode: code, branchName: `${m.primaryCity} ${NEIGHBORHOODS[(mi + i) % NEIGHBORHOODS.length]} Branch`,
        marketCode: m.marketId, stateCode: m.stateAbbr, branchType: i === 0 ? "Full Service" : i === 1 ? "Retail Branch" : "Micro Branch",
        openStatus: "Open", latitude: rr(25, 47), longitude: rr(-122, -71), regionId: m.regionId,
      });
    }
    branchByMarket[m.marketId] = branches;
  });

  // existing customer base
  const customers: CustomerRow[] = [];
  for (let i = 0; i < 4000; i++) {
    const seg = weighted(SEGMENTS.map((s) => [s, s.weight] as [(typeof SEGMENTS)[number], number]));
    const mkt = weighted(MARKETS.map((m) => [m, m.weight] as [(typeof MARKETS)[number], number]));
    const since = new Date(GLOBAL_START.getTime() - ri(2, 108) * 30.4 * 86400000);
    const tenure = Math.max(1, Math.round((GLOBAL_START.getTime() - since.getTime()) / (30.4 * 86400000)));
    customers.push({
      customerId: `CUS-${String(10001 + i)}`, partyId: `PTY-${String(40001 + i)}`,
      valueSegment: seg.segment, relationshipTenureMonths: tenure, homeMarketCd: mkt.marketId,
      homeBranchCd: pick(branchByMarket[mkt.marketId]), digitalBankingFlag: chance(0.72),
      emailOptIn: chance(0.81), smsOptIn: chance(0.58), directMailEligible: chance(0.9),
      contactPreference: weighted([["Email", 5], ["SMS", 3], ["Direct Mail", 1.5], ["In-App", 2]] as [string, number][]),
      customerSince: since, segmentId: seg.segmentId, zipCode: pick(zipPool[mkt.marketId]),
      marketId: mkt.marketId, regionId: mkt.regionId,
    });
  }

  const ecomProductRows = ECOM_SKUS.map((s) => ({ ...s, isActive: true }));

  return {
    campaigns, customers, zipPool, branchByMarket, seq: {}, campaignBlueprints: CAMPAIGN_BLUEPRINTS,
    dateRows, productRows, marketRows, regionRows, segmentRows, branchRows, ecomProductRows,
  };
}

// ---------------- paid media ----------------
const AD_FORMATS_BY_PLATFORM: Record<string, string[]> = {
  "Google Ads": ["Search Text", "Search Text", "Display", "Lead Form"],
  "Meta Ads": ["Lead Form", "Lead Form", "Video", "Carousel"],
  "LinkedIn Ads": ["Lead Form", "Image", "Video"],
  "TikTok Ads": ["Video", "Story", "Lead Form"],
  "The Trade Desk": ["Display", "Video", "Display"],
  "Reddit Ads": ["Image", "Video", "Lead Form"],
  "Pinterest Ads": ["Image", "Carousel", "Video"],
  "YouTube Ads": ["Video", "Video", "Display"],
  "Snapchat Ads": ["Story", "Story", "Video"],
};

export function genPaidMedia(ctx: GenCtx) {
  const delivery: DeliveryRow[] = [];
  const submissions: SubmissionPlaceholder[] = [];
  const spendByCampaignMonth = new Map<string, number>();
  const addSpend = (key: string | null, dt: Date, usd: number) => {
    if (!key) return;
    const k = `${key}|${monthKey(dt)}`;
    spendByCampaignMonth.set(k, (spendByCampaignMonth.get(k) ?? 0) + usd);
  };

  for (const bp of ctx.campaignBlueprints) {
    if (bp.channelGroup !== "Paid Digital" && bp.channelGroup !== "E-Commerce") continue;
    const plat = PLATFORM_BY_NAME[bp.platform ?? "Google Ads"];
    const cs = d(bp.start), ce = d(bp.end);
    const flightDays = eachDate(cs > GLOBAL_START ? cs : GLOBAL_START, ce < GLOBAL_END ? ce : GLOBAL_END);
    if (flightDays.length === 0) continue;
    const actualBudget = bp.budget * rr(0.86, 1.04);
    const adCount = ri(3, 5);
    const adFormats: string[] = [];
    const fmtPool = AD_FORMATS_BY_PLATFORM[plat.platform] ?? ["Image", "Video", "Carousel"];
    for (let i = 0; i < adCount; i++) adFormats.push(fmtPool[i % fmtPool.length]);
    const baseDaily = actualBudget / flightDays.length;
    const sourceCampaignId = `${plat.platform.split(" ")[0].toLowerCase().slice(0, 3)}-${ri(10000, 99999)}`;
    ctx.sourceCampaignIds[bp.campaignKey] = sourceCampaignId;

    flightDays.forEach((day, di) => {
      const dow = day.getUTCDay();
      const weekendF = dow === 0 || dow === 6 ? (plat.platform === "LinkedIn Ads" || plat.platform === "Google Ads" ? 0.55 : 1.15) : 1;
      const rampF = di < 10 ? 0.55 + (di / 10) * 0.45 : di > flightDays.length - 6 ? 0.75 : 1;
      const dailySpend = baseDaily * weekendF * rampF * rr(0.82, 1.18);

      adFormats.forEach((format, ai) => {
        const share = (1 / adCount) * rr(0.7, 1.3);
        const spend = dailySpend * share;
        const driftT = di / flightDays.length;
        const cpcDrift = bp.risingCpc ? 1 + (bp.risingCpc - 1) * driftT : 1;
        const ctrDrift = bp.fallingCtr ? 1 - (1 - bp.fallingCtr) * driftT : 1;
        const cpc = plat.cpc * cpcDrift * rr(0.88, 1.12);
        const ctr = plat.ctr * ctrDrift * rr(0.85, 1.15);
        const clicks = Math.max(1, Math.round(spend / cpc));
        const impressions = Math.max(clicks, Math.round(clicks / ctr));
        const isVideo = format === "Video" || format === "Story";
        const videoStarts = isVideo ? Math.round(impressions * rr(0.18, 0.42)) : 0;
        const videoCompletes = isVideo ? Math.round(videoStarts * rr(0.38, 0.68)) : 0;
        const subs = Math.round(clicks * FORMATS[format] * rr(0.7, 1.35) * (bp.channelGroup === "E-Commerce" ? 0.55 : 1));
        delivery.push({
          adId: `${bp.campaignKey}-AD${ai + 1}`, reportDate: day, impressions, linkClicks: clicks,
          reactions: Math.round(impressions * rr(0.001, 0.006)), comments: Math.round(impressions * rr(0.0002, 0.0012)),
          shares: Math.round(impressions * rr(0.0003, 0.0018)), videoStarts, videoCompletes,
          responseStarts: Math.round(clicks * rr(0.06, 0.15)), responseSubmissions: subs,
          spendUsd: Math.round(spend * 100) / 100, sourceCampaignId, platform: plat.platform,
          campaignKey: bp.campaignKey, marketId: pickMarket(bp), format,
        });
        addSpend(bp.campaignKey, day, spend);

        // banking paid campaigns create CRM-trackable submissions; ecom campaigns do not
        if (bp.channelGroup === "E-Commerce") return;
        for (let s = 0; s < subs; s++) {
          const unresolved = chance(0.05);
          submissions.push({
            submissionId: "", submittedAt: new Date(day.getTime() + ri(0, 23) * 3600000 + ri(0, 59) * 60000),
            formId: `FORM-${bp.campaignKey.slice(-4)}-${format.slice(0, 2).toUpperCase()}${ai + 1}`,
            responseType: format === "Lead Form" ? "Lead Form" : "Landing Page Form",
            isDuplicate: chance(0.03),
            sourceCampaignId: unresolved ? `ggl-${ri(10000, 99999)}` : sourceCampaignId,
            platform: plat.platform, campaignKey: unresolved ? null : bp.campaignKey,
            marketId: pickMarket(bp), format, unresolved,
          });
        }
      });
    });
  }

  // assign submission ids
  submissions.forEach((s) => { s.submissionId = nextId(ctx, "sub", "SUB-", 6); });

  ctx.delivery = delivery;
  ctx.submissions = submissions;
  ctx.spendByCampaignMonth = spendByCampaignMonth;
}

// ---------------- email & social ----------------
export interface EmailDailyRow { campaignKey: string; cmpgnId: string; sendDt: Date; sent: number; delivered: number; uniqueOpens: number; uniqueClicks: number; bounces: number; optOuts: number }
export interface SocialRow { postKey: string; campaignKey: string; platform: string; publishedDate: Date; impressionsReach: number; likesReactions: number; comments: number; shares: number; videoViews: number; linkClicks: number; engagementRate: number }

export function genEmailSocial(ctx: GenCtx): { emailRows: EmailDailyRow[]; socialRows: SocialRow[] } {
  const emailRows: EmailDailyRow[] = [];
  const socialRows: SocialRow[] = [];

  for (const bp of ctx.campaignBlueprints) {
    if (bp.channelGroup === "Email") {
      const cmpgnId = `eml-${ri(3000, 3999)}`;
      const audience = ri(18000, 46000);
      const isAcq = bp.initiativeType === "Customer Acquisition";
      const ce = d(bp.end);
      let sendDate = d(bp.start);
      let n = 0;
      while (sendDate <= ce && sendDate <= GLOBAL_END && n < 46) {
        const sent = Math.round(audience * rr(0.85, 1.0));
        const delivered = Math.round(sent * rr(0.965, 0.992));
        const opens = Math.round(delivered * rr(0.24, 0.42));
        const clicks = Math.round(opens * rr(0.09, 0.17));
        emailRows.push({
          campaignKey: bp.campaignKey, cmpgnId, sendDt: sendDate, sent, delivered,
          uniqueOpens: opens, uniqueClicks: clicks, bounces: sent - delivered,
          optOuts: Math.round(delivered * rr(0.001, 0.0045)),
        });
        // email-driven leads
        const leadCount = Math.round(delivered * rr(0.0005, 0.0011) * (isAcq ? 1.4 : 0.7));
        for (let i = 0; i < leadCount; i++) {
          ctx.opportunities.push({
            date: addDays(sendDate, ri(0, 3)), campaignKey: bp.campaignKey, channel: "Email", platform: null,
            marketId: pickMarket(bp), productId: bp.productCd, quality: bp.quality, kind: "email", sourceRef: null,
          });
        }
        sendDate = addDays(sendDate, 14);
        n++;
      }
    }
    if (bp.channelGroup === "Social Organic") {
      const platforms = bp.campaignKey === "CMP-8201" ? ["Instagram", "TikTok", "Facebook", "X"] : ["YouTube", "Facebook"];
      const ce = d(bp.end);
      let pubDate = d(bp.start);
      while (pubDate <= ce && pubDate <= GLOBAL_END) {
        const platform = pick(platforms);
        const viral = chance(0.05);
        const reach = Math.round(viral ? rr(120000, 260000) : rr(6000, 85000));
        const likes = Math.round(reach * rr(0.018, 0.055));
        const isVideo = platform === "YouTube" || platform === "TikTok" || chance(0.4);
        const views = isVideo ? Math.round(reach * rr(0.35, 0.8)) : 0;
        socialRows.push({
          postKey: nextId(ctx, "post", "POST-", 6), campaignKey: bp.campaignKey, platform, publishedDate: pubDate,
          impressionsReach: reach, likesReactions: likes, comments: Math.round(likes * rr(0.04, 0.12)),
          shares: Math.round(likes * rr(0.05, 0.15)), videoViews: views,
          linkClicks: Math.round(reach * rr(0.004, 0.014)),
          engagementRate: Math.round(((likes + Math.round(likes * 0.1)) / reach) * 10000) / 10000,
        });
        if (chance(0.02)) {
          ctx.opportunities.push({
            date: pubDate, campaignKey: bp.campaignKey, channel: "Social Organic", platform: null,
            marketId: pickMarket(bp), productId: bp.productCd, quality: bp.quality, kind: "social", sourceRef: null,
          });
        }
        pubDate = addDays(pubDate, ri(2, 4));
      }
    }
  }
  return { emailRows, socialRows };
}

// ---------------- web sessions (stratified sample of traffic) ----------------
export interface WebSessionRow {
  sessionId: string; sessionStartTime: Date; landingPagePath: string; channelGroup: string; utmCampaign: string | null;
  deviceCategory: string; geoRegion: string; engagementMsec: number; sessionEngaged: boolean; appSubmitted: boolean; campaignKey: string | null;
}
const SESSION_CHANNELS: [string, number][] = [
  ["Paid Search", 22], ["Paid Social", 30], ["Email", 8], ["Organic Search", 18], ["Direct", 15], ["Referral", 7],
];
const PAGE_BY_CHANNEL: Record<string, string[]> = {
  "Paid Search": ["/personal/checking", "/loans/mortgage", "/loans/auto", "/personal/savings", "/credit-cards", "/personal/cd", "/loans/heloc", "/promo/checking-bonus"],
  "Paid Social": ["/personal/checking", "/personal/savings", "/credit-cards", "/promo/checking-bonus", "/personal/cd", "/wealth"],
  "Email": ["/personal/savings", "/credit-cards", "/wealth", "/personal/checking", "/loans/mortgage"],
  "Organic Search": ["/loans/mortgage", "/loans/auto", "/personal/checking", "/loans/heloc", "/business/checking", "/", "/personal/savings"],
  "Direct": ["/", "/personal/checking", "/about", "/wealth"],
  "Referral": ["/personal/checking", "/promo/checking-bonus", "/credit-cards"],
};

export function genWebSessions(ctx: GenCtx): WebSessionRow[] {
  const rows: WebSessionRow[] = [];
  const activeByChannel = (dt: Date, ch: string): CampaignBlueprint | null => {
    const pool = ctx.campaignBlueprints.filter(
      (bp) => d(bp.start) <= dt && d(bp.end) >= dt &&
        ((ch === "Paid Search" && bp.platform === "Google Ads") ||
         (ch === "Paid Social" && ["Meta Ads", "TikTok Ads", "Pinterest Ads", "Snapchat Ads", "Reddit Ads"].includes(bp.platform ?? "")) ||
         (ch === "Email" && bp.channelGroup === "Email"))
    );
    return pool.length ? pick(pool) : null;
  };
  for (const day of eachDate(GLOBAL_START, GLOBAL_END)) {
    const n = ri(15, 26) + (chance(0.14) ? ri(4, 11) : 0);
    for (let i = 0; i < n; i++) {
      const ch = weighted(SESSION_CHANNELS);
      const bp = activeByChannel(day, ch);
      const device = weighted([["mobile", 58], ["desktop", 36], ["tablet", 6]] as [string, number][]);
      const engaged = chance(ch === "Email" ? 0.66 : ch.startsWith("Paid") ? 0.62 : 0.55);
      const appSubmit = chance(engaged ? (ch.startsWith("Paid") ? 0.028 : ch === "Email" ? 0.03 : 0.014) : 0.003);
      rows.push({
        sessionId: nextId(ctx, "gs", "GS-", 7),
        sessionStartTime: new Date(day.getTime() + ri(6, 23) * 3600000 + ri(0, 59) * 60000),
        landingPagePath: pick(PAGE_BY_CHANNEL[ch]), channelGroup: ch,
        utmCampaign: bp ? bp.campaignName : null, deviceCategory: device,
        geoRegion: pick(MARKETS).stateAbbr, engagementMsec: engaged ? ri(15000, 240000) : ri(200, 9000),
        sessionEngaged: engaged, appSubmitted: appSubmit,
        campaignKey: bp ? bp.campaignKey : null,
      });
    }
  }
  return rows;
}

// ---------------- offline: DM, OOH, DOOH, broadcast, calls, branch, referral ----------------
export interface DmOrderRow { orderNo: string; campaignKey: string; creativeName: string; dropWave: string; mailVendor: string; mailQuantity: number; postalScope: string; dateInHome: Date; promoCode: string; estimatedCost: number }
export interface DmFulfillmentRow { recipientJobId: string; orderNo: string; campaignKey: string; partyRecipient: string; addrMarket: string; zip3: number; mailDate: Date; mailStatus: string; postageUsd: number; personalizationFlag: boolean; qrScanned: boolean; responded: boolean }
export interface DmResponseRow { responseKey: string; recipientJobId: string; campaignKey: string; responseMethod: string; responseTs: Date; promoCode: string; outcome: string; market: string }
export interface BillboardBookingRow { bookingRef: string; campaignKey: string; boardAssetId: string; vendor: string; format: string; marketLabel: string; startDate: Date; endDate: Date; estimatedWeeklyViews: number; rateCard: number }
export interface BillboardDeliveryRow { vendorReportId: string; bookingRef: string; campaignKey: string; weekStart: Date; reportedImpressions: number; measurementMethod: string; proofOfPlay: string; marketCode: string; estimatedCost: number }
export interface DoohOrderRow { orderId: string; campaignKey: string; orderName: string; screenNetwork: string; marketIds: string; creativeId: string; flightStart: Date; flightEnd: Date; bookedImpressions: number; audiencePackage: string; grossCost: number }
export interface DoohPlayRow { playLogKey: string; orderId: string; campaignKey: string; screenId: string; playWeek: Date; playCount: number; estimatedAudience: number; creative: string; qrScans: number; proofStatus: string }
export interface BroadcastPlanRow { mediaPlanLine: string; campaignKey: string; advertiser: string; station: string; programTier: string; spotLengthSec: number; airStart: Date; airEnd: Date; plannedSpots: number; ratingEstimate: number; grossRate: number }
export interface BroadcastAsRunRow { asRunId: string; campaignKey: string; mediaPlanLine: string; station: string; program: string; scheduledTime: Date; actualTime: Date; spotSeconds: number; airStatus: string; estimatedReach: number; marketCode: string }
export interface CallRow { callId: string; campaignKey: string | null; dialedNumber: number; callStartTime: Date; durationSeconds: number; disposition: string; sourceCampaignCode: string; market: string; customerId: string | null; leadCreated: boolean }
export interface BranchEventRow { eventCode: string; campaignKey: string | null; eventTitle: string; eventType: string; branchOrMarket: string; eventDate: Date; registrationVendor: string; eventStatus: string; marketId: string; regionId: string; budgetUsd: number }
export interface BranchRegRow { registrationId: string; eventCode: string; campaignKey: string | null; registrationDate: Date; attendanceStatus: string; appointmentBooked: boolean; followUpNeeded: boolean; marketId: string; customerId: string | null; becameLead: boolean }
export interface ReferralRow { referralEventId: string; campaignKey: string; referralOfferCode: string; referrerParty: string; createdDt: Date; referralChannel: string; referralStatus: string; market: string; customerId: string | null }

const DM_VENDORS = ["Acme Direct Mail Co", "Postal Innovations Group", "MailStream Partners"];
const OOH_VENDORS = ["Lamar Media", "Clear Channel Outdoor", "OUTFRONT Media"];
const DOOH_NETWORKS = ["Vistar Media", "Place Exchange", "Hivestack"];
const TV_STATIONS = ["WFAA", "KTVT", "KPNX", "WSB-TV", "WGN", "KABC", "WNBC", "WCVB", "ESPN", "CNN", "HGTV", "Discovery"];
const TV_PROGRAMS = ["Evening News Block", "Primetime Drama", "Morning Show", "Sports Desk", "Late Night Talk", "Daytime Drama", "Home Makeover Show", "Financial Report"];

export function genOffline(ctx: GenCtx) {
  const dmOrders: DmOrderRow[] = [];
  const dmFulfillment: DmFulfillmentRow[] = [];
  const dmResponses: DmResponseRow[] = [];
  const billboardBookings: BillboardBookingRow[] = [];
  const billboardDelivery: BillboardDeliveryRow[] = [];
  const doohOrders: DoohOrderRow[] = [];
  const doohPlays: DoohPlayRow[] = [];
  const broadcastPlans: BroadcastPlanRow[] = [];
  const broadcastAsRun: BroadcastAsRunRow[] = [];
  const calls: CallRow[] = [];
  const branchEvents: BranchEventRow[] = [];
  const branchRegs: BranchRegRow[] = [];
  const referrals: ReferralRow[] = [];

  for (const bp of ctx.campaignBlueprints) {
    const markets = campaignMarkets(bp);
    const cs = d(bp.start), ce = d(bp.end);

    // ---------- Direct mail ----------
    if (bp.channelGroup === "Direct Mail") {
      const dropCount = ri(4, 5);
      const flightLen = Math.max(1, Math.round((ce.getTime() - cs.getTime()) / 86400000));
      for (let dr = 0; dr < dropCount; dr++) {
        const inHome = addDays(cs, Math.floor((flightLen / dropCount) * dr) + ri(0, 6));
        if (inHome > GLOBAL_END) continue;
        const qty = ri(550, 950);
        const orderNo = nextId(ctx, "dmord", "DM-ORD-", 5);
        const cost = Math.round(qty * rr(2.2, 3.0) * 100) / 100;
        dmOrders.push({
          orderNo, campaignKey: bp.campaignKey, creativeName: `${bp.campaignTitle} Wave ${dr + 1}`,
          dropWave: `W${dr + 1}`, mailVendor: pick(DM_VENDORS), mailQuantity: qty,
          postalScope: bp.marketScope === "National" ? "National" : markets.map((m) => MARKET_BY_ID[m].stateAbbr).join("-"),
          dateInHome: inHome, promoCode: `MAIL${bp.campaignKey.slice(-3)}${dr + 1}`, estimatedCost: cost,
        });
        ctx.spendByCampaignMonth.set(`${bp.campaignKey}|${monthKey(inHome)}`, (ctx.spendByCampaignMonth.get(`${bp.campaignKey}|${monthKey(inHome)}`) ?? 0) + cost);
        for (let p = 0; p < qty; p++) {
          const market = pick(markets);
          const status = weighted([["Delivered", 93], ["Returned", 3], ["Undeliverable", 4]] as [string, number][]);
          const jobId = nextId(ctx, "dmjob", "JOB-", 6);
          const delivered = status === "Delivered";
          const qr = delivered && chance(0.032);
          const responded = delivered && chance(rr(0.045, 0.07));
          const recipient = chance(0.4) ? pick(ctx.customers).customerId : `PTY-${ri(900000, 999999)}`;
          dmFulfillment.push({
            recipientJobId: jobId, orderNo, campaignKey: bp.campaignKey, partyRecipient: recipient,
            addrMarket: MARKET_BY_ID[market].marketDisplayName, zip3: Math.floor(pick(ctx.zipPool[market]) / 100),
            mailDate: inHome, mailStatus: status, postageUsd: Math.round(rr(0.52, 0.78) * 100) / 100,
            personalizationFlag: chance(0.35), qrScanned: qr, responded,
          });
          if (responded) {
            const method = weighted([["QR Scan", 35], ["Phone", 20], ["Web", 30], ["Branch Visit", 15]] as [string, number][]);
            const outcome = weighted([["Lead Created", 70], ["Appointment Booked", 10], ["Info Only", 20]] as [string, number][]);
            dmResponses.push({
              responseKey: nextId(ctx, "dmresp", "RESP-", 6), recipientJobId: jobId, campaignKey: bp.campaignKey,
              responseMethod: method, responseTs: addDays(inHome, ri(1, 21)), promoCode: `MAIL${bp.campaignKey.slice(-3)}${dr + 1}`,
              outcome, market: MARKET_BY_ID[market].marketDisplayName,
            });
            if (outcome !== "Info Only") {
              ctx.opportunities.push({
                date: addDays(inHome, ri(1, 21)), campaignKey: bp.campaignKey, channel: "Direct Mail", platform: null,
                marketId: market, productId: bp.productCd, quality: bp.quality, kind: "dm", sourceRef: null,
              });
            }
          }
        }
      }
    }

    // ---------- Billboard / OOH ----------
    if (bp.channelGroup === "OOH") {
      const bookingCount = ri(8, 12);
      for (let b = 0; b < bookingCount; b++) {
        const market = pick(markets);
        const weeks = ri(8, 14);
        const start = addDays(cs, ri(0, 20));
        const bookingRef = nextId(ctx, "bbb", "BBK-", 5);
        const weeklyViews = ri(150000, 800000);
        const rate = Math.max(1200, Math.round((bp.budget / bookingCount / weeks) * rr(0.82, 1.15)));
        billboardBookings.push({
          bookingRef, campaignKey: bp.campaignKey, boardAssetId: `BB-${MARKET_BY_ID[market].stateAbbr}-${ri(100, 999)}`,
          vendor: pick(OOH_VENDORS), format: weighted([["Bulletin", 45], ["Digital Bulletin", 30], ["Poster", 18], ["Wallscape", 7]] as [string, number][]),
          marketLabel: MARKET_BY_ID[market].marketDisplayName, startDate: start, endDate: addDays(start, weeks * 7),
          estimatedWeeklyViews: weeklyViews, rateCard: rate,
        });
        for (let w = 0; w < weeks; w++) {
          const wk = addDays(start, w * 7);
          if (wk > GLOBAL_END) break;
          const cost = Math.round(rate * rr(0.96, 1.02));
          billboardDelivery.push({
            vendorReportId: nextId(ctx, "bbd", "BBD-", 6), bookingRef, campaignKey: bp.campaignKey, weekStart: wk,
            reportedImpressions: Math.round(weeklyViews * rr(0.82, 1.06)),
            measurementMethod: weighted([["Geopath", 55], ["Vendor Estimate", 30], ["GPS Panel", 15]] as [string, number][]),
            proofOfPlay: chance(0.82) ? "Verified" : "Pending", marketCode: MARKET_BY_ID[market].stateAbbr, estimatedCost: cost,
          });
          ctx.spendByCampaignMonth.set(`${bp.campaignKey}|${monthKey(wk)}`, (ctx.spendByCampaignMonth.get(`${bp.campaignKey}|${monthKey(wk)}`) ?? 0) + cost);
        }
      }
      // OOH-influenced web leads
      for (const ms of monthStarts(cs, ce)) {
        if (ms > GLOBAL_END) break;
        for (let i = 0; i < ri(3, 7); i++) {
          ctx.opportunities.push({ date: addDays(ms, ri(0, 27)), campaignKey: bp.campaignKey, channel: "OOH", platform: null, marketId: pick(markets), productId: bp.productCd, quality: bp.quality, kind: "ooh", sourceRef: null });
        }
      }
    }

    // ---------- DOOH ----------
    if (bp.channelGroup === "DOOH") {
      const orderCount = ri(3, 4);
      for (let o = 0; o < orderCount; o++) {
        const market = pick(markets);
        const flightStart = addDays(cs, ri(0, 25));
        const flightWeeks = ri(10, 16);
        const orderId = nextId(ctx, "dooh", "DOOH-", 5);
        const booked = ri(1500000, 6000000);
        const gross = Math.round((bp.budget / orderCount) * rr(0.8, 1.12));
        doohOrders.push({
          orderId, campaignKey: bp.campaignKey, orderName: `${bp.campaignTitle} Order ${o + 1}`,
          screenNetwork: pick(DOOH_NETWORKS), marketIds: market, creativeId: `CR-${bp.campaignKey.slice(-3)}-${o + 1}`,
          flightStart, flightEnd: addDays(flightStart, flightWeeks * 7), bookedImpressions: booked,
          audiencePackage: weighted([["Commuters AM/PM", 40], ["Shoppers Weekend", 30], ["Fitness & Lifestyle", 18], ["Airport Business", 12]] as [string, number][]),
          grossCost: gross,
        });
        const monthlyShare = gross / flightWeeks * 4.33;
        for (const ms of monthStarts(flightStart, addDays(flightStart, flightWeeks * 7))) {
          if (ms > GLOBAL_END) break;
          ctx.spendByCampaignMonth.set(`${bp.campaignKey}|${monthKey(ms)}`, (ctx.spendByCampaignMonth.get(`${bp.campaignKey}|${monthKey(ms)}`) ?? 0) + monthlyShare);
        }
        for (let w = 0; w < flightWeeks; w++) {
          const wk = addDays(flightStart, w * 7);
          if (wk > GLOBAL_END) break;
          const plays = ri(30000, 110000);
          doohPlays.push({
            playLogKey: nextId(ctx, "doohp", "DPL-", 6), orderId, campaignKey: bp.campaignKey,
            screenId: `SCR-${ri(1000, 9999)}`, playWeek: wk, playCount: plays,
            estimatedAudience: Math.round(plays * rr(0.55, 0.72)), creative: `CR-${bp.campaignKey.slice(-3)}-${o + 1}`,
            qrScans: Math.round(plays * rr(0.0004, 0.0012)), proofStatus: chance(0.86) ? "Verified" : "Pending",
          });
        }
      }
      for (const ms of monthStarts(cs, ce)) {
        if (ms > GLOBAL_END) break;
        for (let i = 0; i < ri(2, 5); i++) {
          ctx.opportunities.push({ date: addDays(ms, ri(0, 27)), campaignKey: bp.campaignKey, channel: "DOOH", platform: null, marketId: pick(markets), productId: bp.productCd, quality: bp.quality, kind: "dooh", sourceRef: null });
        }
      }
    }

    // ---------- Broadcast / TV ----------
    if (bp.channelGroup === "Broadcast") {
      const lineCount = ri(9, 12);
      for (let l = 0; l < lineCount; l++) {
        const station = pick(TV_STATIONS);
        const tier = weighted([["Prime", 30], ["News", 25], ["Daytime", 18], ["Late", 12], ["Sports", 15]] as [string, number][]);
        const lineId = nextId(ctx, "tvplan", "TVL-", 5);
        const airStart = addDays(cs, ri(0, 30));
        const airEnd = addDays(airStart, ri(28, 75));
        const planned = ri(20, 70);
        const rate = Math.max(300, Math.round((bp.budget / lineCount / planned) * rr(0.8, 1.18)));
        broadcastPlans.push({
          mediaPlanLine: lineId, campaignKey: bp.campaignKey, advertiser: "myhonda Financial",
          station, programTier: tier, spotLengthSec: weighted([[30, 65], [15, 35]] as [number, number][]),
          airStart, airEnd, plannedSpots: planned, ratingEstimate: Math.round(rr(0.4, 4.6) * 100) / 100, grossRate: rate,
        });
        const aired = Math.round(planned * rr(0.78, 0.95));
        for (let s = 0; s < aired; s++) {
          const spotDate = new Date(airStart.getTime() + rand() * Math.min(airEnd.getTime() - airStart.getTime(), GLOBAL_END.getTime() - airStart.getTime()));
          const status = weighted([["Aired", 94], ["Makegood", 4], ["Preempted", 2]] as [string, number][]);
          broadcastAsRun.push({
            asRunId: nextId(ctx, "tvasrun", "TVA-", 6), campaignKey: bp.campaignKey, mediaPlanLine: lineId,
            station, program: pick(TV_PROGRAMS), scheduledTime: spotDate, actualTime: addDays(spotDate, status === "Makegood" ? ri(2, 8) : 0),
            spotSeconds: 30, airStatus: status, estimatedReach: ri(18000, 320000), marketCode: MARKET_BY_ID[pick(markets)].stateAbbr,
          });
          ctx.spendByCampaignMonth.set(`${bp.campaignKey}|${monthKey(spotDate)}`, (ctx.spendByCampaignMonth.get(`${bp.campaignKey}|${monthKey(spotDate)}`) ?? 0) + rate);
        }
      }
      for (const ms of monthStarts(cs, ce)) {
        if (ms > GLOBAL_END) break;
        for (let i = 0; i < ri(3, 8); i++) {
          ctx.opportunities.push({ date: addDays(ms, ri(0, 27)), campaignKey: bp.campaignKey, channel: "Broadcast", platform: null, marketId: pick(markets), productId: bp.productCd, quality: bp.quality, kind: "tv", sourceRef: null });
        }
      }
    }

    // ---------- Call center ----------
    if (bp.channelGroup === "Call Center") {
      for (const day of eachDate(cs > GLOBAL_START ? cs : GLOBAL_START, ce < GLOBAL_END ? ce : GLOBAL_END)) {
        const n = dowFactor(day.getUTCDay()) ? ri(2, 9) : ri(0, 3);
        for (let i = 0; i < n; i++) {
          const disposition = weighted([["Connected", 46], ["Converted", 16], ["No Answer", 14], ["Voicemail", 13], ["Callback Requested", 11]] as [string, number][]);
          const market = pick(markets);
          const connected = disposition === "Connected" || disposition === "Converted";
          calls.push({
            callId: nextId(ctx, "call", "CALL-", 7), campaignKey: bp.campaignKey, dialedNumber: `+1${ri(2000000000, 9899999999)}`,
            callStartTime: new Date(day.getTime() + ri(8, 19) * 3600000), durationSeconds: connected ? ri(45, 700) : ri(5, 40),
            disposition, sourceCampaignCode: bp.campaignName, market: MARKET_BY_ID[market].marketDisplayName,
            customerId: chance(0.5) ? pick(ctx.customers).customerId : null, leadCreated: disposition === "Converted",
          });
          if (disposition === "Converted") {
            ctx.opportunities.push({ date: day, campaignKey: bp.campaignKey, channel: "Call Center", platform: null, marketId: market, productId: bp.productCd, quality: bp.quality, kind: "call", sourceRef: null });
          }
        }
      }
    }

    // ---------- Branch events ----------
    if (bp.channelGroup === "Branch") {
      const isVip = bp.campaignKey === "CMP-7002";
      const eventCount = isVip ? 16 : 28;
      for (let e = 0; e < eventCount; e++) {
        const eventDate = addDays(cs, Math.floor(((ce.getTime() - cs.getTime()) / 86400000 / eventCount) * e) + ri(0, 5));
        if (eventDate > GLOBAL_END) continue;
        const market = pick(markets);
        const eventCode = nextId(ctx, "bre", "EVT-", 5);
        const eventBudget = Math.round((bp.budget / eventCount) * rr(0.75, 1.2));
        const eventTypes = isVip
          ? [["VIP Portfolio Review Night", 4], ["Private Market Briefing", 3], ["Client Appreciation Dinner", 3]]
          : [["Home Buying Seminar", 4], ["Small Business Workshop", 3], ["Financial Fitness Day", 3], ["College Savings Night", 2]];
        branchEvents.push({
          eventCode, campaignKey: bp.campaignKey, eventTitle: pick(eventTypes.map((t) => t[0] as string)),
          eventType: isVip ? "VIP Client Event" : "Community Seminar", branchOrMarket: MARKET_BY_ID[market].marketDisplayName,
          eventDate, registrationVendor: pick(["EventPro Vendors", "MeetupWorks"]), eventStatus: chance(0.93) ? "Held" : "Cancelled",
          marketId: market, regionId: MARKET_BY_ID[market].regionId, budgetUsd: eventBudget,
        });
        ctx.spendByCampaignMonth.set(`${bp.campaignKey}|${monthKey(eventDate)}`, (ctx.spendByCampaignMonth.get(`${bp.campaignKey}|${monthKey(eventDate)}`) ?? 0) + eventBudget);
        if (eventDate < GLOBAL_START) continue;
        const regCount = isVip ? ri(18, 42) : ri(24, 68);
        for (let r = 0; r < regCount; r++) {
          const becameLead = chance(0.26);
          branchRegs.push({
            registrationId: nextId(ctx, "brr", "REG-", 6), eventCode, campaignKey: bp.campaignKey,
            registrationDate: addDays(eventDate, -ri(1, 14)),
            attendanceStatus: weighted([["Attended", 65], ["Registered", 20], ["No-Show", 15]] as [string, number][]),
            appointmentBooked: chance(0.18), followUpNeeded: chance(0.3), marketId: market,
            customerId: chance(0.6) ? pick(ctx.customers).customerId : null, becameLead,
          });
          if (becameLead) {
            ctx.opportunities.push({ date: addDays(eventDate, ri(0, 4)), campaignKey: bp.campaignKey, channel: "Branch", platform: null, marketId: market, productId: bp.productCd, quality: bp.quality, kind: "branch", sourceRef: null });
          }
        }
      }
    }

    // ---------- Email / call center / social: budget spread across flight months ----------
    if (["Email", "Call Center", "Social Organic"].includes(bp.channelGroup)) {
      const ms = monthStarts(cs, ce);
      const monthly = bp.budget / Math.max(1, ms.length);
      for (const m of ms) {
        if (m > GLOBAL_END) break;
        ctx.spendByCampaignMonth.set(`${bp.campaignKey}|${monthKey(m)}`, (ctx.spendByCampaignMonth.get(`${bp.campaignKey}|${monthKey(m)}`) ?? 0) + monthly);
      }
    }

    // ---------- Referral ----------
    if (bp.channelGroup === "Referral") {
      for (let i = 0; i < 800; i++) {
        const dt = new Date(cs.getTime() + rand() * (Math.min(ce.getTime(), GLOBAL_END.getTime()) - cs.getTime()));
        const status = weighted([["Completed", 55], ["Pending", 20], ["Expired", 15], ["Rejected", 10]] as [string, number][]);
        const market = pick(markets);
        referrals.push({
          referralEventId: nextId(ctx, "ref", "REF-", 6), campaignKey: bp.campaignKey,
          referralOfferCode: weighted([["FRIEND100", 6], ["FRIEND100-VIP", 2], ["FAMILY100", 2]] as [string, number][]),
          referrerParty: pick(ctx.customers).partyId, createdDt: dt,
          referralChannel: weighted([["App", 40], ["Email", 25], ["In-Branch", 20], ["Social", 15]] as [string, number][]),
          referralStatus: status, market: MARKET_BY_ID[market].marketDisplayName,
          customerId: pick(ctx.customers).customerId,
        });
        if (status === "Completed") {
          ctx.opportunities.push({ date: addDays(dt, ri(1, 10)), campaignKey: bp.campaignKey, channel: "Referral", platform: null, marketId: market, productId: bp.productCd, quality: bp.quality, kind: "referral", sourceRef: null });
        }
      }
    }
  }

  // web organic leads (unattributed)
  for (let i = 0; i < 260; i++) {
    const dt = new Date(GLOBAL_START.getTime() + rand() * (GLOBAL_END.getTime() - GLOBAL_START.getTime()));
    ctx.opportunities.push({
      date: dt, campaignKey: null, channel: "Organic", platform: null, marketId: pick(MARKETS).marketId,
      productId: weighted(PRODUCTS.map((p) => [p.productId, p.weight] as [string, number])), quality: 0.9, kind: "organic", sourceRef: null,
    });
  }

  return { dmOrders, dmFulfillment, dmResponses, billboardBookings, billboardDelivery, doohOrders, doohPlays, broadcastPlans, broadcastAsRun, calls, branchEvents, branchRegs, referrals };
}

function dowFactor(dow: number): boolean {
  return dow >= 1 && dow <= 5;
}
