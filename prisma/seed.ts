// ============================================================
// Seed for the gold_business schema (39 tables).
// Source of structure: upload/07_gold_to_gold_business.csv
// Generates a coherent 18-month story (2024-01-01 .. 2025-06-30):
// paid media daily -> funnel -> funded customers -> relationship
// value -> targets, plus offline/email/web/brand/experiments/
// finance/vendor/ecom/reference tables.
// Run: bun prisma/seed.ts
// ============================================================
import { PrismaClient } from "@prisma/client";
import {
  reseed, rr, ri, pick, weighted, chance, d, addDays, addMonths, startOfMonth, monthKey,
  eachDate, monthStarts, GLOBAL_START, GLOBAL_END, MARKETS, REGIONS, SEGMENTS, PRODUCTS,
  PLATFORMS, FORMATS, LANDING_PAGES,
} from "./seed-support";

const db = new PrismaClient();
reseed(20241123);

const round2 = (v: number) => Math.round(v * 100) / 100;
const round4 = (v: number) => Math.round(v * 10000) / 10000;
const MONTHS = monthStarts(GLOBAL_START, GLOBAL_END); // 18 month starts
const DATES = eachDate(GLOBAL_START, GLOBAL_END); // 547 days

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}
function hashToken(s: string, salt = 11): number {
  let h = salt;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 999983;
  return h;
}

// ---------- campaign plan ----------
const INITIATIVES = ["Customer Acquisition", "Cross-Sell", "Product Launch", "Brand Awareness", "Retention"] as const;
const OWNERS = ["R. Sharma", "M. Chen", "J. Alvarez", "K. Nguyen", "S. Patel", "L. Johnson", "D. Kim", "A. Brooks", "T. Rivera", "P. Okafor"];
const CAMPAIGN_TITLES = [
  "Spring Checking Acquisition", "High-Yield Savings Push", "Rewards Card Blitz", "Auto Loan Rate Event", "Mortgage Pre-Approval Drive",
  "Personal Loan Consolidation", "CD Ladder Campaign", "Home Equity Access", "Business Banking Starter", "Wealth Advisory Intro",
  "Summer Checking Boost", "Student Account Refresh", "Fall Savings Sprint", "Credit Builder Card", "Auto Refinance Wave",
  "First-Time Homebuyer", "Holiday CD Special", "Year-End Tax Prep Loans", "New Year Financial Wellness", "Spring Mortgage Season",
  "Small Business Lending Week", "Premium Card Upgrade", "Money Market Momentum", "Green Auto EV Loans", "Home Improvement Loans",
  "Digital Banking Adoption", "Overdraft Protection Plus", "Savings Goal Tracker", "Joint Account Families", "Senior CD Ladder",
  "Grad Starter Accounts", "Travel Rewards Card", "Local Business Spotlight", "Community Reinvestment", "Veteran Banking Package",
  "Teacher Appreciation Banking", "Healthcare Professional Loans", "Tech Worker Mortgage", "Remote Worker Banking", "Zelle Adoption Push",
  "Card Rewards Redemption", "Branch Grand Opening Tour", "Financial Literacy Month", "Rate Lock Window", "Portfolio Review Season",
];

interface Cmp {
  key: string; title: string; name: string; initiative: string; productCd: string; productId: string;
  scope: string; start: Date; end: Date; budget: number; platform: string; format: string;
  owner: string; valueUsd: number; sourceCampaignId: string;
}
const PAID_PLATFORMS = PLATFORMS.filter((p) => ["Google Ads", "Meta Ads", "LinkedIn Ads", "TikTok Ads", "The Trade Desk", "YouTube Ads"].includes(p.platform));
const campaigns: Cmp[] = CAMPAIGN_TITLES.map((title, i) => {
  const product = weighted(PRODUCTS.map((p) => [p, p.weight] as [typeof p, number]));
  const platformCfg = PAID_PLATFORMS[i % PAID_PLATFORMS.length];
  const format = weighted(Object.entries(FORMATS).map(([f, w]) => [f, w] as [string, number]));
  const start = addMonths(GLOBAL_START, ri(0, 14));
  const end = addDays(start, ri(60, 150));
  const key = `CMP-${1001 + i}`;
  return {
    key, title, name: `${slug(title)}-2024`,
    initiative: INITIATIVES[i % INITIATIVES.length],
    productCd: product.productId.replace("PRD-", "CD-"),
    productId: product.productId,
    scope: chance(0.4) ? "National" : "Regional",
    start, end: end > GLOBAL_END ? GLOBAL_END : end,
    budget: ri(60, 420) * 1000,
    platform: platformCfg.platform, format,
    owner: pick(OWNERS), valueUsd: product.estimatedValueUsd,
    sourceCampaignId: `${slug(platformCfg.platform).slice(0, 3)}-${hashToken(key)}`,
  };
});

// offline assignments (by campaign index)
const dmCampaigns = campaigns.slice(0, 8);
const billboardCampaigns = campaigns.slice(8, 14);
const doohCampaigns = campaigns.slice(14, 18);
const tvCampaigns = campaigns.slice(18, 23);
const radioCampaigns = campaigns.slice(23, 26);
const callCampaigns = campaigns.slice(0, 10);
const branchCampaigns = campaigns.slice(26, 32);
const referralCampaigns = campaigns.slice(32, 37);
const emailParentCampaigns = campaigns.slice(37, 43);
const brandCampaigns = campaigns.slice(0, 11);
const experimentCampaigns = campaigns.slice(5, 17);

async function main() {
  console.log("Seeding gold_business (39 tables)...");

  // ---------- clean ----------
  const tables = [
    "sourceAcceptanceCheck", "salesTargetOverrideCandidate", "fxRate",
    "vendorMediaDaily", "ecomOrdersMonthly", "financeReconciliationMonthly", "campaignAttributionCoverage",
    "brandSurveyWave", "offlineActivityMonthly", "directMailPerformanceMonthly", "salesTargetAttainmentMonthly",
    "relationshipValueMonthly", "newFundedCustomersMonthly", "bankingFundedAccountsMonthly", "emailEngagementDaily", "websiteEngagementDaily",
    "submissionFunnelMart", "paidReachWindow", "paidMediaDaily", "experimentVariantMart",
    "webExperimentVariant", "vendorCampaign", "socialCampaign", "programmaticCreative", "paidSourceCampaign",
    "paidAd", "emailCampaign", "ecomProduct", "experimentVariantDim", "demoCustomer", "zipGeography",
    "customer", "dateDim", "campaign", "branch", "market", "region", "product", "customerSegment",
  ];
  for (const t of tables) {
    await (db as any)[t].deleteMany();
  }

  // ---------- reference / dims ----------
  await db.region.createMany({ data: REGIONS.map((r) => ({ regionId: r.regionId, regionName: r.regionName, regionDescription: r.regionDescription, isSynthetic: false, recordOrigin: "conformed_master" })) });

  await db.market.createMany({
    data: MARKETS.map((m) => ({
      marketId: m.marketId, marketDisplayName: m.marketDisplayName, stateAbbr: m.stateAbbr, salesRegion: m.salesRegion,
      marketTier: m.marketTier, recordOrigin: "conformed_master", regionId: m.regionId, primaryCity: m.primaryCity, isSynthetic: false,
    })),
  });

  await db.branch.createMany({
    data: MARKETS.flatMap((m, mi) =>
      Array.from({ length: 3 }, (_, bi) => ({
        branchCode: `BR-${m.stateAbbr}${mi + 1}${bi + 1}`,
        branchName: `${m.primaryCity} ${["Downtown", "Westside", "Riverside"][bi]} Branch`,
        marketCode: m.marketId, marketName: m.marketDisplayName, stateCode: m.stateAbbr,
        branchType: pick(["Full Service", "Financial Center", "In-Store"]),
        openStatus: mi === 8 && bi === 2 ? "Closed" : "Open",
        latitude: round4(25 + rand0() * 20), longitude: round4(-120 + rand0() * 40),
        regionId: m.regionId, isSynthetic: false,
      }))
    ),
  });
  function rand0() { return rr(0, 1); }

  await db.customerSegment.createMany({
    data: SEGMENTS.map((s) => ({
      segmentId: s.segmentId, segment: s.segment, segmentGroup: s.segmentGroup, segmentDescription: s.segmentDescription,
      suggestedMessageTheme: s.suggestedMessageTheme, isSynthetic: false, recordOrigin: "gold_segment_master",
    })),
  });

  await db.product.createMany({
    data: PRODUCTS.map((p) => ({
      productId: p.productId, productName: p.productName, productFamily: p.productFamily, productType: p.productType,
      primarySuccessEvent: p.primarySuccessEvent, unitEconomicsNote: `Avg balance $${p.avgBalance.toLocaleString()} · spread ${(p.spreadApr * 100).toFixed(2)}% APR · fee $${p.monthlyFee}/mo`,
      productCd: `CD-${p.productId.slice(4)}`, prodNm: p.productName.toUpperCase(), isActive: true,
      effectiveDate: d("2023-12-01"), productCategory: p.productCategory, estimatedValueUsd: p.estimatedValueUsd,
      estimatedValueCurrency: "USD", estimatedValuePeriodMonths: 36, estimatedValueBasis: "36-month contribution model", isSynthetic: false,
    })),
  });

  // zip geography
  const zips: { zipCode: number; city: string; stateAbbr: string; marketId: string; marketName: string; regionId: string; region: string; marketTier: string; zip3: number; isSynthetic: boolean; recordOrigin: string; geographyNote: string | null }[] = [];
  MARKETS.forEach((m, mi) => {
    const suburbs = ["Riverside", "Northgate", "Lakeview", "Highland", "Midtown", "Eastgate"];
    for (let z = 0; z < 10; z++) {
      const base = 10000 + mi * 9000 + z * 37;
      zips.push({
        zipCode: base, city: z === 0 ? m.primaryCity : suburbs[z % suburbs.length], stateAbbr: m.stateAbbr,
        marketId: m.marketId, marketName: m.marketDisplayName, regionId: m.regionId,
        region: REGIONS.find((r) => r.regionId === m.regionId)!.regionName, marketTier: m.marketTier,
        zip3: Math.floor(base / 100), isSynthetic: false, recordOrigin: "usps_zip_master",
        geographyNote: z === 9 ? "Partial-coverage ZIP shared with adjacent market" : null,
      });
    }
  });
  await db.zipGeography.createMany({ data: zips });

  // date dim
  const HOLIDAYS: Record<string, string> = {
    "2024-01-01": "New Year's Day", "2024-01-15": "Martin Luther King Jr. Day", "2024-02-19": "Presidents' Day",
    "2024-05-27": "Memorial Day", "2024-06-19": "Juneteenth", "2024-07-04": "Independence Day",
    "2024-09-02": "Labor Day", "2024-10-14": "Columbus Day", "2024-11-11": "Veterans Day", "2024-11-28": "Thanksgiving",
    "2024-12-25": "Christmas Day", "2025-01-01": "New Year's Day", "2025-01-20": "Martin Luther King Jr. Day",
    "2025-02-17": "Presidents' Day", "2025-05-26": "Memorial Day", "2025-06-19": "Juneteenth",
  };
  await db.dateDim.createMany({
    data: DATES.map((dt) => {
      const dow = dt.getUTCDay();
      const iso = dt.toISOString().slice(0, 10);
      return {
        calendarDate: dt, calendarYear: dt.getUTCFullYear(), calendarQuarter: Math.floor(dt.getUTCMonth() / 3) + 1,
        monthStart: startOfMonth(dt), weekStart: addDays(dt, -dow), isWeekend: dow === 0 || dow === 6,
        holidayName: HOLIDAYS[iso] ?? null, isBankHoliday: HOLIDAYS[iso] !== undefined,
      };
    }),
  });

  // campaigns
  await db.campaign.createMany({
    data: campaigns.map((c) => ({
      campaignKey: c.key, campaignTitle: c.title, initiativeType: c.initiative, productCd: c.productCd,
      marketScope: c.scope, planCurrency: "USD", startDt: c.start, endDt: c.end, approvalStatus: "Approved",
      businessOwner: c.owner, campaignNotes: `${c.initiative} flight for ${c.title}.`,
      productId: c.productId, productCategory: PRODUCTS.find((p) => p.productId === c.productId)!.productCategory,
      estimatedValueUsd: c.valueUsd, plannedBudgetNew: c.budget, campaignName: c.name,
      campaignStartDate: c.start, campaignEndDate: c.end,
    })),
  });

  // ---------- paid media daily (core digital fact-ish mart) ----------
  interface PaidRow { campaignKey: string; reportDate: Date; sourceCampaignId: string; platform: string; format: string; currency: string; packVersion: string; activeAds: number; impressions: number; linkClicks: number; responseStarts: number; reportedResponseSubmissions: number; spendUsd: number; linkClickRate: number; campaignName: string }
  const paidRows: PaidRow[] = [];
  const campaignSpend = new Map<string, number>();
  const campaignSubmissions = new Map<string, number>();
  const campaignPlatformImpressions = new Map<string, number>();
  for (const c of campaigns) {
    const pcfg = PAID_PLATFORMS.find((p) => p.platform === c.platform)!;
    const days = eachDate(c.start, c.end).filter((_, i) => i % 2 === 0 || chance(0.3)); // ~60% of days
    let spend = 0; let subs = 0; let imps = 0;
    for (const day of days) {
      // target daily spend directly, derive clicks/impressions from platform economics
      const spendDay = ri(700, 2600);
      const clicks = Math.max(6, Math.round((spendDay / pcfg.cpc) * rr(0.8, 1.2)));
      const impsDay = Math.max(clicks + 50, Math.round(clicks / (pcfg.ctr * rr(0.7, 1.4))));
      const submissions = Math.max(0, Math.round(clicks * rr(0.006, 0.018)));
      const starts = Math.round(submissions / rr(0.3, 0.55));
      paidRows.push({
        campaignKey: c.key, reportDate: day, sourceCampaignId: c.sourceCampaignId, platform: c.platform,
        format: c.format, currency: "USD", packVersion: "v2.1.0", activeAds: ri(2, 7),
        impressions: impsDay, linkClicks: clicks, responseStarts: starts,
        reportedResponseSubmissions: submissions, spendUsd: round2(spendDay),
        linkClickRate: round4(clicks / impsDay), campaignName: c.title,
      });
      spend += spendDay; subs += submissions; imps += impsDay;
    }
    campaignSpend.set(c.key, round2(spend));
    campaignSubmissions.set(c.key, subs);
    campaignPlatformImpressions.set(c.key, imps);
  }
  for (let i = 0; i < paidRows.length; i += 2000) await db.paidMediaDaily.createMany({ data: paidRows.slice(i, i + 2000) });
  console.log(`  paid_media_daily: ${paidRows.length}`);

  // ---------- reach windows ----------
  const reachRows: { campaignKey: string; reachScope: string; platform: string; sourceCampaignId: string; format: string; adId: string; windowType: string; windowStart: Date; windowEnd: Date; uniqueReach: number; impressions: number; reachMethod: string; dataMode: string; packVersion: string; campaignName: string }[] = [];
  for (const c of campaigns) {
    const totalImps = campaignPlatformImpressions.get(c.key)!;
    for (const wt of ["7-day", "28-day"]) {
      reachRows.push({
        campaignKey: c.key, reachScope: "NATIONAL", platform: c.platform, sourceCampaignId: c.sourceCampaignId,
        format: c.format, adId: `${c.key}-ROLLUP`, windowType: wt,
        windowStart: wt === "7-day" ? addDays(c.end, -7) : addDays(c.end, -28), windowEnd: c.end,
        uniqueReach: Math.round(totalImps * (wt === "7-day" ? rr(0.05, 0.12) : rr(0.16, 0.32))),
        impressions: totalImps, reachMethod: "platform_reported_unique_users", dataMode: "SYNTHETIC",
        packVersion: "v2.1.0", campaignName: c.title,
      });
    }
  }
  await db.paidReachWindow.createMany({ data: reachRows });

  // ---------- submission funnel mart ----------
  interface FunnelRow { campaignKey: string; submissionMonth: Date; sourceCampaignId: string; platform: string; format: string; packVersion: string; submissions: number; duplicateSubmissions: number; eligibleSubmissions: number; submissionsWithoutCrmMatch: number; submissionsWithLeads: number; submissionsWithQualifiedLeads: number; submissionsWithApplications: number; submissionsWithApprovedApplications: number; submissionsWithOpenedAccounts: number; submissionsWithFundedAccounts: number; leadRate: number; applicationRate: number; fundedAccountRate: number; campaignName: string }
  const funnelRows: FunnelRow[] = [];
  const campaignFunded = new Map<string, number>();
  for (const c of campaigns) {
    const product = PRODUCTS.find((p) => p.productId === c.productId)!;
    const months = MONTHS.filter((m) => m >= startOfMonth(c.start) && m <= startOfMonth(c.end));
    const total = Math.round((campaignSubmissions.get(c.key) || 0) * rr(0.9, 1.05));
    let fundedTotal = 0;
    const perMonth = Math.max(6, Math.round(total / Math.max(1, months.length)));
    for (const m of months) {
      const subs = ri(Math.round(perMonth * 0.7), Math.round(perMonth * 1.3));
      const dupes = Math.round(subs * rr(0.02, 0.05));
      const eligible = subs - dupes;
      const noCrm = Math.round(eligible * rr(0.0, 0.03));
      const leads = Math.round((eligible - noCrm) * rr(0.62, 0.78));
      const qualified = Math.round(leads * rr(0.55, 0.72));
      const apps = Math.round(qualified * product.appRate * rr(0.9, 1.1));
      const approved = Math.round(apps * rr(0.76, 0.88));
      const opened = Math.round(approved * rr(0.86, 0.95));
      const funded = Math.round(opened * product.fundedRate * rr(0.9, 1.08));
      funnelRows.push({
        campaignKey: c.key, submissionMonth: m, sourceCampaignId: c.sourceCampaignId, platform: c.platform,
        format: c.format, packVersion: "v2.1.0", submissions: subs, duplicateSubmissions: dupes,
        eligibleSubmissions: eligible, submissionsWithoutCrmMatch: noCrm, submissionsWithLeads: leads,
        submissionsWithQualifiedLeads: qualified, submissionsWithApplications: apps,
        submissionsWithApprovedApplications: approved, submissionsWithOpenedAccounts: opened,
        submissionsWithFundedAccounts: funded, leadRate: round4(leads / subs), applicationRate: round4(apps / subs),
        fundedAccountRate: round4(funded / subs), campaignName: c.title,
      });
      fundedTotal += funded;
    }
    campaignFunded.set(c.key, fundedTotal);
  }
  // unattributed cross-channel rows
  for (const m of MONTHS) {
    const subs = ri(120, 260);
    const dupes = Math.round(subs * 0.03);
    const eligible = subs - dupes;
    const leads = Math.round(eligible * 0.55);
    const qualified = Math.round(leads * 0.5);
    const apps = Math.round(qualified * 0.5);
    const approved = Math.round(apps * 0.8);
    const opened = Math.round(approved * 0.9);
    const funded = Math.round(opened * 0.8);
    funnelRows.push({
      campaignKey: "UNATTRIBUTED", submissionMonth: m, sourceCampaignId: "n/a", platform: "Cross-Channel",
      format: "Mixed", packVersion: "v2.1.0", submissions: subs, duplicateSubmissions: dupes, eligibleSubmissions: eligible,
      submissionsWithoutCrmMatch: 0, submissionsWithLeads: leads, submissionsWithQualifiedLeads: qualified,
      submissionsWithApplications: apps, submissionsWithApprovedApplications: approved,
      submissionsWithOpenedAccounts: opened, submissionsWithFundedAccounts: funded,
      leadRate: round4(leads / subs), applicationRate: round4(apps / subs), fundedAccountRate: round4(funded / subs),
      campaignName: "Unattributed",
    });
  }
  for (let i = 0; i < funnelRows.length; i += 2000) await db.submissionFunnelMart.createMany({ data: funnelRows.slice(i, i + 2000) });
  console.log(`  submission_funnel: ${funnelRows.length}`);

  // ---------- website engagement daily ----------
  interface WebRow { sessionDate: Date; landingPagePath: string; deviceCategory: string; mappingSourceCampaignId: string | null; resolvedCampaignKey: string | null; campaignResolutionStatus: string; sessions: number; sessionsWithEngagementFlag: number; engagedSessions: number; sessionsWithApplicationSubmit: number; engagedSessionRate: number; webApplicationSubmitRate: number }
  const webRows: WebRow[] = [];
  const DEVICES = ["mobile", "desktop", "tablet"];
  for (const day of DATES) {
    for (const lp of LANDING_PAGES) {
      for (const dev of DEVICES) {
        if (!chance(0.55)) continue; // sparse
        const sessions = ri(3, 34);
        const engaged = Math.round(sessions * rr(0.48, 0.74));
        const submits = Math.round(sessions * rr(0.004, 0.026));
        const attributed = chance(0.55);
        const c = attributed ? pick(campaigns) : null;
        webRows.push({
          sessionDate: day, landingPagePath: lp, deviceCategory: dev,
          mappingSourceCampaignId: c ? c.sourceCampaignId : null,
          resolvedCampaignKey: c ? (chance(0.9) ? c.key : null) : null,
          campaignResolutionStatus: !c ? "Unattributed" : chance(0.9) ? "Resolved" : "Pending",
          sessions, sessionsWithEngagementFlag: engaged, engagedSessions: engaged,
          sessionsWithApplicationSubmit: submits, engagedSessionRate: round4(engaged / sessions),
          webApplicationSubmitRate: round4(submits / sessions),
        });
      }
    }
  }
  for (let i = 0; i < webRows.length; i += 2000) await db.websiteEngagementDaily.createMany({ data: webRows.slice(i, i + 2000) });
  console.log(`  website_engagement_daily: ${webRows.length}`);

  // ---------- email ----------
  interface EmailDimRow { mappingSourceSystem: string; campaignMatchToken: string; campaignid: string; campaignlabel: string; subjectLine: string; sendDate: Date; audienceCount: number; productLine: string; segmentFilter: string; fromName: string; journeyStatus: string; unsubscribeHandling: string; productId: string; productCategory: string; estimatedValueUsd: number; mappingSourceCampaignId: string; resolvedCampaignKey: string | null; proposedCampaignKey: string | null; campaignResolutionStatus: string }
  const emailDims: EmailDimRow[] = [];
  const emailMarts: { cmpgnId: string; sendDt: Date; resolvedCampaignKey: string | null; campaignResolutionStatus: string; sent: number; delivered: number; uniqueOpens: number; uniqueClicks: number; hardSoftBounces: number; optOuts: number; deliveryRate: number; bounceRate: number; emailClickRate: number; optOutRate: number }[] = [];
  emailParentCampaigns.forEach((c, pi) => {
    const product = PRODUCTS.find((p) => p.productId === c.productId)!;
    for (const m of MONTHS) {
      const campaignid = `EC-${String(pi + 1).padStart(3, "0")}-${monthKey(m)}`;
      const audience = ri(9000, 26000);
      const resolved = chance(0.88);
      const status = resolved ? "Resolved" : chance(0.5) ? "Pending" : "Proposed";
      const sendDate = addDays(m, ri(2, 24));
      emailDims.push({
        mappingSourceSystem: "salesforce_marketing_cloud", campaignMatchToken: `${slug(c.title)}-${monthKey(m)}`,
        campaignid, campaignlabel: `${c.title} — ${monthKey(m)} Send`,
        subjectLine: pick([`${product.productName}: ${pick(["Rates just got better", "Your goals, accelerated", "A smarter way to bank", "Limited-time offer inside"])}`,
          `Open your ${product.productName} today`, `${pick(["Spring", "Summer", "Fall", "Winter"])} offer: ${product.productName}`]),
        sendDate, audienceCount: audience, productLine: product.productFamily,
        segmentFilter: pick(SEGMENTS).segment, fromName: "myhonda Banking",
        journeyStatus: pick(["Nurture", "Promotional", "Triggered", "Onboarding"]),
        unsubscribeHandling: "One-click suppression list sync", productId: product.productId,
        productCategory: product.productCategory, estimatedValueUsd: product.estimatedValueUsd,
        mappingSourceCampaignId: c.sourceCampaignId,
        resolvedCampaignKey: resolved ? c.key : null,
        proposedCampaignKey: resolved ? null : c.key, campaignResolutionStatus: status,
      });
      const delivered = Math.round(audience * rr(0.955, 0.985));
      const opens = Math.round(delivered * rr(0.24, 0.46));
      const clicks = Math.round(opens * rr(0.09, 0.19));
      const bounces = audience - delivered;
      const optOuts = Math.round(delivered * rr(0.0015, 0.006));
      emailMarts.push({
        cmpgnId: campaignid, sendDt: sendDate, resolvedCampaignKey: resolved ? c.key : null,
        campaignResolutionStatus: status, sent: audience, delivered, uniqueOpens: opens, uniqueClicks: clicks,
        hardSoftBounces: bounces, optOuts, deliveryRate: round4(delivered / audience), bounceRate: round4(bounces / audience),
        emailClickRate: round4(clicks / delivered), optOutRate: round4(optOuts / delivered),
      });
    }
  });
  await db.emailCampaign.createMany({ data: emailDims });
  await db.emailEngagementDaily.createMany({ data: emailMarts });
  console.log(`  email dims: ${emailDims.length}, mart: ${emailMarts.length}`);

  // ---------- new funded customers monthly ----------
  const fundedAgg = new Map<string, { acquisitionMonth: Date; productId: string; marketId: string; segmentId: string; resolvedCampaignKey: string | null; campaignResolutionStatus: string; newFundedCustomers: number }>();
  for (const c of campaigns) {
    const product = PRODUCTS.find((p) => p.productId === c.productId)!;
    const months = MONTHS.filter((m) => m >= startOfMonth(c.start) && m <= startOfMonth(addMonths(c.end, 1)));
    let remaining = campaignFunded.get(c.key) || 0;
    for (const m of months) {
      const take = Math.min(remaining, Math.max(1, Math.round((campaignFunded.get(c.key) || 0) / months.length * rr(0.6, 1.4))));
      remaining -= take;
      const nMarkets = c.scope === "National" ? ri(4, 8) : ri(1, 3);
      const mk = [...MARKETS].sort(() => rand0() - 0.5).slice(0, nMarkets);
      const perMarket = Math.max(1, Math.floor(take / nMarkets));
      for (const market of mk) {
        const seg = weighted(SEGMENTS.map((s) => [s, s.weight] as [typeof s, number]));
        const n = market === mk[0] ? take - perMarket * (nMarkets - 1) : perMarket;
        if (n <= 0) continue;
        const key = `${monthKey(m)}|${product.productId}|${market.marketId}|${seg.segmentId}`;
        const cur = fundedAgg.get(key);
        if (cur) {
          cur.newFundedCustomers += n;
        } else {
          fundedAgg.set(key, {
            acquisitionMonth: m, productId: product.productId, marketId: market.marketId, segmentId: seg.segmentId,
            resolvedCampaignKey: c.key, campaignResolutionStatus: "Resolved", newFundedCustomers: n,
          });
        }
      }
    }
  }
  const fundedRows = [...fundedAgg.values()];
  for (let i = 0; i < fundedRows.length; i += 2000) await db.newFundedCustomersMonthly.createMany({ data: fundedRows.slice(i, i + 2000) });
  console.log(`  new_funded_customers: ${fundedRows.length}`);

  // ---------- banking funded accounts monthly (product x market, no campaign) ----------
  const bankingRows: { openingMonth: Date; productId: string; marketId: string; openedAccounts: number; fundedAccounts: number }[] = [];
  for (const m of MONTHS) {
    for (const p of PRODUCTS) {
      for (const mk of MARKETS) {
        if (!chance(0.5)) continue;
        const opened = ri(2, 22);
        bankingRows.push({ openingMonth: m, productId: p.productId, marketId: mk.marketId, openedAccounts: opened, fundedAccounts: Math.round(opened * rr(0.62, 0.82)) });
      }
    }
  }
  await db.bankingFundedAccountsMonthly.createMany({ data: bankingRows });

  // ---------- relationship value monthly ----------
  const relRows: { campaignKey: string; valueMonth: Date; productId: string; marketId: string; valueStatus: string; packVersion: string; observedAccounts: number; netInterestIncomeUsd: number; netRelationshipContributionUsd: number; campaignName: string }[] = [];
  for (const c of campaigns) {
    const product = PRODUCTS.find((p) => p.productId === c.productId)!;
    const months = MONTHS.filter((m) => m >= startOfMonth(c.start) && m <= startOfMonth(addMonths(c.end, 4)));
    const funded = campaignFunded.get(c.key) || 0;
    const relCeiling = Math.max(10, Math.round(funded * rr(1.5, 2.2))); // household/cross-sell expansion
    let observed = Math.max(4, Math.round(relCeiling * 0.45));
    const monthlyInterestPerAcct = (product.avgBalance * product.spreadApr * 0.85) / 12 + product.monthlyFee;
    const marginMult = rr(2.2, 3.8);
    for (const m of months) {
      observed = Math.min(relCeiling, Math.round(observed * rr(1.08, 1.3)));
      const interest = round2(observed * monthlyInterestPerAcct * rr(0.85, 1.15));
      const contribution = round2(interest * marginMult - observed * product.servicingCost * rr(0.6, 0.9));
      const market = pick(MARKETS);
      relRows.push({
        campaignKey: c.key, valueMonth: m, productId: product.productId, marketId: market.marketId,
        valueStatus: "OBSERVED", packVersion: "v2.1.0", observedAccounts: observed,
        netInterestIncomeUsd: interest, netRelationshipContributionUsd: contribution, campaignName: c.title,
      });
    }
  }
  for (let i = 0; i < relRows.length; i += 2000) await db.relationshipValueMonthly.createMany({ data: relRows.slice(i, i + 2000) });
  console.log(`  relationship_value: ${relRows.length}`);

  // ---------- sales target attainment ----------
  const targetRows: { targetMonth: Date; productId: string; marketId: string; targetFundedAccounts: number; targetContributionUsd: number; planVersion: string; openedAccounts: number; fundedAccounts: number; fundedAccountGap: number; fundedAccountAttainment: number }[] = [];
  const actualByMonthProduct = new Map<string, number>();
  for (const r of fundedRows) {
    const k = `${monthKey(r.acquisitionMonth)}|${r.productId}`;
    actualByMonthProduct.set(k, (actualByMonthProduct.get(k) ?? 0) + r.newFundedCustomers);
  }
  for (const m of MONTHS) {
    const planVersion = m.getUTCFullYear() === 2024 ? "PLAN-2024.v3" : "PLAN-2025.v1";
    for (const p of PRODUCTS) {
      for (const mk of MARKETS) {
        if (!chance(0.45)) continue;
        const actual = Math.round((actualByMonthProduct.get(`${monthKey(m)}|${p.productId}`) ?? 20) * rr(0.15, 0.4));
        const target = Math.max(2, Math.round(actual * rr(0.82, 1.22)));
        const opened = Math.round(actual * rr(1.1, 1.35));
        targetRows.push({
          targetMonth: m, productId: p.productId, marketId: mk.marketId, targetFundedAccounts: target,
          targetContributionUsd: round2(target * p.estimatedValueUsd / 36 * rr(0.9, 1.1)),
          planVersion, openedAccounts: opened, fundedAccounts: actual,
          fundedAccountGap: actual - target, fundedAccountAttainment: round4(actual / target),
        });
      }
    }
  }
  await db.salesTargetAttainmentMonthly.createMany({ data: targetRows });
  console.log(`  sales_target_attainment: ${targetRows.length}`);

  // ---------- direct mail performance ----------
  const dmRows: { mailMonth: Date; mappingSourceCampaignId: string; resolvedCampaignKey: string | null; campaignResolutionStatus: string; addrMarket: string; mailJobs: number; deliveredJobs: number; deliveredJobsWithResponse: number; deliveredJobsWithQrScan: number; linkedResponseEvents: number; postageUsd: number; deliveredJobResponseRate: number; deliveredJobQrScanRate: number }[] = [];
  for (const c of dmCampaigns) {
    const months = MONTHS.filter((m) => m >= startOfMonth(c.start) && m <= startOfMonth(c.end));
    for (const m of months) {
      const nMarkets = ri(1, 3);
      const mk = [...MARKETS].sort(() => rand0() - 0.5).slice(0, nMarkets);
      for (const market of mk) {
        const jobs = ri(2, 6);
        const delivered = Math.round(jobs * ri(180, 520));
        const withResponse = Math.round(delivered * rr(0.018, 0.062));
        const withQr = Math.round(delivered * rr(0.03, 0.11));
        const resolved = chance(0.9);
        dmRows.push({
          mailMonth: m, mappingSourceCampaignId: c.sourceCampaignId,
          resolvedCampaignKey: resolved ? c.key : null,
          campaignResolutionStatus: resolved ? "Resolved" : "Pending",
          addrMarket: market.marketId, mailJobs: jobs, deliveredJobs: delivered,
          deliveredJobsWithResponse: withResponse, deliveredJobsWithQrScan: withQr,
          linkedResponseEvents: Math.round(withResponse * rr(0.9, 1.2)),
          postageUsd: round2(delivered * rr(0.42, 0.68)),
          deliveredJobResponseRate: round4(withResponse / delivered),
          deliveredJobQrScanRate: round4(withQr / delivered),
        });
      }
    }
  }
  await db.directMailPerformanceMonthly.createMany({ data: dmRows });

  // ---------- offline activity monthly (EAV) ----------
  interface OfflineSpec { channel: string; campaigns: typeof campaigns; metrics: [string, number, number][] }
  const offlineSpecs: OfflineSpec[] = [
    { channel: "Billboard", campaigns: billboardCampaigns, metrics: [["impressions", 40000, 320000], ["panels_booked", 3, 22]] },
    { channel: "DOOH", campaigns: doohCampaigns, metrics: [["plays", 8000, 60000], ["estimated_audience", 5000, 42000]] },
    { channel: "Broadcast TV", campaigns: tvCampaigns, metrics: [["spots_aired", 25, 160], ["estimated_reach", 60000, 480000]] },
    { channel: "Radio", campaigns: radioCampaigns, metrics: [["spots_aired", 40, 220]] },
    { channel: "Call Center", campaigns: callCampaigns, metrics: [["calls", 400, 1900], ["calls_connected", 260, 1400], ["calls_converted", 18, 120]] },
    { channel: "Branch Event", campaigns: branchCampaigns, metrics: [["events_held", 1, 4], ["registrations", 60, 420], ["attendees", 40, 320]] },
    { channel: "Referral", campaigns: referralCampaigns, metrics: [["referrals_completed", 30, 210], ["referrals_pending", 8, 60]] },
  ];
  const offlineRows: { observationMonth: Date; sourceChannel: string; mappingSourceCampaignId: string; resolvedCampaignKey: string | null; campaignResolutionStatus: string; geographySourceValue: string; metric: string; metricValue: number }[] = [];
  for (const spec of offlineSpecs) {
    for (const c of spec.campaigns) {
      const months = MONTHS.filter((m) => m >= startOfMonth(c.start) && m <= startOfMonth(c.end));
      for (const m of months) {
        for (const [metric, lo, hi] of spec.metrics) {
          const resolved = chance(0.92);
          offlineRows.push({
            observationMonth: m, sourceChannel: spec.channel, mappingSourceCampaignId: c.sourceCampaignId,
            resolvedCampaignKey: resolved ? c.key : null, campaignResolutionStatus: resolved ? "Resolved" : "Pending",
            geographySourceValue: chance(0.3) ? "National" : pick(MARKETS).marketId,
            metric, metricValue: ri(lo, hi),
          });
        }
      }
    }
  }
  await db.offlineActivityMonthly.createMany({ data: offlineRows });
  console.log(`  offline_activity: ${offlineRows.length}`);

  // ---------- brand survey waves ----------
  const brandRows: { surveyWaveId: string; surveyDate: Date; marketCode: string; campaignRef: string; resolvedCampaignKey: string | null; campaignResolutionStatus: string; measurementWave: string; sampleSize: number; brandAwarenessPct: number; considerationPct: number; messageRecallPct: number; collectionMethod: string; sourceNote: string | null }[] = [];
  let waveN = 1;
  for (const c of brandCampaigns) {
    const mk = [...MARKETS].sort(() => rand0() - 0.5).slice(0, ri(2, 3));
    for (const market of mk) {
      const preAware = rr(0.18, 0.42);
      const waves: [string, number][] = [["Pre-Wave", 0], ["Mid-Wave", 1], ["Post-Wave", 2]];
      for (const [wave, idx] of waves) {
        if (wave === "Mid-Wave" && !chance(0.4)) continue;
        if (wave === "Post-Wave" && c.key === "CMP-1001" && market === mk[0]) continue; // one campaign missing post wave
        const lift = idx === 0 ? 0 : idx === 1 ? rr(0.01, 0.045) : rr(0.025, 0.095);
        brandRows.push({
          surveyWaveId: `SW-${String(waveN++).padStart(5, "0")}`,
          surveyDate: addDays(c.start, idx === 0 ? ri(-21, -1) : idx === 1 ? ri(30, 60) : ri(75, 130)),
          marketCode: market.marketId, campaignRef: c.sourceCampaignId,
          resolvedCampaignKey: c.key, campaignResolutionStatus: "Resolved",
          measurementWave: wave, sampleSize: ri(380, 920),
          brandAwarenessPct: round4(Math.min(0.85, preAware + lift)),
          considerationPct: round4(Math.min(0.7, preAware * rr(0.5, 0.7) + lift * 0.7)),
          messageRecallPct: round4(Math.min(0.8, preAware * rr(0.6, 0.85) + lift * 0.9)),
          collectionMethod: pick(["Online panel", "RDD phone survey", "In-branch intercept"]),
          sourceNote: wave === "Post-Wave" ? "Post-flight wave with exposed/unexposed split" : null,
        });
      }
    }
  }
  await db.brandSurveyWave.createMany({ data: brandRows });

  // ---------- attribution coverage ----------
  const coverageRows: { reportMonth: Date; platform: string; currency: string; campaignResolutionStatus: string; sourceRowCount: number; distinctSourceCampaigns: number; spendAmount: number }[] = [];
  const coveragePlatforms = [...PAID_PLATFORMS.map((p) => p.platform), "SFMC Email", "Organic Social"];
  for (const m of MONTHS) {
    for (const plat of coveragePlatforms) {
      const roll = rand0();
      const statuses: string[] = roll < 0.82 ? ["Resolved"] : roll < 0.93 ? ["Resolved", "Pending"] : ["Resolved", "Pending", "Unresolved"];
      for (const status of statuses) {
        const isPaid = PAID_PLATFORMS.some((p) => p.platform === plat);
        coverageRows.push({
          reportMonth: m, platform: plat, currency: "USD", campaignResolutionStatus: status,
          sourceRowCount: ri(400, 5200), distinctSourceCampaigns: ri(3, 18),
          spendAmount: isPaid ? round2(rr(20000, 95000) * (status === "Resolved" ? 1 : 0.15)) : 0,
        });
      }
    }
  }
  await db.campaignAttributionCoverage.createMany({ data: coverageRows });

  // ---------- finance reconciliation ----------
  const reconRows: { spendMonth: Date; currency: string; reconciliationStatus: string; financeLinks: number; invoiceNetUsd: number; glNetUsd: number; invoiceMinusGlUsd: number }[] = [];
  const monthlyDigitalSpend = new Map<string, number>();
  for (const r of paidRows) {
    const k = monthKey(r.reportDate);
    monthlyDigitalSpend.set(k, (monthlyDigitalSpend.get(k) ?? 0) + r.spendUsd);
  }
  for (const m of MONTHS) {
    const spend = monthlyDigitalSpend.get(monthKey(m)) ?? 300000;
    const statuses: [string, number][] = [["Matched", 0.72], ["Within Tolerance", 0.14], ["Pending Review", 0.09], ["Variance Escalated", 0.05]];
    for (const [status, share] of statuses) {
      const invoice = round2(spend * share * rr(0.97, 1.03));
      const gl = round2(invoice * (status === "Matched" ? 1 : status === "Within Tolerance" ? rr(0.99, 1.01) : rr(0.94, 1.06)));
      reconRows.push({
        spendMonth: m, currency: "USD", reconciliationStatus: status,
        financeLinks: Math.round(ri(20, 90) * share + 4), invoiceNetUsd: invoice, glNetUsd: gl,
        invoiceMinusGlUsd: round2(invoice - gl),
      });
    }
  }
  await db.financeReconciliationMonthly.createMany({ data: reconRows });

  // ---------- vendor media daily ----------
  const vendorRows: { resolvedCampaignKey: string | null; sourceTable: string; platform: string; reportDate: Date; reportEndDate: Date; sourceCampaignId: string; campaignResolutionStatus: string; currency: string; clickEvent: string; conversionEvent: string; conversionValueEvent: string; sourceRowCount: number; reportedImpressions: number; reportedClicks: number; spendAmount: number; reportedConversions: number; reportedConversionValue: number; reportedClickRate: number; costPerReportedClick: number; costPerThousandImpressions: number; campaignName: string }[] = [];
  const byCampaignWeek = new Map<string, { imps: number; clicks: number; spend: number; date: Date; platform: string }>();
  for (const r of paidRows) {
    const wk = `${r.campaignKey}|${r.reportDate.toISOString().slice(0, 10)}`;
    // aggregate weekly below instead: use ISO week bucket
  }
  const weekBucket = (dt: Date) => {
    const dow = dt.getUTCDay();
    return addDays(dt, -dow).toISOString().slice(0, 10);
  };
  const weekly = new Map<string, { imps: number; clicks: number; spend: number; week: string; platform: string; campaignKey: string; srcId: string; title: string }>();
  for (const r of paidRows) {
    const k = `${r.campaignKey}|${weekBucket(r.reportDate)}`;
    const cur = weekly.get(k) ?? { imps: 0, clicks: 0, spend: 0, week: weekBucket(r.reportDate), platform: r.platform, campaignKey: r.campaignKey, srcId: r.sourceCampaignId, title: r.campaignName };
    cur.imps += r.impressions; cur.clicks += r.linkClicks; cur.spend += r.spendUsd;
    weekly.set(k, cur);
  }
  for (const w of weekly.values()) {
    const pcfg = PAID_PLATFORMS.find((p) => p.platform === w.platform)!;
    const vImps = Math.round(w.imps * rr(0.985, 1.015));
    const vClicks = Math.round(w.clicks * rr(0.97, 1.03));
    const vSpend = round2(w.spend * rr(0.98, 1.02));
    vendorRows.push({
      resolvedCampaignKey: chance(0.94) ? w.campaignKey : null,
      sourceTable: pcfg.sourceTable, platform: w.platform,
      reportDate: d(w.week), reportEndDate: addDays(d(w.week), 6),
      sourceCampaignId: w.srcId, campaignResolutionStatus: chance(0.94) ? "Resolved" : "Pending",
      currency: "USD", clickEvent: pcfg.clickEvent, conversionEvent: "response_submission",
      conversionValueEvent: "qualified_application", sourceRowCount: ri(1, 4),
      reportedImpressions: vImps, reportedClicks: vClicks, spendAmount: vSpend,
      reportedConversions: round2(vClicks * rr(0.02, 0.06)), reportedConversionValue: round2(vClicks * rr(2, 9)),
      reportedClickRate: round4(vClicks / Math.max(1, vImps)),
      costPerReportedClick: round2(vSpend / Math.max(1, vClicks)),
      costPerThousandImpressions: round2((vSpend / Math.max(1, vImps)) * 1000), campaignName: w.title,
    });
  }
  for (let i = 0; i < vendorRows.length; i += 2000) await db.vendorMediaDaily.createMany({ data: vendorRows.slice(i, i + 2000) });
  console.log(`  vendor_media_daily: ${vendorRows.length}`);

  // ---------- ecom orders monthly ----------
  const ecomRows: { orderMonth: Date; currency: string; orderStatus: string; orders: number; orderTotalAmount: number; orderTaxAmount: number; orderShippingAmount: number }[] = [];
  for (const m of MONTHS) {
    const totalOrders = ri(140, 420);
    const statuses: [string, number][] = [["Completed", 0.64], ["In Transit", 0.12], ["Cancelled", 0.09], ["Returned", 0.05], ["Refunded", 0.04], ["Payment Pending", 0.06]];
    for (const [status, share] of statuses) {
      const orders = Math.round(totalOrders * share);
      const aov = rr(95, 210);
      const gross = round2(orders * aov);
      ecomRows.push({
        orderMonth: m, currency: "USD", orderStatus: status, orders,
        orderTotalAmount: gross, orderTaxAmount: round2(gross * rr(0.06, 0.09)),
        orderShippingAmount: round2(orders * rr(4.5, 9.5)),
      });
    }
  }
  await db.ecomOrdersMonthly.createMany({ data: ecomRows });

  // ---------- experiments ----------
  const EXP_NAMES: [string, string, string][] = [
    ["Checking Landing Page Hero Test", "A benefit-led hero with rate proof increases application starts vs the current generic hero.", "application_start_rate"],
    ["Savings Calculator Placement", "Embedding the savings calculator above the fold lifts qualified leads.", "qualified_lead_rate"],
    ["Card APR Transparency Test", "Showing APR range upfront filters unqualified traffic and raises funded rate.", "funded_account_rate"],
    ["Auto Loan Pre-Qual CTA Wording", "'See my rate' outperforms 'Get started' on pre-qual starts.", "prequal_start_rate"],
    ["Mortgage Form Length Test", "A two-step short form increases completed applications.", "application_completion_rate"],
    ["CD Ladder Educational Module", "Teaching CD ladders before the offer raises average deposit size.", "average_deposit_usd"],
    ["HELOC Home-Equity Slider", "An interactive equity slider increases HELOC inquiries.", "inquiry_rate"],
    ["Business Onboarding Checklist", "A visible onboarding checklist reduces abandoned business applications.", "application_completion_rate"],
    ["Wealth Advisory Social Proof", "Advisor credentials near the CTA lift consultation bookings.", "consultation_booking_rate"],
    ["Student Account Referral Prompt", "In-app referral prompts increase student account referrals.", "referral_rate"],
    ["Personal Loan Amount Presets", "Preset loan amounts reduce form abandonment.", "application_completion_rate"],
    ["Email Send-Time Optimization", "Tuesday 10am sends outperform Thursday afternoons on open-to-click.", "email_click_rate"],
  ];
  const dimExpRows: { experimentId: string; campaignKey: string; variantId: string; allocationFraction: number; primaryEvent: string; windowStart: Date; windowEnd: Date; dataMode: string; packVersion: string }[] = [];
  const martExpRows: { campaignKey: string; experimentId: string; variantId: string; allocationFraction: number; primaryEvent: string; windowStart: Date; windowEnd: Date; dataMode: string; packVersion: string; eligibleUnits: number; convertedUnits: number; primaryEventRate: number; campaignName: string }[] = [];
  const webExpRows: { mappingSourceSystem: string; campaignMatchToken: string; testKey: string; experimentName: string; cmpgnRef: string; hypothesisText: string; primaryMetric: string; variant: string; allocationPct: number; beginDate: Date; endDate: Date; status: string; ownerTeam: string; variantId: string; mappingSourceCampaignId: string; resolvedCampaignKey: string | null; proposedCampaignKey: string | null; campaignResolutionStatus: string }[] = [];
  experimentCampaigns.forEach((c, i) => {
    const [name, hypothesis, metric] = EXP_NAMES[i];
    const expId = `EXP-${String(i + 1).padStart(3, "0")}`;
    const wStart = addDays(c.start, ri(5, 20));
    const wEnd = addDays(wStart, ri(25, 45));
    const status = i === 11 ? "Running" : "Completed";
    const nVar = i % 3 === 0 ? 3 : 2;
    const variants: { id: string; label: string; alloc: number }[] = [{ id: `${expId}-V0`, label: "Control", alloc: nVar === 3 ? 40 : 50 }];
    if (nVar === 3) variants.push({ id: `${expId}-V1`, label: "Treatment A", alloc: 30 }, { id: `${expId}-V2`, label: "Treatment B", alloc: 30 });
    else variants.push({ id: `${expId}-V1`, label: "Treatment A", alloc: 50 });
    const baseRate = rr(0.025, 0.075);
    variants.forEach((v, vi) => {
      const eligible = ri(6000, 38000);
      const rate = vi === 0 ? baseRate : baseRate * rr(1.0, 1.42);
      const converted = Math.round(eligible * rate);
      dimExpRows.push({
        experimentId: expId, campaignKey: c.key, variantId: v.id, allocationFraction: v.alloc / 100,
        primaryEvent: metric, windowStart: wStart, windowEnd: wEnd, dataMode: "SYNTHETIC", packVersion: "v2.1.0",
      });
      martExpRows.push({
        campaignKey: c.key, experimentId: expId, variantId: v.id, allocationFraction: v.alloc / 100,
        primaryEvent: metric, windowStart: wStart, windowEnd: wEnd, dataMode: "SYNTHETIC", packVersion: "v2.1.0",
        eligibleUnits: eligible, convertedUnits: converted, primaryEventRate: round4(converted / eligible), campaignName: c.title,
      });
      webExpRows.push({
        mappingSourceSystem: "web_experimentation_platform", campaignMatchToken: `${slug(name)}`,
        testKey: expId, experimentName: name, cmpgnRef: c.sourceCampaignId, hypothesisText: hypothesis,
        primaryMetric: metric, variant: v.label, allocationPct: v.alloc, beginDate: wStart, endDate: wEnd,
        status, ownerTeam: pick(["Growth Pod A", "Deposits Growth", "Card Marketing", "Web Platform", "Lending Growth"]),
        variantId: v.id, mappingSourceCampaignId: c.sourceCampaignId,
        resolvedCampaignKey: c.key, proposedCampaignKey: null, campaignResolutionStatus: "Resolved",
      });
    });
  });
  await db.experimentVariantDim.createMany({ data: dimExpRows });
  await db.experimentVariantMart.createMany({ data: martExpRows });
  await db.webExperimentVariant.createMany({ data: webExpRows });

  // ---------- paid ads / source campaigns / creatives / social / vendor campaigns ----------
  const paidAdRows: { sourceCampaignId: string; adId: string; creativeId: string; creativeVersion: number; format: string; assetFamily: string; destinationType: string; formId: string; marketId: string; effectiveStart: Date; effectiveEnd: Date; dataMode: string; packVersion: string; platform: string; campaignKey: string; resolvedCampaignKey: string | null; campaignResolutionStatus: string }[] = [];
  for (const c of campaigns) {
    const nAds = ri(3, 8);
    for (let a = 1; a <= nAds; a++) {
      const resolved = chance(0.87);
      paidAdRows.push({
        sourceCampaignId: c.sourceCampaignId, adId: `${c.key}-AD${a}`, creativeId: `CR-${hashToken(c.key + a)}`,
        creativeVersion: ri(1, 4), format: c.format, assetFamily: pick(["Static", "Motion", "Rich Media"]),
        destinationType: chance(0.6) ? "Landing Page" : "Lead Form", formId: chance(0.4) ? `FORM-${hashToken(c.key + a * 3)}` : "n/a",
        marketId: pick(MARKETS).marketId, effectiveStart: c.start, effectiveEnd: c.end,
        dataMode: "SYNTHETIC", packVersion: "v2.1.0", platform: c.platform, campaignKey: c.key,
        resolvedCampaignKey: resolved ? c.key : null, campaignResolutionStatus: resolved ? "Resolved" : "Pending",
      });
    }
  }
  await db.paidAd.createMany({ data: paidAdRows });

  await db.paidSourceCampaign.createMany({
    data: campaigns.map((c) => ({
      mappingSourceSystem: slug(c.platform).replace(/-/g, "_") + "_ads", campaignMatchToken: c.name,
      sourceCampaignId: c.sourceCampaignId, campaignKey: c.key, platform: c.platform, productId: c.productId,
      objective: pick(["Conversions", "Lead Generation", "Awareness", "Traffic"]),
      flightStart: c.start, flightEnd: c.end, plannedBudgetUsd: c.budget, currency: "USD",
      dataMode: "SYNTHETIC", packVersion: "v2.1.0", mappingSourceCampaignId: c.sourceCampaignId,
      resolvedCampaignKey: chance(0.93) ? c.key : null, proposedCampaignKey: null,
      campaignResolutionStatus: "Resolved",
    })),
  });

  const creativeRows: { mappingSourceSystem: string; campaignMatchToken: string; creativeAssetId: string; dspCampaignId: string; assetName: string; adFormat: string; assetDimensions: string; creativeVersion: string; destinationUrl: string; legalApprovalStatus: string; effectiveStart: Date; effectiveEnd: Date; utmSource: string; utmMedium: string; utmCampaign: string; mappingSourceCampaignId: string; resolvedCampaignKey: string | null; proposedCampaignKey: string | null; campaignResolutionStatus: string }[] = [];
  const dspCampaigns = campaigns.filter((c) => c.platform === "The Trade Desk" || c.platform === "YouTube Ads");
  for (const c of dspCampaigns) {
    for (let k = 1; k <= ri(2, 4); k++) {
      const approved = pick(["Approved", "Approved", "Approved", "Conditional"]);
      creativeRows.push({
        mappingSourceSystem: "thetradedesk", campaignMatchToken: c.name,
        creativeAssetId: `CRT-${hashToken(c.key + k * 7)}`, dspCampaignId: `DSP-${hashToken(c.key)}`,
        assetName: `${c.title} Concept ${k}`, adFormat: pick(["Display 300x250", "Video 16:9", "Display 728x90", "Video 9:16"]),
        assetDimensions: pick(["300x250", "1920x1080", "728x90", "1080x1920"]), creativeVersion: `v${ri(1, 3)}`,
        destinationUrl: `https://myhonda.com/${slug(c.title)}?utm_source=dsp`,
        legalApprovalStatus: approved, effectiveStart: c.start, effectiveEnd: c.end,
        utmSource: "dsp", utmMedium: "programmatic", utmCampaign: c.name,
        mappingSourceCampaignId: c.sourceCampaignId, resolvedCampaignKey: c.key, proposedCampaignKey: null,
        campaignResolutionStatus: "Resolved",
      });
    }
  }
  await db.programmaticCreative.createMany({ data: creativeRows });

  const socialRows: { mappingSourceSystem: string; campaignMatchToken: string; postCampaignRef: string; contentTheme: string; ownedHandle: string; platform: string; postType: string; publishDt: Date; campaignGoal: string; legalCopyStatus: string; mappingSourceCampaignId: string; resolvedCampaignKey: string | null; proposedCampaignKey: string | null; campaignResolutionStatus: string }[] = [];
  const SOCIAL_PLATFORMS = ["Instagram", "Facebook", "X", "LinkedIn", "TikTok", "YouTube"];
  for (let i = 0; i < 320; i++) {
    const c = pick(campaigns);
    const resolved = chance(0.86);
    socialRows.push({
      mappingSourceSystem: "sprout_social", campaignMatchToken: `${c.name}-organic`,
      postCampaignRef: `SOC-${String(i + 1).padStart(5, "0")}`,
      contentTheme: pick(["Financial literacy", "Product spotlight", "Community story", "Rate news", "Customer testimonial", "Behind the branch", "Seasonal greeting"]),
      ownedHandle: pick(["@myhondabank", "@myhonda", "@myhonda.business"]),
      platform: pick(SOCIAL_PLATFORMS), postType: pick(["Standard", "Story", "Reel", "Carousel", "Thread", "Short"]),
      publishDt: pick(DATES), campaignGoal: pick(["Awareness", "Engagement", "Consideration"]),
      legalCopyStatus: pick(["Cleared", "Cleared", "Cleared", "Review Required"]),
      mappingSourceCampaignId: c.sourceCampaignId,
      resolvedCampaignKey: resolved ? c.key : null, proposedCampaignKey: resolved ? null : c.key,
      campaignResolutionStatus: resolved ? "Resolved" : "Pending",
    });
  }
  await db.socialCampaign.createMany({ data: socialRows });

  const vendorCmpRows: { mappingSourceSystem: string; campaignMatchToken: string; sourceRecordJson: string; sourceTable: string; platform: string; nativeCampaignIdentifier: string; sourceCampaignId: string; sourceCampaignName: string; flightStart: Date; flightEnd: Date; campaignStatus: string; budgetAmount: number; currency: string; budgetPeriod: string; mappingSourceCampaignId: string; resolvedCampaignKey: string | null; proposedCampaignKey: string | null; campaignResolutionStatus: string }[] = [];
  const vendorCmpSources = [...campaigns.slice(0, 20), ...dmCampaigns.slice(0, 4), ...billboardCampaigns.slice(0, 4), ...tvCampaigns.slice(0, 4)];
  const vendorCmpUniq = [...new Map(vendorCmpSources.map((c) => [c.key, c])).values()];
  for (const c of vendorCmpUniq) {
    const isDigital = PAID_PLATFORMS.some((p) => p.platform === c.platform) && campaigns.indexOf(c) < 20;
    const vendorSys = isDigital ? slug(c.platform).replace(/-/g, "_") + "_ads" : pick(["vendasta_print", "clear_channel", "nielsen_tv"]);
    vendorCmpRows.push({
      mappingSourceSystem: vendorSys, campaignMatchToken: c.name,
      sourceRecordJson: JSON.stringify({ id: c.sourceCampaignId, name: c.title, budget: c.budget }),
      sourceTable: isDigital ? "platform_campaign_registry" : "vendor_campaign_export",
      platform: isDigital ? c.platform : pick(["Direct Mail", "Billboard", "Broadcast TV"]),
      nativeCampaignIdentifier: `${vendorSys.slice(0, 3).toUpperCase()}-${hashToken(c.key)}`,
      sourceCampaignId: c.sourceCampaignId, sourceCampaignName: c.title,
      flightStart: c.start, flightEnd: c.end,
      campaignStatus: pick(["Active", "Active", "Completed", "Paused"]),
      budgetAmount: c.budget, currency: "USD", budgetPeriod: "Total Flight",
      mappingSourceCampaignId: c.sourceCampaignId,
      resolvedCampaignKey: chance(0.9) ? c.key : null, proposedCampaignKey: null,
      campaignResolutionStatus: chance(0.9) ? "Resolved" : "Pending",
    });
  }
  await db.vendorCampaign.createMany({ data: vendorCmpRows });

  // ---------- ecom products ----------
  const ECOM = [
    ["Banking Basics Kit", "Merchandise", "myhonda", 34.99], ["Premium Leather Card Holder", "Accessories", "Fossil", 49.5],
    ["Wireless Card Reader", "Business", "Square", 59.0], ["Financial Planner 2025", "Stationery", "Moleskine", 28.0],
    ["Savings Goal Journal", "Stationery", "Leuchtturm", 22.5], ["Home Loan Checklist Guide", "Stationery", "myhonda", 12.99],
    ["Insulated Travel Tumbler", "Lifestyle", "Yeti", 38.0], ["Compounding Interest Board Game", "Family", "FinLudo", 45.0],
    ["Kids Money Manager Set", "Family", "LearningCents", 29.99], ["Branch Anniversary Cap", "Apparel", "Nike", 26.0],
    ["Digital Banking Handbook", "Stationery", "myhonda", 15.0], ["Security Key Fob", "Security", "YubiKey", 55.0],
    ["Checkbook Cover Deluxe", "Accessories", "myhonda", 18.5], ["Piggy Bank Ceramic", "Family", "myhonda", 24.0],
    ["Rate Watch Desk Clock", "Lifestyle", "Seiko", 42.0], ["Budget Envelope System", "Stationery", "CleverFox", 19.99],
    ["Business Card Holder Steel", "Accessories", "myhonda", 21.0], ["Mortgage Calculator Watch", "Lifestyle", "Casio", 68.0],
    ["Fraud Prevention Guide", "Stationery", "myhonda", 9.99], ["Retirement Planning Workbook", "Stationery", "myhonda", 16.5],
    ["Currency Collection Folder", "Accessories", "myhonda", 27.0], ["Credit Score Tracker Notepad", "Stationery", "myhonda", 11.0],
    ["Travel Money Belt", "Travel", "Zero Grid", 31.0], ["RFID Blocking Wallet", "Security", "Travelambo", 23.5],
    ["Investment Starter Poster", "Stationery", "myhonda", 14.0], ["Savings Thermometer Chart", "Stationery", "myhonda", 8.99],
    ["Loan Amortization Slide Rule", "Stationery", "myhonda", 33.0], ["First Account Certificate Frame", "Family", "myhonda", 20.0],
    ["Financial Freedom Hoodie", "Apparel", "Gildan", 39.0], ["Money Mindfulness Cards", "Lifestyle", "myhonda", 17.99],
  ];
  await db.ecomProduct.createMany({
    data: ECOM.map(([name, category, brand, price], i) => ({
      sku: `SKU-${String(i + 1).padStart(4, "0")}`, productName: name as string, category: category as string,
      brand: brand as string, listPriceUsd: price as number, unitCostUsd: round2((price as number) * rr(0.45, 0.7)),
      isActive: i !== 24, effectiveDate: d("2024-01-01"),
    })),
  });

  // ---------- demo customers ----------
  await db.demoCustomer.createMany({
    data: Array.from({ length: 200 }, (_, i) => ({
      customerId: `DC-${String(i + 1).padStart(5, "0")}`, homeMarketId: pick(MARKETS).marketId,
      createdAt: pick(DATES), dataMode: "SYNTHETIC", packVersion: "v2.1.0",
    })),
  });

  // ---------- customers ----------
  interface CustRow { partyId: string; relationshipStatus: string; relationshipTenureMonths: number; valueSegment: string; homeMarketCd: string; homeBranchCd: string; digitalBankingFlag: boolean; emailMarketingPermission: boolean; smsMarketingPermission: boolean; directMailEligible: boolean; contactPreference: string; customerSince: Date; recordCreatedTs: Date; customerId: string; segment: string; segmentId: string; zipCode: number; marketId: string; regionId: string; isSynthetic: boolean }
  const custRows: CustRow[] = [];
  const marketZips = new Map<string, number[]>();
  for (const z of zips) {
    const arr = marketZips.get(z.marketId) ?? [];
    arr.push(z.zipCode);
    marketZips.set(z.marketId, arr);
  }
  for (let i = 0; i < 6000; i++) {
    const market = weighted(MARKETS.map((m) => [m, m.weight] as [typeof m, number]));
    const seg = weighted(SEGMENTS.map((s) => [s, s.weight] as [typeof s, number]));
    const zipsOfMarket = marketZips.get(market.marketId)!;
    const since = addDays(GLOBAL_START, -ri(30, 3600));
    custRows.push({
      partyId: `P-${String(100000 + i)}`, relationshipStatus: chance(0.92) ? "Active" : "Dormant",
      relationshipTenureMonths: Math.round((GLOBAL_START.getTime() - since.getTime()) / (30.44 * 86400000)),
      valueSegment: seg.segment, homeMarketCd: market.marketId, homeBranchCd: `BR-${market.stateAbbr}${MARKETS.indexOf(market) + 1}${ri(1, 3)}`,
      digitalBankingFlag: chance(0.62), emailMarketingPermission: chance(0.58),
      smsMarketingPermission: chance(0.41), directMailEligible: chance(0.88),
      contactPreference: pick(["Email", "Email", "SMS", "Phone", "Mail"]),
      customerSince: since, recordCreatedTs: addDays(since, ri(0, 3)),
      customerId: `CUS-${String(i + 1).padStart(6, "0")}`, segment: seg.segment, segmentId: seg.segmentId,
      zipCode: pick(zipsOfMarket), marketId: market.marketId, regionId: market.regionId, isSynthetic: false,
    });
  }
  for (let i = 0; i < custRows.length; i += 2000) await db.customer.createMany({ data: custRows.slice(i, i + 2000) });
  console.log(`  customers: ${custRows.length}`);

  // ---------- reference tables ----------
  await db.fxRate.createMany({
    data: MONTHS.flatMap((m) =>
      [["EUR", "USD", 1.06, 1.12], ["GBP", "USD", 1.24, 1.31], ["USD", "INR", 82.4, 85.6], ["USD", "CAD", 1.34, 1.39], ["USD", "AUD", 1.46, 1.56], ["USD", "JPY", 141, 158]].map(([b, q, lo, hi]) => ({
        rateDate: m, baseCcy: b as string, quoteCcy: q as string, rate: round4(rr(lo as number, hi as number)),
      }))
    ),
  });

  const overrideRows: { targetMonth: Date; productId: string; marketId: string; planVersion: string; selectedFundedAccounts: number; selectedContributionUsd: number; rejectedFundedAccounts: number; rejectedContributionUsd: number; overrideStatus: string; reason: string | null; dataMode: string; packVersion: string }[] = [];
  for (let i = 0; i < 40; i++) {
    const m = pick(MONTHS);
    const p = pick(PRODUCTS);
    const mk = pick(MARKETS);
    const selected = ri(3, 24);
    const rejected = ri(0, 9);
    overrideRows.push({
      targetMonth: m, productId: p.productId, marketId: mk.marketId,
      planVersion: m.getUTCFullYear() === 2024 ? "PLAN-2024.v3" : "PLAN-2025.v1",
      selectedFundedAccounts: selected, selectedContributionUsd: round2(selected * p.estimatedValueUsd / 36),
      rejectedFundedAccounts: rejected, rejectedContributionUsd: round2(rejected * p.estimatedValueUsd / 36),
      overrideStatus: weighted([["Selected", 5], ["Rejected", 3], ["Pending Review", 2]] as [string, number][]),
      reason: pick(["Finance re-forecast accepted", "Duplicate plan submission removed", "Awaiting market president sign-off", "Below materiality threshold", "Aligned to revised branch rollout"]),
      dataMode: "SYNTHETIC", packVersion: "v2.1.0",
    });
  }
  await db.salesTargetOverrideCandidate.createMany({ data: overrideRows });

  const CHECKS: [string, string, string, string, string][] = [
    ["CHK-001", "dim_campaign primary key uniqueness", "45 distinct campaign_key", "45 distinct campaign_key", "Pass"],
    ["CHK-002", "dim_campaign planned_budget_new >= 0", "0 violations", "0 violations", "Pass"],
    ["CHK-003", "mart_demo_paid_media_daily.spend_usd >= 0", "0 negative rows", "0 negative rows", "Pass"],
    ["CHK-004", "mart_demo_submission_funnel monotonic funnel", "0 inversions", "0 inversions", "Pass"],
    ["CHK-005", "dim_customer.market_id FK domain", "0 orphans", "0 orphans", "Pass"],
    ["CHK-006", "dim_customer.segment_id FK domain", "0 orphans", "0 orphans", "Pass"],
    ["CHK-007", "ref_fx_rate positive rates", "0 non-positive", "0 non-positive", "Pass"],
    ["CHK-008", "mart_sales_target_attainment attainment = funded/target", "max abs error 0.0001", "0 error", "Pass"],
    ["CHK-009", "dim_paid_ad effective dates within campaign flight", "2 rows outside flight", "0 rows outside flight", "Warn"],
    ["CHK-010", "mart_website_engagement_daily engaged <= sessions", "0 violations", "0 violations", "Pass"],
    ["CHK-011", "mart_email_engagement_daily delivered <= sent", "0 violations", "0 violations", "Pass"],
    ["CHK-012", "unresolved campaign tokens below 15% of links", "6.8% unresolved", "< 15%", "Pass"],
    ["CHK-013", "dim_zip_geography zip uniqueness", "120 distinct", "120 distinct", "Pass"],
    ["CHK-014", "mart_ecom_orders_monthly tax <= 15% of total", "max 8.9%", "< 15%", "Pass"],
    ["CHK-015", "mart_offline_activity_monthly metric_value >= 0", "0 negative", "0 negative", "Pass"],
    ["CHK-016", "mart_vendor_media_daily spend within 5% of model", "1.8% avg variance", "< 5%", "Pass"],
    ["CHK-017", "mart_brand_survey_wave pct fields within [0,1]", "0 violations", "0 violations", "Pass"],
    ["CHK-018", "dim_branch open_status domain", "{Open, Closed}", "{Open, Closed}", "Pass"],
    ["CHK-019", "mart_new_funded_customers >= 0", "0 negative", "0 negative", "Pass"],
    ["CHK-020", "dim_date covers window without gaps", "547 consecutive days", "547 consecutive days", "Pass"],
    ["CHK-021", "mart_demo_finance_reconciliation variance = invoice - gl", "0 mismatches", "0 mismatches", "Pass"],
    ["CHK-022", "dim_programmatic_creative legal approval before flight", "1 conditional late", "0 late", "Warn"],
    ["CHK-023", "mart_demo_experiment_variant rate = converted/eligible", "max abs error 0.0001", "0 error", "Pass"],
    ["CHK-024", "campaign_resolution_status domain", "{Resolved, Pending, Proposed, Unresolved}", "expected domain", "Pass"],
    ["CHK-025", "dim_social_campaign publish within window", "0 outside", "0 outside", "Pass"],
  ];
  await db.sourceAcceptanceCheck.createMany({
    data: CHECKS.map(([checkId, acceptanceCriterion, observedResult, expectedResult, status]) => ({
      checkId, acceptanceCriterion, observedResult, expectedResult, status,
    })),
  });

  const counts = {
    campaigns: await db.campaign.count(), paid: await db.paidMediaDaily.count(),
    funnel: await db.submissionFunnelMart.count(), web: await db.websiteEngagementDaily.count(),
    rel: await db.relationshipValueMonthly.count(), customers: await db.customer.count(),
  };
  console.log("Seed complete:", counts);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => db.$disconnect());
