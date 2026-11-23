// ============================================================
// Seed generation 2: funnel, finance, brand, targets, ecom, experiments
// ============================================================
import {
  GLOBAL_END, GLOBAL_START, MARKETS, MARKET_BY_ID, PLATFORM_BY_NAME, PRODUCTS, PRODUCT_BY_ID, SEGMENT_BY_ID, SEGMENTS,
  SUPPLIER_BY_CHANNEL, addDays, chance, d, monthKey, monthStarts, pick, ri, rr, rand, startOfMonth, weighted,
} from "./seed-support";
import { GenCtx, Opportunity, nextId, pickSegmentForProduct } from "./seed-generate";

// ---------------- funnel rows ----------------
export interface CrmLeadRow {
  leadNumber: string; campaignKey: string | null; sourceCampaignId: string | null; campaignSourceSystem: string;
  leadCreatedAt: Date; productInterest: string; leadChannel: string; leadMarket: string; qualificationStatus: string;
  leadScore: number; salesOwnerTeam: string; customerId: string | null; productId: string;
}
export interface ApplicationRow {
  applicationRef: string; campaignKey: string | null; productCode: string; appReceivedTs: Date; applicationStatus: string;
  captureChannel: string; marketCd: string; originationBranch: string; requestedAmount: number; customerId: string;
  productId: string; marketId: string;
}
export interface AccountRow {
  accountRef: string; campaignKey: string | null; productCd: string; openedDate: Date; accountState: string;
  fundedFlag: boolean; currencyCd: string; bookingBranchCode: string; newToBankFlag: boolean; customerId: string;
  productId: string; marketId: string; initialFundingAmount: number;
}
export interface RelationshipRow {
  customerId: string; accountRef: string; valueSnapshotMonth: Date; productCode: string; avgBalanceUsd: number;
  interestIncomeUsd: number; feeIncomeUsd: number; fundingCostUsd: number; servicingCostUsd: number;
  netInterestIncomeUsd: number; netContributionUsd: number; dataStatus: string; productId: string; marketId: string;
}
export interface SubmissionFinalRow {
  submissionId: string; submittedAt: Date; formId: string; responseType: string; linkStatus: string; isDuplicate: boolean;
  sourceCampaignId: string; platform: string; campaignKey: string | null; marketId: string; format: string;
  leadId: string | null; applicationId: string | null; accountId: string | null; customerId: string | null;
}

const SALES_TEAMS: Record<string, string> = {
  Deposits: "Retail Acquisition Team", Cards: "Card Acquisition Pod", Lending: "Consumer Lending Desk",
  Business: "Business Banking Team", Wealth: "Wealth Advisory Desk",
};
function captureChannelFor(opp: Opportunity): string {
  switch (opp.kind) {
    case "paid": return `Paid Digital - ${opp.platform ?? "Web"}`;
    case "email": return "Email";
    case "dm": return "Direct Mail";
    case "call": return "Telephony";
    case "branch": return "Branch Event";
    case "referral": return "Referral";
    case "tv": return "Web - Broadcast Response";
    case "ooh": return "Web - OOH Response";
    case "dooh": return "Web - DOOH Response";
    case "social": return "Social Organic";
    default: return "Web Organic";
  }
}
const SOURCE_SYSTEM_FOR: Record<string, string> = {
  paid: "PAID_ADS", email: "EMAIL", dm: "DIRECT_MAIL", call: "CALL_CENTER", branch: "BRANCH_EVENTS",
  referral: "REFERRAL", tv: "BROADCAST", ooh: "OOH", dooh: "DOOH", social: "SOCIAL", organic: "WEB",
};

export interface FunnelResult {
  leads: CrmLeadRow[];
  applications: ApplicationRow[];
  accounts: AccountRow[];
  relationships: RelationshipRow[];
  submissionsFinal: SubmissionFinalRow[];
}

export function genFunnel(ctx: GenCtx): FunnelResult {
  const leads: CrmLeadRow[] = [];
  const applications: ApplicationRow[] = [];
  const accounts: AccountRow[] = [];
  const relationships: RelationshipRow[] = [];

  // paid submissions (non-duplicate) become funnel opportunities
  const bpByKey = new Map(ctx.campaignBlueprints.map((b) => [b.campaignKey, b]));
  for (const ph of ctx.submissions) {
    if (ph.isDuplicate) continue;
    const bp = ph.campaignKey ? bpByKey.get(ph.campaignKey) : undefined;
    ctx.opportunities.push({
      date: ph.submittedAt, campaignKey: ph.campaignKey, channel: "Paid Digital", platform: ph.platform,
      marketId: ph.marketId, productId: bp?.productCd ?? weighted(PRODUCTS.map((p) => [p.productId, p.weight] as [string, number])),
      quality: bp?.quality ?? 0.9, kind: "paid", sourceRef: ph.submissionId,
    });
  }

  // index paid submissions by (campaignKey|null, nearest date) to link chains
  const submissionByKind = new Map<string, SubmissionFinalRow[]>();
  const pushSub = (k: string, row: SubmissionFinalRow) => {
    const arr = submissionByKind.get(k) ?? [];
    arr.push(row);
    submissionByKind.set(k, arr);
  };

  // create lead + downstream chain for each opportunity
  const opps = [...ctx.opportunities].sort((a, b) => a.date.getTime() - b.date.getTime());
  const leadRateByKind: Record<string, number> = {
    paid: 0.87, email: 0.9, dm: 0.88, call: 1.0, branch: 1.0, referral: 1.0, tv: 0.95, ooh: 0.95, dooh: 0.95, social: 0.9, organic: 0.9,
  };

  for (const opp of opps) {
    const product = PRODUCT_BY_ID[opp.productId];
    if (!product) continue;
    const hasLead = chance(leadRateByKind[opp.kind] ?? 0.9);
    if (!hasLead) continue;

    const leadNumber = nextId(ctx, "lead", "LEAD-", 6);
    const qualified = chance(0.62 * Math.min(1.25, opp.quality));
    const qualificationStatus = qualified ? "Qualified" : weighted([["Disqualified", 0.55], ["Working", 0.45]] as [string, number][]);
    const leadCustomer = chance(0.35) ? pick(ctx.customers).customerId : null;

    // mutable chain entry for paid submissions (linked at whatever stage is reached)
    let chain: SubmissionFinalRow | null = null;
    if (opp.kind === "paid") {
      chain = {
        submissionId: "", submittedAt: opp.date, formId: "", responseType: "Lead Form", linkStatus: "",
        isDuplicate: false, sourceCampaignId: "", platform: opp.platform ?? "", campaignKey: opp.campaignKey,
        marketId: opp.marketId, format: "", leadId: null, applicationId: null, accountId: null, customerId: null,
      };
      pushSub(opp.campaignKey ?? "null", chain);
    }
    if (chain) chain.leadId = leadNumber;

    leads.push({
      leadNumber, campaignKey: opp.campaignKey, sourceCampaignId: opp.campaignKey ? `${opp.campaignKey}` : null,
      campaignSourceSystem: SOURCE_SYSTEM_FOR[opp.kind] ?? "WEB",
      leadCreatedAt: addDays(opp.date, opp.kind === "paid" ? ri(0, 2) : ri(0, 4)),
      productInterest: product.productName, leadChannel: opp.channel,
      leadMarket: MARKET_BY_ID[opp.marketId]?.marketDisplayName ?? "National",
      qualificationStatus, leadScore: qualified ? ri(62, 99) : ri(35, 70),
      salesOwnerTeam: SALES_TEAMS[product.productCategory] ?? "Retail Acquisition Team",
      customerId: leadCustomer, productId: product.productId,
    });

    const appChance = qualified ? product.appRate * Math.min(1.3, opp.quality) : qualificationStatus === "Working" ? 0.08 : 0;
    if (!chance(appChance)) continue;

    const applicationRef = nextId(ctx, "app", "APP-", 6);
    const appDate = addDays(opp.date, ri(3, 16));
    const approved = chance(0.78);
    const applicationStatus = approved ? "Approved" : weighted([["Rejected", 0.55], ["Withdrawn", 0.28], ["Pending", 0.17]] as [string, number][]);
    if (chain) chain.applicationId = applicationRef;
    applications.push({
      applicationRef, campaignKey: opp.campaignKey, productCode: product.productId, appReceivedTs: appDate,
      applicationStatus, captureChannel: captureChannelFor(opp),
      marketCd: opp.marketId, originationBranch: pick(ctx.branchByMarket[opp.marketId] ?? ["BR-GA-01"]),
      requestedAmount: Math.round(product.requestedAmount * rr(0.8, 1.2)),
      customerId: leadCustomer ?? "CUS-ANON", productId: product.productId, marketId: opp.marketId,
    });

    if (!approved || !chance(0.9)) continue;

    const accountRef = nextId(ctx, "acc", "ACC-", 6);
    const openedDate = addDays(appDate, ri(4, 22));
    const funded = chance(product.fundedRate * (0.88 + Math.min(1.2, opp.quality) * 0.12));
    const newToBank = chance(0.7);

    let customerId = leadCustomer;
    if (!customerId) {
      if (newToBank) {
        // create newly acquired customer
        const segId = pickSegmentForProduct(product.productId);
        const custId = `CUS-${String(20001 + ctx.newCustomers.length)}`;
        ctx.newCustomers.push({
          customerId: custId, partyId: `PTY-${String(90001 + ctx.newCustomers.length)}`,
          valueSegment: SEGMENT_BY_ID[segId].segment, relationshipTenureMonths: 0,
          homeMarketCd: opp.marketId, homeBranchCd: pick(ctx.branchByMarket[opp.marketId] ?? ["BR-GA-01"]),
          digitalBankingFlag: chance(0.78), emailOptIn: chance(0.83), smsOptIn: chance(0.6), directMailEligible: chance(0.88),
          contactPreference: weighted([["Email", 5], ["SMS", 3], ["Direct Mail", 1.5], ["In-App", 2]] as [string, number][]),
          customerSince: startOfMonth(openedDate), segmentId: segId, zipCode: pick(ctx.zipPool[opp.marketId] ?? [12345]),
          marketId: opp.marketId, regionId: MARKET_BY_ID[opp.marketId]?.regionId ?? "REG-S",
        });
        customerId = custId;
      } else {
        customerId = pick(ctx.customers).customerId;
      }
    }

    const isLoan = ["Lending", "Cards"].includes(product.productCategory);
    if (chain) { chain.accountId = accountRef; chain.customerId = customerId; }
    accounts.push({
      accountRef, campaignKey: opp.campaignKey, productCd: product.productId, openedDate,
      accountState: funded ? "Active" : "Open - Unfunded", fundedFlag: funded, currencyCd: "USD",
      bookingBranchCode: pick(ctx.branchByMarket[opp.marketId] ?? ["BR-GA-01"]), newToBankFlag: newToBank,
      customerId, productId: product.productId, marketId: opp.marketId,
      initialFundingAmount: Math.round(isLoan ? product.requestedAmount * rr(0.85, 1.0) : product.requestedAmount * rr(0.2, 1.5)),
    });

    if (funded) {
      // relationship monthly value rows
      const customer = [...ctx.newCustomers].find((c) => c.customerId === customerId) ?? ctx.customers.find((c) => c.customerId === customerId);
      const segMult = customer ? SEGMENT_BY_ID[customer.segmentId]?.balMult ?? 1 : 1;
      const baseBalance = product.avgBalance * segMult * rr(0.6, 1.45);
      const months = monthStarts(startOfMonth(openedDate), GLOBAL_END).slice(0, 13);
      months.forEach((ms, mi) => {
        const balance = baseBalance * (1 + 0.016 * mi) * rr(0.94, 1.06);
        const interestIncome = (balance * (product.spreadApr + 0.014)) / 12;
        const fundingCost = (balance * 0.014) / 12;
        const feeIncome = product.monthlyFee * rr(0.7, 1.3);
        const servicing = product.servicingCost * rr(0.75, 1.25);
        relationships.push({
          customerId, accountRef, valueSnapshotMonth: ms, productCode: product.productId,
          avgBalanceUsd: Math.round(balance), interestIncomeUsd: Math.round(interestIncome * 100) / 100,
          feeIncomeUsd: Math.round(feeIncome * 100) / 100, fundingCostUsd: Math.round(fundingCost * 100) / 100,
          servicingCostUsd: Math.round(servicing * 100) / 100,
          netInterestIncomeUsd: Math.round((interestIncome - fundingCost) * 100) / 100,
          netContributionUsd: Math.round((interestIncome - fundingCost + feeIncome - servicing) * 100) / 100,
          dataStatus: "Modeled", productId: product.productId, marketId: opp.marketId,
        });
      });
    }
  }

  // build final paid submission rows (match placeholders to chain results)
  const chainQueues = submissionByKind;
  const submissionsFinal: SubmissionFinalRow[] = ctx.submissions.map((ph) => {
    const key = ph.campaignKey ?? "null";
    const queue = chainQueues.get(key);
    let chain: SubmissionFinalRow | undefined;
    if (queue && queue.length) {
      // match nearest by date
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < queue.length; i++) {
        const dist = Math.abs(queue[i].submittedAt.getTime() - ph.submittedAt.getTime());
        if (dist < bestDist) { bestDist = dist; bestIdx = i; }
      }
      chain = queue.splice(bestIdx, 1)[0];
    }
    const linkStatus = ph.isDuplicate
      ? "Duplicate - Excluded"
      : chain
        ? chain.accountId
          ? "Funded Chain" : chain.applicationId ? "Application Chain" : chain.leadId ? "Lead Chain" : "No CRM Match"
        : "No CRM Match";
    return {
      submissionId: ph.submissionId, submittedAt: ph.submittedAt, formId: ph.formId, responseType: ph.responseType,
      linkStatus, isDuplicate: ph.isDuplicate, sourceCampaignId: ph.sourceCampaignId, platform: ph.platform,
      campaignKey: ph.campaignKey, marketId: ph.marketId, format: ph.format,
      leadId: chain?.leadId ?? null, applicationId: chain?.applicationId ?? null,
      accountId: chain?.accountId ?? null, customerId: chain?.customerId ?? null,
    };
  });

  return { leads, applications, accounts, relationships, submissionsFinal };
}

// ---------------- finance: vendor delivery, invoices, GL, reconciliation ----------------
export interface VendorDeliveryRow {
  sourceTable: string; platform: string; reportDate: Date; campaignKey: string; sourceCampaignId: string;
  deviceType: string; reportedImpressions: number; reportedClicks: number; clickEvent: string; spendAmount: number;
  reportedConversions: number; conversionEvent: string; reportedConversionValue: number; reportedReach: number;
}
export interface InvoiceLineRow {
  invoiceLineId: string; vendorInvoiceNo: string; supplierName: string; campaignKey: string;
  invoicePeriodStart: Date; invoicePeriodEnd: Date; invoiceLineType: string; currencyCode: string;
  poNumber: string; invoiceStatus: string; invoiceReceivedDt: Date; amount: number; taxAmount: number;
}
export interface GlPostingRow {
  postDate: Date; marketingCostCenter: string; campaignKey: string; channelName: string; accountCode: number;
  debitUsd: number; creditUsd: number; postingSource: string; periodLabel: Date;
}
export interface ReconciliationRow {
  financeLinkId: string; currency: string; spendMonth: Date; invoiceNetUsd: number; glPostingCount: number;
  glCampaignCount: number; glNetUsd: number; invoiceMinusGlUsd: number; reconciliationStatus: string; campaignKey: string;
}

const ACCOUNT_CODES: Record<string, number> = {
  Media: 61000, "Service Fee": 61100, Tax: 61500, Credit: 61000,
};

export function genFinance(ctx: GenCtx, campaignChannel: Map<string, string>, campaignPlatform: Map<string, string>) {
  const vendorDelivery: VendorDeliveryRow[] = [];

  // weekly platform-reported delivery (source-system view of paid spend)
  const weekly = new Map<string, { imp: number; clicks: number; spend: number; subs: number; reach: number }>();
  for (const dr of ctx.delivery) {
    const wk = new Date(dr.reportDate);
    wk.setUTCDate(wk.getUTCDate() - wk.getUTCDay());
    const key = `${dr.campaignKey}|${dr.platform}|${wk.toISOString().slice(0, 10)}`;
    const cur = weekly.get(key) ?? { imp: 0, clicks: 0, spend: 0, subs: 0, reach: 0 };
    cur.imp += dr.impressions; cur.clicks += dr.linkClicks; cur.spend += dr.spendUsd; cur.subs += dr.responseSubmissions;
    cur.reach += Math.round(dr.impressions * 0.62);
    weekly.set(key, cur);
  }
  let vdSeq = 0;
  for (const [key, v] of weekly) {
    const [campaignKey, platform, wkStr] = key.split("|");
    const plat = PLATFORM_BY_NAME[platform] ?? PLATFORM_BY_NAME["Google Ads"];
    for (const device of ["desktop", "mobile"] as const) {
      if (device === "mobile" && chance(0.15)) continue;
      const share = device === "desktop" ? rr(0.35, 0.48) : 0;
      const devShare = device === "desktop" ? share : 1 - share;
      vdSeq++;
      vendorDelivery.push({
        sourceTable: plat.sourceTable, platform, reportDate: new Date(wkStr + "T00:00:00.000Z"), campaignKey,
        sourceCampaignId: `${platform.split(" ")[0].toLowerCase().slice(0, 3)}-${ri(10000, 99999)}`, deviceType: device,
        reportedImpressions: Math.round(v.imp * devShare * rr(0.98, 1.02)),
        reportedClicks: Math.round(v.clicks * devShare * rr(0.97, 1.03)), clickEvent: plat.clickEvent,
        spendAmount: Math.round(v.spend * devShare * rr(0.99, 1.01) * 100) / 100,
        reportedConversions: Math.round(v.subs * devShare * rr(0.9, 1.12)),
        conversionEvent: "form_submission", reportedConversionValue: Math.round(v.subs * devShare * rr(40, 320)),
        reportedReach: Math.round(v.reach * devShare),
      });
    }
  }

  // invoices + GL + reconciliation from spend map
  const invoiceLines: InvoiceLineRow[] = [];
  const glPostings: GlPostingRow[] = [];
  const reconciliations: ReconciliationRow[] = [];
  const months = monthStarts(GLOBAL_START, GLOBAL_END);
  const campaignKeys = [...ctx.spendByCampaignMonth.keys()].map((k) => k.split("|")[0]);
  const uniqueCampaigns = [...new Set(campaignKeys)];
  let invSeq = 0;

  for (const ck of uniqueCampaigns) {
    const channel = campaignChannel.get(ck) ?? "Paid Digital";
    if (channel === "Referral") continue; // internal payouts, not vendor invoiced
    for (const ms of months) {
      const spend = ctx.spendByCampaignMonth.get(`${ck}|${monthKey(ms)}`) ?? 0;
      if (spend < 2000) continue;
      invSeq++;
      const platform = campaignPlatform.get(ck);
      const supplier = platform ? PLATFORM_BY_NAME[platform]?.supplier ?? "Media Services Inc" : pick(SUPPLIER_BY_CHANNEL[channel] ?? ["Media Services Inc"]);
      const invoiceNo = `INV-${ms.getUTCFullYear()}-${String(invSeq).padStart(5, "0")}`;
      const periodStart = ms;
      const periodEnd = addDays(addDays(ms, 32), -1) > GLOBAL_END ? GLOBAL_END : addDays(addDays(ms, 32), -1);
      const received = addDays(periodEnd, ri(3, 18));
      const status = weighted([["Paid", 74], ["Pending", 16], ["Disputed", 10]] as [string, number][]);
      const mediaAmount = Math.round(spend * rr(0.97, 1.07));
      const lines: { type: string; amount: number }[] = [{ type: "Media", amount: mediaAmount }];
      if (chance(0.6)) lines.push({ type: "Service Fee", amount: Math.round(mediaAmount * rr(0.04, 0.07)) });
      if (chance(0.35)) lines.push({ type: "Tax", amount: Math.round(mediaAmount * rr(0.05, 0.085)) });
      if (chance(0.08)) lines.push({ type: "Credit", amount: -Math.round(mediaAmount * rr(0.01, 0.04)) });

      const posted = status === "Paid" ? chance(0.94) : chance(0.45);
      let glNet = 0;
      let glCount = 0;
      const invoiceNet = lines.reduce((s, l) => s + l.amount, 0);
      lines.forEach((l, li) => {
        invoiceLines.push({
          invoiceLineId: `IL-${invoiceNo}-${li + 1}`, vendorInvoiceNo: invoiceNo, supplierName: supplier, campaignKey: ck,
          invoicePeriodStart: periodStart, invoicePeriodEnd: periodEnd, invoiceLineType: l.type, currencyCode: "USD",
          poNumber: `PO-${ri(84000, 88999)}`, invoiceStatus: status, invoiceReceivedDt: received,
          amount: Math.round(l.amount * 100) / 100, taxAmount: l.type === "Tax" ? Math.round(l.amount * 100) / 100 : 0,
        });
        if (posted) {
          const postDate = addDays(received, ri(4, 22));
          glCount++;
          const debit = l.amount >= 0 ? l.amount : 0;
          const credit = l.amount < 0 ? -l.amount : 0;
          glNet += debit - credit;
          glPostings.push({
            postDate, marketingCostCenter: `MKT-${channel.replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 8)}`, campaignKey: ck,
            channelName: channel, accountCode: ACCOUNT_CODES[l.type] ?? 61000, debitUsd: Math.round(debit * 100) / 100,
            creditUsd: Math.round(credit * 100) / 100, postingSource: "AP Module", periodLabel: startOfMonth(postDate),
          });
        }
      });
      const variance = Math.round((invoiceNet - glNet) * 100) / 100;
      reconciliations.push({
        financeLinkId: `FIN-${ck}-${monthKey(ms)}`, currency: "USD", spendMonth: ms, invoiceNetUsd: invoiceNet,
        glPostingCount: glCount, glCampaignCount: glCount > 0 ? 1 : 0, glNetUsd: glNet, invoiceMinusGlUsd: variance,
        reconciliationStatus: glCount === 0 ? "Invoice Only - GL Pending"
          : Math.abs(variance) < invoiceNet * 0.01 ? "Matched"
          : Math.abs(variance) < invoiceNet * 0.05 ? "Under Review" : "Variance > 5%",
        campaignKey: ck,
      });
    }
  }

  return { vendorDelivery, invoiceLines, glPostings, reconciliations };
}

// ---------------- brand lift surveys ----------------
export interface BrandSurveyRow {
  surveyWaveId: string; campaignKey: string; surveyDate: Date; marketCode: string; measurementWave: string;
  sampleSize: number; brandAwarenessPct: number; considerationPct: number; messageRecallPct: number;
  collectionMethod: string; sourceNote: string;
}
export function genBrandLift(ctx: GenCtx, brandCampaignKeys: string[]): BrandSurveyRow[] {
  const rows: BrandSurveyRow[] = [];
  for (const ck of brandCampaignKeys) {
    const bp = ctx.campaignBlueprints.find((b) => b.campaignKey === ck);
    if (!bp) continue;
    const waveMarkets = bp.marketScope === "National" ? [...MARKETS].sort(() => rand() - 0.5).slice(0, 3).map((m) => m.stateAbbr) : (bp.markets ?? []).map((m) => MARKET_BY_ID[m].stateAbbr);
    const preAware = rr(26, 42);
    const lift = rr(1.5, bp.channelGroup === "Broadcast" ? 7.5 : 5.5);
    const preConsid = rr(16, 28);
    for (const mkt of waveMarkets) {
      (["Pre", "Mid", "Post"] as const).forEach((wave, wi) => {
        const surveyDate = addDays(d(bp.start), wi === 0 ? -ri(5, 15) : wi === 1 ? Math.floor((new Date(bp.end).getTime() - d(bp.start).getTime()) / 86400000 / 2) : ri(3, 15));
        if (surveyDate > GLOBAL_END || surveyDate < GLOBAL_START) return;
        const f = wave === "Pre" ? 0 : wave === "Mid" ? 0.45 : 1;
        rows.push({
          surveyWaveId: nextId(ctx, "survey", "SW-", 5), campaignKey: ck, surveyDate, marketCode: mkt,
          measurementWave: `${wave}-Wave`, sampleSize: ri(800, 2400),
          brandAwarenessPct: Math.round((preAware + lift * f) * 10) / 10,
          considerationPct: Math.round((preConsid + lift * 0.62 * f) * 10) / 10,
          messageRecallPct: Math.round((rr(12, 20) + rr(10, 26) * f) * 10) / 10,
          collectionMethod: weighted([["Online Panel", 55], ["In-App Survey", 30], ["Mall Intercept", 15]] as [string, number][]),
          sourceNote: "Synthetic survey panel; results are illustrative",
        });
      });
    }
  }
  return rows;
}

// ---------------- sales targets, overrides, fx ----------------
export interface TargetRow { targetMonth: Date; productId: string; marketId: string; targetFundedAccounts: number; targetContributionUsd: number; planVersion: string }
export interface OverrideRow {
  targetMonth: Date; productId: string; marketId: string; planVersion: string; selectedFundedAccounts: number;
  selectedContributionUsd: number; rejectedFundedAccounts: number; rejectedContributionUsd: number; overrideStatus: string; reason: string;
}
export interface FxRow { rateDate: Date; baseCcy: string; quoteCcy: string; rate: number }

export function genTargets(ctx: GenCtx, actualByMonthProductMarket: Map<string, number>): { targets: TargetRow[]; overrides: OverrideRow[]; fx: FxRow[] } {
  const targets: TargetRow[] = [];
  const months = monthStarts(GLOBAL_START, GLOBAL_END);
  const seasonal = [0.82, 0.85, 1.08, 1.02, 1.05, 1.12, 0.95, 0.9, 1.06, 1.0, 0.94, 0.86];
  for (const ms of months) {
    const planVersion = `PLAN-${ms.getUTCFullYear()}-FINAL`;
    const season = seasonal[ms.getUTCMonth()];
    for (const p of PRODUCTS) {
      for (const m of MARKETS) {
        const actual = actualByMonthProductMarket.get(`${monthKey(ms)}|${p.productId}|${m.marketId}`) ?? 0;
        if (actual > 0) {
          const target = Math.max(1, Math.round(actual * season * rr(0.8, 1.24)));
          targets.push({
            targetMonth: ms, productId: p.productId, marketId: m.marketId, targetFundedAccounts: target,
            targetContributionUsd: Math.round(target * p.estimatedValueUsd / 12 * rr(0.9, 1.1)),
            planVersion,
          });
        } else if (chance(0.18)) {
          // long-tail combos carry a small stretch target
          const target = ri(1, 2);
          targets.push({
            targetMonth: ms, productId: p.productId, marketId: m.marketId, targetFundedAccounts: target,
            targetContributionUsd: Math.round(target * p.estimatedValueUsd / 12 * rr(0.9, 1.1)),
            planVersion,
          });
        }
      }
    }
  }

  const overrides: OverrideRow[] = [];
  const reasons = [
    "Regional campaign extension approved by FP&A", "Seasonal demand adjustment - holiday pull-forward",
    "Market headwind - housing inventory low", "Upward revision after Q overperformance",
    "Insufficient finance evidence for revision", "Rejected - target already reflects latest plan cycle",
    "Branch leadership request - seminar series added", "Rejected - no supporting pipeline data",
  ];
  const ovrMonths = monthStarts(addDays(GLOBAL_START, 90), GLOBAL_END);
  for (let i = 0; i < 44; i++) {
    const ms = pick(ovrMonths);
    const p = pick(PRODUCTS);
    const m = pick(MARKETS);
    const approved = chance(0.55);
    overrides.push({
      targetMonth: ms, productId: p.productId, marketId: m.marketId, planVersion: `PLAN-${ms.getUTCFullYear()}-FINAL`,
      selectedFundedAccounts: approved ? ri(2, 14) : 0, selectedContributionUsd: approved ? Math.round(ri(500, 9000)) : 0,
      rejectedFundedAccounts: approved ? 0 : ri(2, 14), rejectedContributionUsd: approved ? 0 : Math.round(ri(500, 9000)),
      overrideStatus: approved ? "Approved" : "Rejected", reason: pick(reasons),
    });
  }

  const fx: FxRow[] = [];
  const currencies: [string, number][] = [["EUR", 0.922], ["GBP", 0.788], ["CAD", 1.358], ["AUD", 1.512], ["INR", 83.4], ["JPY", 151.2]];
  for (const ms of months) {
    for (const [ccy, base] of currencies) {
      fx.push({ rateDate: ms, baseCcy: "USD", quoteCcy: ccy, rate: Math.round(base * rr(0.97, 1.03) * 1000) / 1000 });
    }
  }
  return { targets, overrides, fx };
}

// ---------------- e-commerce ----------------
export interface EcomOrderRow {
  orderId: string; campaignKey: string | null; gaSessionId: string; customerRef: string; orderTs: Date;
  orderStatus: string; currency: string; paymentMethod: string; shipZip: number; utmCampaign: string | null;
  couponCode: string | null; orderTotal: number; taxAmount: number; shippingAmount: number;
}
export interface EcomItemRow { orderItemId: string; orderId: string; sku: string; quantity: number; unitPrice: number; lineDiscount: number; salePrice: number }

export function genEcom(ctx: GenCtx, ecomSkus: { sku: string; productName: string; category: string; brand: string; listPriceUsd: number; unitCostUsd: number }[]): { orders: EcomOrderRow[]; items: EcomItemRow[] } {
  const orders: EcomOrderRow[] = [];
  const items: EcomItemRow[] = [];
  const ecomBps = ctx.campaignBlueprints.filter((bp) => bp.channelGroup === "E-Commerce");
  const categoryAffinity: Record<string, string[]> = {
    "CMP-9001": ["Apparel", "Helmets", "Accessories"],
    "CMP-9002": ["Parts", "Maintenance"],
    "CMP-9003": ["Apparel", "Electronics", "Accessories", "Helmets", "Parts", "Maintenance"],
    "CMP-9004": ["Accessories", "Electronics", "Parts"],
  };
  const coupons = ["RIDE10", "SPRING24", "GEARUP15", "HOLIDAY20"];

  const orderCount = 3000;
  for (let i = 0; i < orderCount; i++) {
    const bp = weighted(ecomBps.map((b) => [b, b.budget] as [(typeof ecomBps)[number], number]));
    const span = Math.min(d(bp.end).getTime(), GLOBAL_END.getTime()) - d(bp.start).getTime();
    const orderTs = new Date(d(bp.start).getTime() + rand() * span);
    const status = weighted([["Completed", 78], ["Cancelled", 6], ["Returned", 7], ["Refunded", 5], ["Pending", 4]] as [string, number][]);
    const hasCoupon = chance(0.28);
    const coupon = hasCoupon ? pick(coupons) : null;
    const couponPct = coupon === "RIDE10" ? 0.1 : coupon === "SPRING24" ? 0.12 : coupon === "GEARUP15" ? 0.15 : 0.2;

    const affinities = categoryAffinity[bp.campaignKey] ?? ["Apparel", "Parts"];
    const skuPool = ecomSkus.filter((s) => affinities.includes(s.category));
    const pool = skuPool.length ? skuPool : ecomSkus;
    const itemCount = weighted([[1, 55], [2, 30], [3, 15]] as [number, number][]);
    let itemsSubtotal = 0;
    const itemRows: EcomItemRow[] = [];
    for (let it = 0; it < itemCount; it++) {
      const sku = pick(pool);
      const qty = weighted([[1, 75], [2, 25]] as [number, number][]);
      const unitPrice = Math.round(sku.listPriceUsd * rr(0.92, 1.0) * 100) / 100;
      const grossLine = unitPrice * qty;
      const lineDiscount = hasCoupon ? Math.round(grossLine * couponPct * 100) / 100 : 0;
      const salePrice = Math.round((grossLine - lineDiscount) * 100) / 100;
      itemsSubtotal += salePrice;
      itemRows.push({
        orderItemId: `OI-${String(i + 1).padStart(5, "0")}-${it + 1}`, orderId: `ORD-${String(i + 1).padStart(5, "0")}`,
        sku: sku.sku, quantity: qty, unitPrice, lineDiscount, salePrice,
      });
    }
    const shipping = itemsSubtotal > 150 || chance(0.2) ? 0 : Math.round(rr(5.99, 24.99) * 100) / 100;
    const tax = Math.round(itemsSubtotal * 0.07 * 100) / 100;
    orders.push({
      orderId: `ORD-${String(i + 1).padStart(5, "0")}`, campaignKey: bp.campaignKey,
      gaSessionId: `GS-${ri(1000000, 9999999)}`, customerRef: chance(0.4) ? pick(ctx.customers).customerId : `WEB-${ri(10000, 99999)}`,
      orderTs, orderStatus: status, currency: "USD",
      paymentMethod: weighted([["Card", 62], ["PayPal", 22], ["Apple Pay", 10], ["Financing", 6]] as [string, number][]),
      shipZip: pick(ctx.zipPool[pick(MARKETS).marketId] ?? [12345]), utmCampaign: bp.campaignName,
      couponCode: coupon, orderTotal: Math.round((itemsSubtotal + shipping + tax) * 100) / 100,
      taxAmount: tax, shippingAmount: shipping,
    });
    items.push(...itemRows);
  }
  return { orders, items };
}

// ---------------- experiments ----------------
export interface ExperimentRow {
  experimentId: string; experimentName: string; hypothesis: string; primaryMetric: string; campaignKey: string;
  variantId: string; variant: string; allocationPct: number; beginDate: Date; endDate: Date; status: string;
  ownerTeam: string; eligibleUnits: number; convertedUnits: number;
}
export function genExperiments(ctx: GenCtx): ExperimentRow[] {
  const defs = [
    { id: "EXP-001", name: "Checking Landing Page Hero Test", hyp: "A benefits-first hero section increases landing page conversion versus the control headline", metric: "Landing Page Conversion", ck: "CMP-1001", lift: 0.14, status: "Completed", team: "Digital Experience", start: "2024-02-15", end: "2024-03-20", base: 0.038, eligible: 18000 },
    { id: "EXP-002", name: "Savings Rate Headline Test", hyp: "Leading with the APY rate in the headline lifts form starts", metric: "Form Start Rate", ck: "CMP-1002", lift: 0.08, status: "Completed", team: "Digital Experience", start: "2024-04-01", end: "2024-05-05", base: 0.045, eligible: 16000 },
    { id: "EXP-003", name: "Mortgage Calculator Placement", hyp: "Embedding the calculator above the fold drives more pre-qualifications", metric: "Pre-Qual Completion", ck: "CMP-1005", lift: 0.17, status: "Completed", team: "Lending Digital", start: "2024-07-01", end: "2024-08-15", base: 0.021, eligible: 9500, variants: 3 },
    { id: "EXP-004", name: "Onboarding Email Subject Lines", hyp: "A benefit-led subject line outperforms the generic welcome subject", metric: "Email Click Rate", ck: "CMP-2001", lift: 0.11, status: "Completed", team: "CRM Marketing", start: "2024-03-01", end: "2024-04-10", base: 0.042, eligible: 42000 },
    { id: "EXP-005", name: "Card Benefits Carousel vs Static", hyp: "An interactive benefits carousel increases card applications", metric: "Application Start Rate", ck: "CMP-1004", lift: -0.04, status: "Completed", team: "Card Marketing", start: "2024-06-01", end: "2024-07-01", base: 0.031, eligible: 14000 },
    { id: "EXP-006", name: "Rate Alert Form Length", hyp: "A shorter 3-field form lifts submission rate on rate alerts", metric: "Form Submission Rate", ck: "CMP-1010", lift: 0.21, status: "Completed", team: "Lending Digital", start: "2025-01-15", end: "2025-02-20", base: 0.052, eligible: 21000 },
    { id: "EXP-007", name: "CD TikTok Creative Hook", hyp: "A trend-led opening hook improves CD landing conversion", metric: "Landing Page Conversion", ck: "CMP-1007", lift: -0.07, status: "Completed", team: "Social Studio", start: "2024-10-01", end: "2024-11-01", base: 0.026, eligible: 24000 },
    { id: "EXP-008", name: "Mortgage Email CTA Copy", hyp: "Action-oriented CTA copy lifts mortgage email clicks", metric: "Email Click Rate", ck: "CMP-2003", lift: 0.06, status: "Completed", team: "CRM Marketing", start: "2024-08-01", end: "2024-09-01", base: 0.038, eligible: 36000 },
    { id: "EXP-009", name: "Switch Bonus $200 vs $300", hyp: "A higher switch bonus increases funded checking accounts", metric: "Funded Account Rate", ck: "CMP-1013", lift: 0.09, status: "Completed", team: "Retail Marketing", start: "2025-03-15", end: "2025-04-30", base: 0.144, eligible: 12000 },
    { id: "EXP-010", name: "OOH QR Placement Test", hyp: "Bottom-right QR placement scans better than centered", metric: "QR Scan Rate", ck: "CMP-4003", lift: 0.03, status: "Completed", team: "Brand Studio", start: "2025-03-01", end: "2025-05-01", base: 0.031, eligible: 8000 },
    { id: "EXP-011", name: "Wealth LP Trust Badges", hyp: "Adding press and ratings badges above the fold lifts advisory inquiries", metric: "Inquiry Rate", ck: "CMP-1011", lift: 0.13, status: "Completed", team: "Wealth Marketing", start: "2025-02-15", end: "2025-04-15", base: 0.018, eligible: 8800 },
    { id: "EXP-012", name: "Travel Card Video 15s vs 30s", hyp: "A 15-second cut drives better completion and clicks", metric: "Video Click-Through", ck: "CMP-1016", lift: 0.05, status: "Running", team: "Card Marketing", start: "2025-05-01", end: "2025-06-30", base: 0.012, eligible: 15000 },
  ];
  const rows: ExperimentRow[] = [];
  for (const e of defs) {
    const variantCount = e.variants ?? 2;
    const alloc = variantCount === 3 ? [34, 33, 33] : [50, 50];
    for (let v = 0; v < variantCount; v++) {
      const isControl = v === 0;
      const liftF = isControl ? 0 : e.lift * (v === 2 ? 0.55 : 1);
      const rate = e.base * (1 + liftF) * rr(0.96, 1.04);
      const eligible = Math.round(e.eligible * (alloc[v] / 100) * rr(0.97, 1.03));
      rows.push({
        experimentId: e.id, experimentName: e.name, hypothesis: e.hyp, primaryMetric: e.metric, campaignKey: e.ck,
        variantId: `${e.id}-V${v + 1}`, variant: isControl ? "Control" : `Treatment ${v}`,
        allocationPct: alloc[v], beginDate: d(e.start), endDate: d(e.end), status: e.status, ownerTeam: e.team,
        eligibleUnits: eligible, convertedUnits: Math.round(eligible * rate),
      });
    }
  }
  return rows;
}
