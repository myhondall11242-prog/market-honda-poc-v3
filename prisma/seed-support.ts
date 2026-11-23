// ============================================================
// Seed support: deterministic PRNG, constants, helpers
// ============================================================

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export let rand = mulberry32(20240630);
export function reseed(seed: number) {
  rand = mulberry32(seed);
}

export const rr = (a: number, b: number) => a + rand() * (b - a);
export const ri = (a: number, b: number) => Math.floor(rr(a, b + 1));
export const chance = (p: number) => rand() < p;
export function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}
export function weighted<T>(items: readonly [T, number][]): T {
  const total = items.reduce((s, it) => s + it[1], 0);
  let r = rand() * total;
  for (const [v, w] of items) {
    r -= w;
    if (r <= 0) return v;
  }
  return items[items.length - 1][0];
}
export const jitter = (v: number, pct: number) => v * (1 + rr(-pct, pct));

// ---------- date helpers ----------
export const MS_DAY = 86400000;
export const d = (s: string) => new Date(s + "T00:00:00.000Z");
export const addDays = (dt: Date, n: number) => new Date(dt.getTime() + n * MS_DAY);
export const addMonths = (dt: Date, n: number) => {
  const r = new Date(dt);
  r.setUTCMonth(r.getUTCMonth() + n);
  return r;
};
export const startOfMonth = (dt: Date) => new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), 1));
export const monthKey = (dt: Date) => `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
export const dateKey = (dt: Date) => dt.toISOString().slice(0, 10);
export function eachDate(start: Date, end: Date): Date[] {
  const out: Date[] = [];
  for (let t = start.getTime(); t <= end.getTime(); t += MS_DAY) out.push(new Date(t));
  return out;
}
export function monthStarts(start: Date, end: Date): Date[] {
  const out: Date[] = [];
  let cur = startOfMonth(start);
  while (cur <= end) {
    out.push(cur);
    cur = addMonths(cur, 1);
  }
  return out;
}

// ---------- global constants ----------
export const GLOBAL_START = d("2024-01-01");
export const GLOBAL_END = d("2025-06-30");

export const REGIONS = [
  { regionId: "REG-W", regionName: "West", regionDescription: "Pacific and mountain western markets" },
  { regionId: "REG-MW", regionName: "Midwest", regionDescription: "Central plains and great lakes markets" },
  { regionId: "REG-S", regionName: "South", regionDescription: "Southeastern and gulf coast markets" },
  { regionId: "REG-NE", regionName: "Northeast", regionDescription: "Atlantic seaboard markets" },
  { regionId: "REG-SW", regionName: "Southwest", regionDescription: "Desert southwest markets" },
];

export const MARKETS = [
  { marketId: "MKT-ATL", marketDisplayName: "Atlanta Metro", stateAbbr: "GA", salesRegion: "South", marketTier: "Tier 1", regionId: "REG-S", primaryCity: "Atlanta", weight: 1.0 },
  { marketId: "MKT-CHI", marketDisplayName: "Chicago Metro", stateAbbr: "IL", salesRegion: "Midwest", marketTier: "Tier 1", regionId: "REG-MW", primaryCity: "Chicago", weight: 1.1 },
  { marketId: "MKT-DAL", marketDisplayName: "Dallas-Fort Worth", stateAbbr: "TX", salesRegion: "South", marketTier: "Tier 1", regionId: "REG-S", primaryCity: "Dallas", weight: 1.15 },
  { marketId: "MKT-DEN", marketDisplayName: "Denver Front Range", stateAbbr: "CO", salesRegion: "West", marketTier: "Tier 2", regionId: "REG-W", primaryCity: "Denver", weight: 0.7 },
  { marketId: "MKT-HOU", marketDisplayName: "Greater Houston", stateAbbr: "TX", salesRegion: "South", marketTier: "Tier 1", regionId: "REG-S", primaryCity: "Houston", weight: 0.95 },
  { marketId: "MKT-LAX", marketDisplayName: "Greater Los Angeles", stateAbbr: "CA", salesRegion: "West", marketTier: "Tier 1", regionId: "REG-W", primaryCity: "Los Angeles", weight: 1.2 },
  { marketId: "MKT-MIA", marketDisplayName: "South Florida", stateAbbr: "FL", salesRegion: "South", marketTier: "Tier 2", regionId: "REG-S", primaryCity: "Miami", weight: 0.75 },
  { marketId: "MKT-NYC", marketDisplayName: "New York Metro", stateAbbr: "NY", salesRegion: "Northeast", marketTier: "Tier 1", regionId: "REG-NE", primaryCity: "New York", weight: 1.25 },
  { marketId: "MKT-PHX", marketDisplayName: "Phoenix Valley", stateAbbr: "AZ", salesRegion: "Southwest", marketTier: "Tier 2", regionId: "REG-SW", primaryCity: "Phoenix", weight: 0.7 },
  { marketId: "MKT-SFO", marketDisplayName: "San Francisco Bay", stateAbbr: "CA", salesRegion: "West", marketTier: "Tier 1", regionId: "REG-W", primaryCity: "San Francisco", weight: 0.9 },
  { marketId: "MKT-SEA", marketDisplayName: "Puget Sound", stateAbbr: "WA", salesRegion: "West", marketTier: "Tier 2", regionId: "REG-W", primaryCity: "Seattle", weight: 0.7 },
  { marketId: "MKT-BOS", marketDisplayName: "Greater Boston", stateAbbr: "MA", salesRegion: "Northeast", marketTier: "Tier 1", regionId: "REG-NE", primaryCity: "Boston", weight: 0.85 },
];

export const SEGMENTS = [
  { segmentId: "SEG-01", segment: "Mass Market", segmentGroup: "Retail Banking", segmentDescription: "Everyday banking customers with standard deposit and card needs", suggestedMessageTheme: "Convenience, value and everyday banking", weight: 34, balMult: 0.55 },
  { segmentId: "SEG-02", segment: "Mass Affluent", segmentGroup: "Priority Banking", segmentDescription: "Households with growing investable assets and lending needs", suggestedMessageTheme: "Growth, guidance and rate leadership", weight: 26, balMult: 1.5 },
  { segmentId: "SEG-03", segment: "Affluent", segmentGroup: "Priority Banking", segmentDescription: "High-earning professionals with complex product portfolios", suggestedMessageTheme: "Premium service and tailored solutions", weight: 16, balMult: 2.9 },
  { segmentId: "SEG-04", segment: "High Net Worth", segmentGroup: "Private Banking", segmentDescription: "Private clients with significant assets under management", suggestedMessageTheme: "Private advisory and wealth planning", weight: 6, balMult: 6.5 },
  { segmentId: "SEG-05", segment: "Young Professional", segmentGroup: "Youth Banking", segmentDescription: "Early-career customers building their first banking relationships", suggestedMessageTheme: "Digital-first onboarding and goal saving", weight: 10, balMult: 0.9 },
  { segmentId: "SEG-06", segment: "Student", segmentGroup: "Youth Banking", segmentDescription: "College-age customers with starter accounts", suggestedMessageTheme: "No-fee student banking", weight: 4, balMult: 0.3 },
  { segmentId: "SEG-07", segment: "Senior Saver", segmentGroup: "Senior Banking", segmentDescription: "Retirement-age customers focused on deposits and safety", suggestedMessageTheme: "Security, service and CD rate offers", weight: 4, balMult: 1.9 },
];

export interface ProductCfg {
  productId: string;
  productName: string;
  productFamily: string;
  productType: string;
  primarySuccessEvent: string;
  productCategory: string;
  estimatedValueUsd: number;
  avgBalance: number;
  spreadApr: number;
  monthlyFee: number;
  servicingCost: number;
  appRate: number; // qualified lead -> application
  fundedRate: number; // approved+opened -> funded
  requestedAmount: number;
  weight: number;
}

export const PRODUCTS: ProductCfg[] = [
  { productId: "PRD-CHK", productName: "Essential Checking", productFamily: "Deposits", productType: "Transaction Account", primarySuccessEvent: "Account Funded", productCategory: "Deposits", estimatedValueUsd: 138, avgBalance: 4300, spreadApr: 0.026, monthlyFee: 4.5, servicingCost: 2.2, appRate: 0.66, fundedRate: 0.84, requestedAmount: 500, weight: 24 },
  { productId: "PRD-SAV", productName: "High-Yield Savings", productFamily: "Deposits", productType: "Savings Account", primarySuccessEvent: "Account Funded", productCategory: "Deposits", estimatedValueUsd: 176, avgBalance: 9800, spreadApr: 0.018, monthlyFee: 0.5, servicingCost: 1.6, appRate: 0.6, fundedRate: 0.82, requestedAmount: 2500, weight: 17 },
  { productId: "PRD-CC", productName: "Rewards Credit Card", productFamily: "Cards", productType: "Revolving Credit", primarySuccessEvent: "Card Activated", productCategory: "Cards", estimatedValueUsd: 502, avgBalance: 2100, spreadApr: 0.145, monthlyFee: 24, servicingCost: 3.5, appRate: 0.57, fundedRate: 0.76, requestedAmount: 3500, weight: 15 },
  { productId: "PRD-AUTO", productName: "Auto Loan", productFamily: "Lending", productType: "Installment Loan", primarySuccessEvent: "Loan Funded", productCategory: "Lending", estimatedValueUsd: 742, avgBalance: 24800, spreadApr: 0.034, monthlyFee: 0, servicingCost: 4, appRate: 0.46, fundedRate: 0.72, requestedAmount: 28000, weight: 12 },
  { productId: "PRD-MTG", productName: "Home Mortgage", productFamily: "Lending", productType: "Mortgage", primarySuccessEvent: "Mortgage Funded", productCategory: "Lending", estimatedValueUsd: 5230, avgBalance: 287000, spreadApr: 0.019, monthlyFee: 0, servicingCost: 18, appRate: 0.31, fundedRate: 0.66, requestedAmount: 320000, weight: 5 },
  { productId: "PRD-PL", productName: "Personal Loan", productFamily: "Lending", productType: "Installment Loan", primarySuccessEvent: "Loan Funded", productCategory: "Lending", estimatedValueUsd: 845, avgBalance: 15400, spreadApr: 0.062, monthlyFee: 0, servicingCost: 5, appRate: 0.52, fundedRate: 0.74, requestedAmount: 15000, weight: 9 },
  { productId: "PRD-CD", productName: "Certificate of Deposit", productFamily: "Deposits", productType: "Term Deposit", primarySuccessEvent: "CD Opened", productCategory: "Deposits", estimatedValueUsd: 238, avgBalance: 22000, spreadApr: 0.012, monthlyFee: 0, servicingCost: 1.2, appRate: 0.55, fundedRate: 0.86, requestedAmount: 10000, weight: 7 },
  { productId: "PRD-HELOC", productName: "Home Equity Line", productFamily: "Lending", productType: "Revolving Loan", primarySuccessEvent: "Line Funded", productCategory: "Lending", estimatedValueUsd: 812, avgBalance: 24500, spreadApr: 0.038, monthlyFee: 0, servicingCost: 6, appRate: 0.38, fundedRate: 0.7, requestedAmount: 45000, weight: 4 },
  { productId: "PRD-BIZ", productName: "Business Checking", productFamily: "Business", productType: "Transaction Account", primarySuccessEvent: "Account Funded", productCategory: "Business", estimatedValueUsd: 366, avgBalance: 12800, spreadApr: 0.022, monthlyFee: 16, servicingCost: 8, appRate: 0.48, fundedRate: 0.72, requestedAmount: 15000, weight: 4 },
  { productId: "PRD-WM", productName: "Wealth Management", productFamily: "Wealth", productType: "Advisory Relationship", primarySuccessEvent: "AUM Funded", productCategory: "Wealth", estimatedValueUsd: 2660, avgBalance: 118000, spreadApr: 0.004, monthlyFee: 95, servicingCost: 12, appRate: 0.34, fundedRate: 0.78, requestedAmount: 50000, weight: 3 },
];

export interface PlatformCfg {
  platform: string;
  cpc: number;
  ctr: number;
  supplier: string;
  sourceTable: string;
  clickEvent: string;
}

export const PLATFORMS: PlatformCfg[] = [
  { platform: "Google Ads", cpc: 2.8, ctr: 0.036, supplier: "Google LLC", sourceTable: "google_ads_campaign_report", clickEvent: "link_click" },
  { platform: "Meta Ads", cpc: 1.4, ctr: 0.013, supplier: "Meta Platforms Inc.", sourceTable: "meta_ads_insights", clickEvent: "link_click" },
  { platform: "LinkedIn Ads", cpc: 6.5, ctr: 0.006, supplier: "LinkedIn Corporation", sourceTable: "linkedin_ads_report", clickEvent: "link_click" },
  { platform: "TikTok Ads", cpc: 1.1, ctr: 0.009, supplier: "TikTok Inc.", sourceTable: "tiktok_ads_report", clickEvent: "link_click" },
  { platform: "The Trade Desk", cpc: 1.9, ctr: 0.0035, supplier: "The Trade Desk Inc.", sourceTable: "dsp_delivery_report", clickEvent: "click" },
  { platform: "Reddit Ads", cpc: 1.5, ctr: 0.005, supplier: "Reddit Inc.", sourceTable: "reddit_ads_report", clickEvent: "click" },
  { platform: "Pinterest Ads", cpc: 1.3, ctr: 0.008, supplier: "Pinterest Inc.", sourceTable: "pinterest_ads_report", clickEvent: "link_click" },
  { platform: "YouTube Ads", cpc: 3.2, ctr: 0.0045, supplier: "Google LLC", sourceTable: "youtube_ads_report", clickEvent: "video_click" },
  { platform: "Snapchat Ads", cpc: 1.2, ctr: 0.009, supplier: "Snap Inc.", sourceTable: "snapchat_ads_report", clickEvent: "swipe_up" },
];

// submission rate as fraction of clicks, by creative format
export const FORMATS: Record<string, number> = {
  "Lead Form": 0.022,
  "Search Text": 0.016,
  Carousel: 0.008,
  Image: 0.006,
  Story: 0.005,
  Video: 0.0025,
  Display: 0.0016,
};

export const LANDING_PAGES = [
  "/personal/checking",
  "/personal/savings",
  "/loans/mortgage",
  "/loans/auto",
  "/credit-cards",
  "/personal/cd",
  "/loans/heloc",
  "/business/checking",
  "/wealth",
  "/promo/checking-bonus",
  "/",
  "/about",
];

export const SUPPLIER_BY_CHANNEL: Record<string, string[]> = {
  "Direct Mail": ["Acme Direct Mail Co", "Postal Innovations Group", "MailStream Partners"],
  OOH: ["Lamar Media", "Clear Channel Outdoor", "OUTFRONT Media", "OUTFRONT Media"],
  DOOH: ["Vistar Media", "Place Exchange", "Hivestack"],
  Broadcast: ["National Broadcasting Co", "Cablevision Media Sales", "Spectrum Reach", "Gray Media Group"],
  Email: ["Salesforce Marketing Cloud", "Adobe Campaign"],
  "Call Center": ["TeleConnect Services"],
  Branch: ["EventPro Vendors"],
};

export const ECOM_SKUS = [
  { sku: "MNT-OIL-5W30", productName: "Full Synthetic Oil 5W-30 (1QT)", category: "Maintenance", brand: "Honda Genuine", listPriceUsd: 12.99, unitCostUsd: 7.4 },
  { sku: "MNT-OIL-10W40", productName: "Full Synthetic Oil 10W-40 (1QT)", category: "Maintenance", brand: "Honda Genuine", listPriceUsd: 13.49, unitCostUsd: 7.8 },
  { sku: "MNT-OF-154", productName: "OEM Oil Filter", category: "Maintenance", brand: "Honda Genuine", listPriceUsd: 14.99, unitCostUsd: 8.1 },
  { sku: "MNT-AF-203", productName: "Engine Air Filter", category: "Maintenance", brand: "Honda Genuine", listPriceUsd: 22.5, unitCostUsd: 12.6 },
  { sku: "MNT-BF-D4", productName: "DOT 4 Brake Fluid 500ml", category: "Maintenance", brand: "Honda Genuine", listPriceUsd: 11.25, unitCostUsd: 6.2 },
  { sku: "PRT-BRK-F", productName: "Front Brake Pad Set", category: "Parts", brand: "Honda Genuine", listPriceUsd: 68.0, unitCostUsd: 39.5 },
  { sku: "PRT-BRK-R", productName: "Rear Brake Pad Set", category: "Parts", brand: "Honda Genuine", listPriceUsd: 59.0, unitCostUsd: 33.8 },
  { sku: "PRT-SPR-IR4", productName: "Iridium Spark Plug (4-Pack)", category: "Parts", brand: "Honda Genuine", listPriceUsd: 76.5, unitCostUsd: 44.0 },
  { sku: "PRT-BLT-DRV", productName: "Drive Belt", category: "Parts", brand: "Honda Genuine", listPriceUsd: 41.75, unitCostUsd: 23.9 },
  { sku: "PRT-CHN-KIT", productName: "Chain & Sprocket Kit", category: "Parts", brand: "HRC", listPriceUsd: 189.0, unitCostUsd: 112.0 },
  { sku: "APP-JKT-MESH", productName: "Mesh Riding Jacket", category: "Apparel", brand: "Alpinestars", listPriceUsd: 249.0, unitCostUsd: 141.0 },
  { sku: "APP-GLV-GP", productName: "GP Leather Gloves", category: "Apparel", brand: "Dainese", listPriceUsd: 119.0, unitCostUsd: 66.5 },
  { sku: "APP-TEE-LOGO", productName: "Cotton Logo Tee", category: "Apparel", brand: "HRC", listPriceUsd: 28.0, unitCostUsd: 12.4 },
  { sku: "APP-HD-ZIP", productName: "Zip Hoodie", category: "Apparel", brand: "HRC", listPriceUsd: 64.0, unitCostUsd: 29.8 },
  { sku: "ACC-PH-MNT", productName: "Phone Mount Pro", category: "Accessories", brand: "HRC", listPriceUsd: 39.99, unitCostUsd: 18.5 },
  { sku: "ACC-TNK-12L", productName: "Tank Bag 12L", category: "Accessories", brand: "HRC", listPriceUsd: 89.0, unitCostUsd: 48.0 },
  { sku: "ACC-TAIL-22L", productName: "Tail Bag 22L", category: "Accessories", brand: "HRC", listPriceUsd: 109.0, unitCostUsd: 58.0 },
  { sku: "ACC-LED-AUX", productName: "LED Auxiliary Light Kit", category: "Accessories", brand: "HRC", listPriceUsd: 149.0, unitCostUsd: 79.0 },
  { sku: "ACC-HLM-LOCK", productName: "Helmet Lock", category: "Accessories", brand: "Honda Genuine", listPriceUsd: 24.5, unitCostUsd: 11.0 },
  { sku: "ELC-CAM-4K", productName: "Action Cam 4K", category: "Electronics", brand: "Garmin", listPriceUsd: 379.0, unitCostUsd: 225.0 },
  { sku: "ELC-COM-DUO", productName: "Bluetooth Intercom Duo", category: "Electronics", brand: "Sena", listPriceUsd: 289.0, unitCostUsd: 168.0 },
  { sku: "ELC-TPMS-01", productName: "Tire Pressure Monitor", category: "Electronics", brand: "Garmin", listPriceUsd: 129.0, unitCostUsd: 71.0 },
  { sku: "ELC-GPS-MTO", productName: "Moto GPS Unit", category: "Electronics", brand: "Garmin", listPriceUsd: 349.0, unitCostUsd: 205.0 },
  { sku: "HLM-FF-CRB", productName: "Full Face Carbon Helmet", category: "Helmets", brand: "Shoei", listPriceUsd: 649.0, unitCostUsd: 392.0 },
  { sku: "HLM-MOD-TR", productName: "Modular Touring Helmet", category: "Helmets", brand: "Shoei", listPriceUsd: 529.0, unitCostUsd: 316.0 },
  { sku: "HLM-OF-CLS", productName: "Open Face Classic Helmet", category: "Helmets", brand: "HRC", listPriceUsd: 189.0, unitCostUsd: 104.0 },
  { sku: "HLM-OR-YTH", productName: "Off-Road Helmet Youth", category: "Helmets", brand: "HRC", listPriceUsd: 159.0, unitCostUsd: 87.0 },
  { sku: "MNT-CLN-KIT", productName: "Detailing Cleaning Kit", category: "Maintenance", brand: "Honda Genuine", listPriceUsd: 34.99, unitCostUsd: 17.5 },
  { sku: "PRT-MIR-SP", productName: "Sport Mirror Set", category: "Parts", brand: "Honda Genuine", listPriceUsd: 84.0, unitCostUsd: 47.0 },
  { sku: "APP-BLT-RCE", productName: "Race Belt", category: "Apparel", brand: "Alpinestars", listPriceUsd: 49.0, unitCostUsd: 26.0 },
];

export const US_HOLIDAYS: Record<string, string> = {
  "2024-01-01": "New Year's Day",
  "2024-01-15": "Martin Luther King Jr. Day",
  "2024-02-19": "Presidents' Day",
  "2024-05-27": "Memorial Day",
  "2024-06-19": "Juneteenth",
  "2024-07-04": "Independence Day",
  "2024-09-02": "Labor Day",
  "2024-10-14": "Columbus Day",
  "2024-11-11": "Veterans Day",
  "2024-11-28": "Thanksgiving Day",
  "2024-12-25": "Christmas Day",
  "2025-01-01": "New Year's Day",
  "2025-01-20": "Martin Luther King Jr. Day",
  "2025-02-17": "Presidents' Day",
  "2025-05-26": "Memorial Day",
  "2025-06-19": "Juneteenth",
};

// campaign blueprint used by the generator
export interface CampaignBlueprint {
  campaignKey: string;
  campaignTitle: string;
  initiativeType: string;
  productCd: string;
  marketScope: "National" | "Regional" | "Local";
  markets?: string[];
  start: string;
  end: string;
  budget: number;
  channelGroup: string;
  platform?: string;
  quality: number; // multiplier on funnel rates
  risingCpc?: number;
  fallingCtr?: number;
  campaignName: string;
}

export const CAMPAIGN_BLUEPRINTS: CampaignBlueprint[] = [
  // ---- Paid digital (18)
  { campaignKey: "CMP-1001", campaignTitle: "Spring Checking Acquisition", campaignName: "spring-checking-acquisition-2024", initiativeType: "Customer Acquisition", productCd: "PRD-CHK", marketScope: "National", start: "2024-02-01", end: "2024-05-31", budget: 240000, channelGroup: "Paid Digital", platform: "Google Ads", quality: 1.12 },
  { campaignKey: "CMP-1002", campaignTitle: "High-Yield Savings Push", campaignName: "high-yield-savings-push-2024", initiativeType: "Customer Acquisition", productCd: "PRD-SAV", marketScope: "National", start: "2024-03-01", end: "2024-08-31", budget: 210000, channelGroup: "Paid Digital", platform: "Meta Ads", quality: 1.28 },
  { campaignKey: "CMP-1003", campaignTitle: "Auto Loan Spring Event", campaignName: "auto-loan-spring-event-2024", initiativeType: "Customer Acquisition", productCd: "PRD-AUTO", marketScope: "Regional", markets: ["MKT-DAL", "MKT-HOU", "MKT-PHX"], start: "2024-03-01", end: "2024-06-30", budget: 260000, channelGroup: "Paid Digital", platform: "Google Ads", quality: 1.05 },
  { campaignKey: "CMP-1004", campaignTitle: "Credit Card Cashback Launch", campaignName: "credit-card-cashback-launch-2024", initiativeType: "Product Launch", productCd: "PRD-CC", marketScope: "National", start: "2024-05-01", end: "2024-09-30", budget: 225000, channelGroup: "Paid Digital", platform: "Meta Ads", quality: 1.0 },
  { campaignKey: "CMP-1005", campaignTitle: "First-Time Homebuyer Program", campaignName: "first-time-homebuyer-2024", initiativeType: "Customer Acquisition", productCd: "PRD-MTG", marketScope: "Regional", markets: ["MKT-CHI", "MKT-DEN", "MKT-ATL"], start: "2024-06-01", end: "2024-12-31", budget: 290000, channelGroup: "Paid Digital", platform: "LinkedIn Ads", quality: 1.18 },
  { campaignKey: "CMP-1006", campaignTitle: "Personal Loan Consolidate", campaignName: "personal-loan-consolidate-2024", initiativeType: "Customer Acquisition", productCd: "PRD-PL", marketScope: "National", start: "2024-07-01", end: "2024-10-31", budget: 185000, channelGroup: "Paid Digital", platform: "Google Ads", quality: 0.92 },
  { campaignKey: "CMP-1007", campaignTitle: "CD Rate Leader 18-Month", campaignName: "cd-rate-leader-18mo-2024", initiativeType: "Customer Acquisition", productCd: "PRD-CD", marketScope: "National", start: "2024-09-01", end: "2024-12-31", budget: 130000, channelGroup: "Paid Digital", platform: "TikTok Ads", quality: 0.66 },
  { campaignKey: "CMP-1008", campaignTitle: "Small Business Checking", campaignName: "small-business-checking-2024", initiativeType: "Customer Acquisition", productCd: "PRD-BIZ", marketScope: "Regional", markets: ["MKT-NYC", "MKT-CHI", "MKT-LAX"], start: "2024-10-01", end: "2025-02-28", budget: 175000, channelGroup: "Paid Digital", platform: "LinkedIn Ads", quality: 0.95 },
  { campaignKey: "CMP-1009", campaignTitle: "Holiday Savings Match", campaignName: "holiday-savings-match-2024", initiativeType: "Cross-Sell", productCd: "PRD-SAV", marketScope: "National", start: "2024-11-01", end: "2025-01-31", budget: 150000, channelGroup: "Paid Digital", platform: "Meta Ads", quality: 1.08 },
  { campaignKey: "CMP-1010", campaignTitle: "Mortgage Rate Drop Alert", campaignName: "mortgage-rate-drop-alert-2025", initiativeType: "Customer Acquisition", productCd: "PRD-MTG", marketScope: "National", start: "2025-01-01", end: "2025-04-30", budget: 340000, channelGroup: "Paid Digital", platform: "Google Ads", quality: 1.22 },
  { campaignKey: "CMP-1011", campaignTitle: "Wealth Management Intro", campaignName: "wealth-management-intro-2025", initiativeType: "Customer Acquisition", productCd: "PRD-WM", marketScope: "Regional", markets: ["MKT-NYC", "MKT-BOS", "MKT-SFO"], start: "2025-01-01", end: "2025-06-30", budget: 220000, channelGroup: "Paid Digital", platform: "LinkedIn Ads", quality: 1.1 },
  { campaignKey: "CMP-1012", campaignTitle: "HELOC Renovation Season", campaignName: "heloc-renovation-season-2025", initiativeType: "Customer Acquisition", productCd: "PRD-HELOC", marketScope: "National", start: "2025-02-01", end: "2025-06-30", budget: 250000, channelGroup: "Paid Digital", platform: "The Trade Desk", quality: 0.98 },
  { campaignKey: "CMP-1013", campaignTitle: "Checking Switch Bonus $300", campaignName: "checking-switch-bonus-2025", initiativeType: "Customer Acquisition", productCd: "PRD-CHK", marketScope: "National", start: "2025-03-01", end: "2025-06-30", budget: 205000, channelGroup: "Paid Digital", platform: "Meta Ads", quality: 1.15, risingCpc: 1.4 },
  { campaignKey: "CMP-1014", campaignTitle: "Student Banking Refresh", campaignName: "student-banking-refresh-2025", initiativeType: "Customer Acquisition", productCd: "PRD-CHK", marketScope: "Regional", markets: ["MKT-BOS", "MKT-ATL", "MKT-SEA"], start: "2025-02-01", end: "2025-05-31", budget: 110000, channelGroup: "Paid Digital", platform: "TikTok Ads", quality: 0.88 },
  { campaignKey: "CMP-1015", campaignTitle: "Auto Year-End Clearance", campaignName: "auto-year-end-clearance-2024", initiativeType: "Customer Acquisition", productCd: "PRD-AUTO", marketScope: "National", start: "2024-11-01", end: "2025-01-15", budget: 160000, channelGroup: "Paid Digital", platform: "Reddit Ads", quality: 0.85 },
  { campaignKey: "CMP-1016", campaignTitle: "Credit Card Travel Rewards", campaignName: "credit-card-travel-rewards-2025", initiativeType: "Product Launch", productCd: "PRD-CC", marketScope: "National", start: "2025-03-01", end: "2025-06-30", budget: 230000, channelGroup: "Paid Digital", platform: "Pinterest Ads", quality: 0.9, fallingCtr: 0.65 },
  { campaignKey: "CMP-1017", campaignTitle: "Brand Safety Flight - YouTube", campaignName: "brand-safety-flight-youtube-2024", initiativeType: "Brand Awareness", productCd: "PRD-CHK", marketScope: "National", start: "2024-06-01", end: "2024-09-30", budget: 300000, channelGroup: "Paid Digital", platform: "YouTube Ads", quality: 0.55 },
  { campaignKey: "CMP-1018", campaignTitle: "Gen-Z Checking Snapchat", campaignName: "genz-checking-snapchat-2025", initiativeType: "Customer Acquisition", productCd: "PRD-CHK", marketScope: "National", start: "2025-04-01", end: "2025-06-30", budget: 95000, channelGroup: "Paid Digital", platform: "Snapchat Ads", quality: 0.8 },
  // ---- Email (5)
  { campaignKey: "CMP-2001", campaignTitle: "Onboarding Journey 2024", campaignName: "onboarding-journey-2024", initiativeType: "Retention", productCd: "PRD-CHK", marketScope: "National", start: "2024-01-01", end: "2025-06-30", budget: 45000, channelGroup: "Email", quality: 1.1 },
  { campaignKey: "CMP-2002", campaignTitle: "Savings Rate Alert Newsletter", campaignName: "savings-rate-alert-2024", initiativeType: "Retention", productCd: "PRD-SAV", marketScope: "National", start: "2024-01-01", end: "2025-06-30", budget: 38000, channelGroup: "Email", quality: 1.05 },
  { campaignKey: "CMP-2003", campaignTitle: "Mortgage Readiness Series", campaignName: "mortgage-readiness-series-2024", initiativeType: "Customer Acquisition", productCd: "PRD-MTG", marketScope: "National", start: "2024-06-01", end: "2024-12-31", budget: 52000, channelGroup: "Email", quality: 1.15 },
  { campaignKey: "CMP-2004", campaignTitle: "Credit Card Upgrade Offers", campaignName: "credit-card-upgrade-2025", initiativeType: "Cross-Sell", productCd: "PRD-CC", marketScope: "National", start: "2025-01-01", end: "2025-06-30", budget: 40000, channelGroup: "Email", quality: 1.0 },
  { campaignKey: "CMP-2005", campaignTitle: "Wealth Insights Digest", campaignName: "wealth-insights-digest-2024", initiativeType: "Retention", productCd: "PRD-WM", marketScope: "National", start: "2024-04-01", end: "2025-06-30", budget: 36000, channelGroup: "Email", quality: 0.95 },
  // ---- Direct mail (4)
  { campaignKey: "CMP-3001", campaignTitle: "Branch Neighbor Mailer", campaignName: "branch-neighbor-mailer-2024", initiativeType: "Customer Acquisition", productCd: "PRD-CHK", marketScope: "Local", markets: ["MKT-ATL", "MKT-DEN"], start: "2024-03-01", end: "2024-09-30", budget: 22000, channelGroup: "Direct Mail", quality: 1.05 },
  { campaignKey: "CMP-3002", campaignTitle: "HELOC Homeowner Campaign", campaignName: "heloc-homeowner-campaign-2024", initiativeType: "Customer Acquisition", productCd: "PRD-HELOC", marketScope: "Regional", markets: ["MKT-DAL", "MKT-PHX", "MKT-HOU"], start: "2024-05-01", end: "2024-11-30", budget: 28000, channelGroup: "Direct Mail", quality: 1.0 },
  { campaignKey: "CMP-3003", campaignTitle: "CD Maturity Winback", campaignName: "cd-maturity-winback-2024", initiativeType: "Retention", productCd: "PRD-CD", marketScope: "National", start: "2024-10-01", end: "2025-03-31", budget: 24000, channelGroup: "Direct Mail", quality: 1.12 },
  { campaignKey: "CMP-3004", campaignTitle: "Premium Checking Invite", campaignName: "premium-checking-invite-2025", initiativeType: "Cross-Sell", productCd: "PRD-CHK", marketScope: "Regional", markets: ["MKT-NYC", "MKT-BOS", "MKT-SFO"], start: "2025-01-01", end: "2025-06-30", budget: 26000, channelGroup: "Direct Mail", quality: 0.95 },
  // ---- OOH / DOOH / TV (8)
  { campaignKey: "CMP-4001", campaignTitle: "City Skyline Brand Takeover", campaignName: "city-skyline-brand-takeover-2024", initiativeType: "Brand Awareness", productCd: "PRD-CHK", marketScope: "National", start: "2024-04-01", end: "2024-10-31", budget: 520000, channelGroup: "OOH", quality: 0.7 },
  { campaignKey: "CMP-4002", campaignTitle: "Auto Loan Interstate Boards", campaignName: "auto-loan-interstate-boards-2024", initiativeType: "Customer Acquisition", productCd: "PRD-AUTO", marketScope: "Regional", markets: ["MKT-DAL", "MKT-HOU", "MKT-PHX", "MKT-ATL"], start: "2024-06-01", end: "2024-12-31", budget: 430000, channelGroup: "OOH", quality: 0.9 },
  { campaignKey: "CMP-4003", campaignTitle: "Checking Downtown Wrap", campaignName: "checking-downtown-wrap-2025", initiativeType: "Customer Acquisition", productCd: "PRD-CHK", marketScope: "Regional", markets: ["MKT-CHI", "MKT-NYC", "MKT-SEA"], start: "2025-02-01", end: "2025-06-30", budget: 280000, channelGroup: "OOH", quality: 0.95 },
  { campaignKey: "CMP-5001", campaignTitle: "Transit Network Digital Blitz", campaignName: "transit-network-digital-blitz-2024", initiativeType: "Brand Awareness", productCd: "PRD-CHK", marketScope: "National", start: "2024-08-01", end: "2025-01-31", budget: 210000, channelGroup: "DOOH", quality: 0.72 },
  { campaignKey: "CMP-5002", campaignTitle: "Mall Screen Mortgage Moments", campaignName: "mall-screen-mortgage-2025", initiativeType: "Customer Acquisition", productCd: "PRD-MTG", marketScope: "Regional", markets: ["MKT-DAL", "MKT-ATL", "MKT-PHX"], start: "2025-03-01", end: "2025-06-30", budget: 160000, channelGroup: "DOOH", quality: 0.85 },
  { campaignKey: "CMP-6001", campaignTitle: "Prime Time Brand Flight", campaignName: "prime-time-brand-flight-2024", initiativeType: "Brand Awareness", productCd: "PRD-CHK", marketScope: "National", start: "2024-05-01", end: "2024-08-31", budget: 1150000, channelGroup: "Broadcast", quality: 0.6 },
  { campaignKey: "CMP-6002", campaignTitle: "Auto Loan TV Blast", campaignName: "auto-loan-tv-blast-2024", initiativeType: "Customer Acquisition", productCd: "PRD-AUTO", marketScope: "National", start: "2024-09-01", end: "2024-12-31", budget: 860000, channelGroup: "Broadcast", quality: 0.85 },
  { campaignKey: "CMP-6003", campaignTitle: "Spring Mortgage TV", campaignName: "spring-mortgage-tv-2025", initiativeType: "Customer Acquisition", productCd: "PRD-MTG", marketScope: "National", start: "2025-02-01", end: "2025-05-31", budget: 740000, channelGroup: "Broadcast", quality: 0.92 },
  // ---- Branch / call / referral / social (6)
  { campaignKey: "CMP-7001", campaignTitle: "Community Seminar Series", campaignName: "community-seminar-series-2024", initiativeType: "Customer Acquisition", productCd: "PRD-CHK", marketScope: "National", start: "2024-02-01", end: "2025-06-30", budget: 130000, channelGroup: "Branch", quality: 1.1 },
  { campaignKey: "CMP-7002", campaignTitle: "VIP Client Nights", campaignName: "vip-client-nights-2024", initiativeType: "Retention", productCd: "PRD-WM", marketScope: "Regional", markets: ["MKT-NYC", "MKT-BOS", "MKT-SFO", "MKT-CHI"], start: "2024-06-01", end: "2025-06-30", budget: 95000, channelGroup: "Branch", quality: 1.2 },
  { campaignKey: "CMP-8001", campaignTitle: "Warm Call Follow-Up Program", campaignName: "warm-call-followup-2024", initiativeType: "Cross-Sell", productCd: "PRD-SAV", marketScope: "National", start: "2024-01-01", end: "2025-06-30", budget: 140000, channelGroup: "Call Center", quality: 1.0 },
  { campaignKey: "CMP-8101", campaignTitle: "Refer-a-Friend $100", campaignName: "refer-a-friend-100-2024", initiativeType: "Customer Acquisition", productCd: "PRD-CHK", marketScope: "National", start: "2024-04-01", end: "2025-06-30", budget: 90000, channelGroup: "Referral", quality: 1.25 },
  { campaignKey: "CMP-8201", campaignTitle: "Financial Literacy Content Series", campaignName: "financial-literacy-content-2024", initiativeType: "Brand Awareness", productCd: "PRD-CHK", marketScope: "National", start: "2024-01-01", end: "2025-06-30", budget: 60000, channelGroup: "Social Organic", quality: 0.75 },
  { campaignKey: "CMP-8202", campaignTitle: "Community Stories Video Series", campaignName: "community-stories-video-2024", initiativeType: "Brand Awareness", productCd: "PRD-CHK", marketScope: "National", start: "2024-07-01", end: "2025-06-30", budget: 55000, channelGroup: "Social Organic", quality: 0.78 },
  // ---- E-commerce (4)
  { campaignKey: "CMP-9001", campaignTitle: "Riding Gear Spring Sale", campaignName: "riding-gear-spring-sale-2024", initiativeType: "Product Launch", productCd: "PRD-CHK", marketScope: "National", start: "2024-03-01", end: "2024-05-31", budget: 85000, channelGroup: "E-Commerce", platform: "Meta Ads", quality: 1.1 },
  { campaignKey: "CMP-9002", campaignTitle: "Service Parts Promo", campaignName: "service-parts-promo-2024", initiativeType: "Cross-Sell", productCd: "PRD-CHK", marketScope: "National", start: "2024-09-01", end: "2024-11-30", budget: 65000, channelGroup: "E-Commerce", platform: "Google Ads", quality: 1.0 },
  { campaignKey: "CMP-9003", campaignTitle: "Holiday Gift Guide", campaignName: "holiday-gift-guide-2024", initiativeType: "Product Launch", productCd: "PRD-CHK", marketScope: "National", start: "2024-11-01", end: "2025-01-15", budget: 110000, channelGroup: "E-Commerce", platform: "Meta Ads", quality: 1.18 },
  { campaignKey: "CMP-9004", campaignTitle: "Spring Ride Essentials", campaignName: "spring-ride-essentials-2025", initiativeType: "Product Launch", productCd: "PRD-CHK", marketScope: "National", start: "2025-03-01", end: "2025-06-30", budget: 95000, channelGroup: "E-Commerce", platform: "Google Ads", quality: 1.05 },
];

export const PRODUCT_BY_ID: Record<string, ProductCfg> = Object.fromEntries(PRODUCTS.map((p) => [p.productId, p]));
export const MARKET_BY_ID: Record<string, (typeof MARKETS)[number]> = Object.fromEntries(MARKETS.map((m) => [m.marketId, m]));
export const SEGMENT_BY_ID: Record<string, (typeof SEGMENTS)[number]> = Object.fromEntries(SEGMENTS.map((s) => [s.segmentId, s]));
export const CAMPAIGN_BY_KEY: Record<string, CampaignBlueprint> = Object.fromEntries(CAMPAIGN_BLUEPRINTS.map((c) => [c.campaignKey, c]));
export const PLATFORM_BY_NAME: Record<string, PlatformCfg> = Object.fromEntries(PLATFORMS.map((p) => [p.platform, p]));

export function sha256ish(len = 64): string {
  const chars = "0123456789abcdef";
  let s = "";
  for (let i = 0; i < len; i++) s += chars[Math.floor(rand() * 16)];
  return s;
}

export function money(v: number): number {
  return Math.round(v * 100) / 100;
}

export async function insertChunked<T>(
  createMany: (data: T[]) => Promise<unknown>,
  rows: T[],
  chunkSize = 800
): Promise<number> {
  let n = 0;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    await createMany(chunk);
    n += chunk.length;
  }
  return n;
}
