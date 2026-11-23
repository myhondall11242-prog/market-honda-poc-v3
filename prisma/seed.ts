// ============================================================
// Main seed orchestrator: generate -> marts -> governance -> insert
// Run: bun prisma/seed.ts
// ============================================================
import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";
import {
  GLOBAL_END, GLOBAL_START, MARKET_BY_ID, monthKey, monthStarts, pick, ri, rr, chance, sha256ish, startOfMonth, weighted, d,
} from "./seed-support";
import { genDimensions, genPaidMedia, genEmailSocial, genWebSessions, genOffline, nextId, GenCtx } from "./seed-generate";
import {
  genFunnel, genFinance, genBrandLift, genTargets, genEcom, genExperiments,
} from "./seed-generate2";

const db = new PrismaClient();

function groupBy<T>(rows: T[], key: (r: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    const arr = m.get(k) ?? [];
    arr.push(r);
    m.set(k, arr);
  }
  return m;
}

// ---------- table metadata from the uploaded gold schema CSV ----------
interface CsvRow { tableName: string; columnName: string; dataType: string }
function readSchemaCsv(): CsvRow[] {
  const p = path.join(__dirname, "data", "gold-schema.csv");
  const lines = fs.readFileSync(p, "utf-8").split(/\r?\n/).filter(Boolean);
  const out: CsvRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(",");
    if (parts.length >= 4) out.push({ tableName: parts[1], columnName: parts[2], dataType: parts[3] });
  }
  return out;
}

function kindFor(table: string): string {
  if (table.startsWith("dim_")) return "Dimension";
  if (table.startsWith("fact_")) return "Fact";
  if (table.startsWith("mart_")) return "Mart";
  if (table.startsWith("bridge_")) return "Bridge";
  if (table.startsWith("audit_")) return "Audit";
  if (table.startsWith("gold_")) return "Metadata";
  if (table.startsWith("ref_")) return "Reference";
  return "Metadata";
}
function domainFor(table: string): string {
  if (table.startsWith("dim_")) return "Conformed Dimensions";
  if (table.startsWith("mart_")) return "Consumption Marts";
  if (table.startsWith("audit_") || table.startsWith("bridge_")) return "Identity & Campaign Resolution";
  if (table.startsWith("gold_") || table.startsWith("ref_")) return "Platform Metadata";
  const map: [string, string][] = [
    ["paid", "Marketing Performance"], ["vendor_delivery", "Marketing Performance"],
    ["web", "Digital Engagement"], ["email", "Digital Engagement"], ["social", "Digital Engagement"], ["mobile", "Digital Engagement"],
    ["direct_mail", "Omnichannel"], ["billboard", "Omnichannel"], ["dooh", "Omnichannel"], ["broadcast", "Omnichannel"],
    ["call", "Omnichannel"], ["branch", "Omnichannel"], ["referral", "Omnichannel"], ["offline", "Omnichannel"], ["programmatic", "Omnichannel"],
    ["crm", "Customer Acquisition"], ["banking", "Customer Acquisition"], ["consent", "Customer Acquisition"],
    ["relationship", "Revenue & Contribution"],
    ["invoice", "Finance Reconciliation"], ["gl_posting", "Finance Reconciliation"], ["finance", "Finance Reconciliation"],
    ["sales_target", "Planning & Targets"],
    ["brand", "Brand & Advanced"], ["experiment", "Experimentation"],
    ["ecom", "E-Commerce"],
  ];
  for (const [k, v] of map) if (table.includes(k)) return v;
  return "Core";
}
function hashCount(s: string, salt = 7): number {
  let h = salt;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003;
  return h;
}

const GRAINS: Record<string, string> = {
  dim_campaign: "campaign_key", dim_customer: "customer_id", dim_product: "product_id", dim_date: "calendar_date",
  dim_market: "market_id", dim_region: "region_id", dim_branch: "branch_code", dim_customer_segment: "segment_id",
  dim_ecom_product: "sku", dim_paid_ad: "ad_id",
  fact_paid_ad_delivery_daily: "ad_id, report_date", fact_paid_submission: "submission_id", fact_paid_reach_window: "ad_id, window_type",
  fact_web_session: "ga_session_id", fact_email_daily: "cmpgn_id, send_dt", fact_social_post_snapshot: "post_key",
  fact_crm_lead: "lead_number", fact_banking_application: "application_ref", fact_banking_account: "relationship_account_ref",
  fact_banking_relationship_monthly: "relationship_account_ref, value_snapshot_month",
  fact_direct_mail_order: "order_no", fact_direct_mail_fulfillment: "recipient_job_id", fact_direct_mail_response: "response_key",
  fact_billboard_booking: "booking_ref", fact_billboard_delivery: "vendor_report_id",
  fact_dooh_order: "order_id", fact_dooh_play: "play_log_key",
  fact_broadcast_plan_line: "media_plan_line", fact_broadcast_as_run: "as_run_id",
  fact_call: "call_id", fact_branch_event: "event_code", fact_branch_registration: "registration_id", fact_referral: "referral_event_id",
  fact_vendor_delivery: "source_table, report_date, breakdown_key", fact_vendor_invoice_line: "invoice_line_id",
  fact_marketing_gl_posting: "gl_batch_id, post_date, account_code", fact_demo_finance_reconciliation: "finance_link_id",
  fact_brand_lift_survey: "survey_wave_id", fact_sales_target_monthly: "target_month, product_id, market_id, plan_version",
  fact_ecom_order: "order_id", fact_ecom_order_item: "order_item_id", dim_demo_experiment_variant: "experiment_id, variant_id",
  mart_demo_submission_funnel: "campaign_key, submission_month", mart_new_funded_customers_monthly: "acquisition_month, product_id, market_id, segment_id",
  mart_demo_relationship_value_monthly: "campaign_key, value_month, product_id, market_id",
  mart_sales_target_attainment_monthly: "target_month, product_id, market_id",
  mart_direct_mail_performance_monthly: "mail_month, campaign, addr_market",
  mart_offline_activity_monthly: "observation_month, source_channel, campaign, metric",
  mart_campaign_attribution_coverage: "report_month, platform, resolution_status",
  gold_entity_catalog: "gold_table", gold_mart_catalog: "mart_table", schema_column: "table_name, column_name",
};

async function insertAll(model: { createMany: (a: { data: unknown[] }) => Promise<unknown> }, rows: unknown[], label: string, chunk = 800) {
  for (let i = 0; i < rows.length; i += chunk) {
    await model.createMany({ data: rows.slice(i, i + chunk) });
  }
  console.log(`  ${label}: ${rows.length} rows`);
}

async function main() {
  const t0 = Date.now();
  console.log("Seeding gold layer (deterministic synthetic data)...");

  // ---------- wipe ----------
  console.log("Clearing existing data...");
  await db.schemaColumn.deleteMany();
  await db.refSalesTargetOverride.deleteMany();
  await db.refFxRate.deleteMany();
  await db.refSourceAcceptanceCheck.deleteMany();
  await db.bridgeCampaignSource.deleteMany();
  await db.bridgeCampaignApproved.deleteMany();
  await db.auditUnresolvedCampaignId.deleteMany();
  await db.auditCampaignCrosswalk.deleteMany();
  await db.goldSourceCoverage.deleteMany();
  await db.goldUseCaseTable.deleteMany();
  await db.goldMartCatalog.deleteMany();
  await db.goldEntityCatalog.deleteMany();
  await db.attributionCoverageMart.deleteMany();
  await db.campaignSpendMonthly.deleteMany();
  await db.offlineActivityMart.deleteMany();
  await db.directMailPerformanceMart.deleteMany();
  await db.salesTargetAttainmentMart.deleteMany();
  await db.relationshipValueMart.deleteMany();
  await db.newFundedCustomersMart.deleteMany();
  await db.submissionFunnelMart.deleteMany();
  await db.experimentVariant.deleteMany();
  await db.ecomOrderItem.deleteMany();
  await db.ecomOrder.deleteMany();
  await db.salesTargetMonthly.deleteMany();
  await db.brandLiftSurvey.deleteMany();
  await db.financeReconciliation.deleteMany();
  await db.marketingGlPosting.deleteMany();
  await db.vendorInvoiceLine.deleteMany();
  await db.vendorDelivery.deleteMany();
  await db.referral.deleteMany();
  await db.branchRegistration.deleteMany();
  await db.branchEvent.deleteMany();
  await db.callRecord.deleteMany();
  await db.broadcastAsRun.deleteMany();
  await db.broadcastPlanLine.deleteMany();
  await db.doohPlay.deleteMany();
  await db.doohOrder.deleteMany();
  await db.billboardDelivery.deleteMany();
  await db.billboardBooking.deleteMany();
  await db.directMailResponse.deleteMany();
  await db.directMailFulfillment.deleteMany();
  await db.directMailOrder.deleteMany();
  await db.relationshipMonthly.deleteMany();
  await db.bankingAccount.deleteMany();
  await db.bankingApplication.deleteMany();
  await db.crmLead.deleteMany();
  await db.paidSubmission.deleteMany();
  await db.paidAdDeliveryDaily.deleteMany();
  await db.socialPostSnapshot.deleteMany();
  await db.emailDaily.deleteMany();
  await db.webSession.deleteMany();
  await db.ecomProduct.deleteMany();
  await db.dateDim.deleteMany();
  await db.branch.deleteMany();
  await db.customer.deleteMany();
  await db.customerSegment.deleteMany();
  await db.region.deleteMany();
  await db.market.deleteMany();
  await db.product.deleteMany();
  await db.campaign.deleteMany();

  // ---------- generate ----------
  console.log("Generating dimensions...");
  const dims = genDimensions();
  const ctx: GenCtx = {
    campaigns: dims.campaigns, customers: dims.customers, newCustomers: [], delivery: [], submissions: [],
    opportunities: [], spendByCampaignMonth: new Map(), zipPool: dims.zipPool, branchByMarket: dims.branchByMarket,
    seq: dims.seq, campaignBlueprints: dims.campaignBlueprints, sourceCampaignIds: {},
  };

  console.log("Generating paid media delivery & submissions...");
  genPaidMedia(ctx);
  console.log(`  delivery rows: ${ctx.delivery.length}, submission placeholders: ${ctx.submissions.length}`);

  console.log("Generating email & social...");
  const { emailRows, socialRows } = genEmailSocial(ctx);

  console.log("Generating offline channels...");
  const offline = genOffline(ctx);
  console.log(`  opportunities total: ${ctx.opportunities.length}`);

  console.log("Generating web sessions...");
  const webSessions = genWebSessions(ctx);

  console.log("Generating funnel (leads -> applications -> accounts -> relationship value)...");
  const funnel = genFunnel(ctx);
  console.log(`  leads: ${funnel.leads.length}, applications: ${funnel.applications.length}, accounts: ${funnel.accounts.length}, relationships: ${funnel.relationships.length}`);

  const campaignChannel = new Map(ctx.campaigns.map((c) => [c.campaignKey, c.channelGroup]));
  const campaignPlatform = new Map(ctx.campaigns.map((c) => [c.campaignKey, c.platform ?? null]));
  const campaignTitle = new Map(ctx.campaigns.map((c) => [c.campaignKey, c.campaignTitle]));

  console.log("Generating finance (vendor delivery, invoices, GL, reconciliation)...");
  const finance = genFinance(ctx, campaignChannel, campaignPlatform);

  console.log("Generating brand lift surveys...");
  const brandCampaignKeys = ["CMP-4001", "CMP-5001", "CMP-6001", "CMP-6002", "CMP-6003", "CMP-8201", "CMP-8202", "CMP-1017", "CMP-5002", "CMP-4002", "CMP-4003"];
  const brandRows = genBrandLift(ctx, brandCampaignKeys);

  // actual funded accounts by month/product/market (for targets)
  const actualKey = (m: string, p: string, mk: string) => `${m}|${p}|${mk}`;
  const actualFunded = new Map<string, number>();
  const actualOpened = new Map<string, number>();
  for (const a of funnel.accounts) {
    const mk = actualKey(monthKey(a.openedDate), a.productId, a.marketId);
    actualOpened.set(mk, (actualOpened.get(mk) ?? 0) + 1);
    if (a.fundedFlag) actualFunded.set(mk, (actualFunded.get(mk) ?? 0) + 1);
  }

  console.log("Generating sales targets & overrides & FX...");
  const { targets, overrides, fx } = genTargets(ctx, actualFunded);

  console.log("Generating e-commerce...");
  const ecom = genEcom(ctx, dims.ecomProductRows);

  console.log("Generating experiments...");
  const experimentRows = genExperiments(ctx);

  // ---------- marts ----------
  console.log("Computing gold marts...");

  // mart_demo_submission_funnel
  const leadQualById = new Map(funnel.leads.map((l) => [l.leadNumber, l.qualificationStatus]));
  const appStatusById = new Map(funnel.applications.map((a) => [a.applicationRef, a.applicationStatus]));
  const accFundedById = new Map(funnel.accounts.map((a) => [a.accountRef, a.fundedFlag]));
  const funnelMart = [...groupBy(funnel.submissionsFinal, (s) => `${s.campaignKey ?? "UNATTRIBUTED"}|${monthKey(s.submittedAt)}`)].map(([k, rows]) => {
    const [ck, mk] = k.split("|");
    const eligible = rows.filter((r) => !r.isDuplicate);
    return {
      campaignKey: ck, campaignName: campaignTitle.get(ck) ?? "Unattributed", submissionMonth: startOfMonth(d(`${mk}-01`)),
      platform: campaignPlatform.get(ck) ?? "Cross-Channel", submissions: rows.length,
      duplicateSubmissions: rows.length - eligible.length, eligibleSubmissions: eligible.length,
      withoutCrmMatch: eligible.filter((r) => !r.leadId).length,
      withLeads: eligible.filter((r) => r.leadId).length,
      withQualifiedLeads: eligible.filter((r) => r.leadId && leadQualById.get(r.leadId) === "Qualified").length,
      withApplications: eligible.filter((r) => r.applicationId).length,
      withApprovedApplications: eligible.filter((r) => r.applicationId && appStatusById.get(r.applicationId) === "Approved").length,
      withOpenedAccounts: eligible.filter((r) => r.accountId).length,
      withFundedAccounts: eligible.filter((r) => r.accountId && accFundedById.get(r.accountId)).length,
    };
  });

  // mart_new_funded_customers_monthly
  const customerSegment = new Map([...dims.customers, ...ctx.newCustomers].map((c) => [c.customerId, c.segmentId]));
  const newFundedMart = [...groupBy(funnel.accounts.filter((a) => a.fundedFlag && a.newToBankFlag), (a) => `${monthKey(a.openedDate)}|${a.productId}|${a.marketId}|${customerSegment.get(a.customerId) ?? "SEG-01"}|${a.campaignKey ?? "UNATTRIBUTED"}`)]
    .map(([k, rows]) => {
      const [mk, pid, mid, sid, ck] = k.split("|");
      return {
        acquisitionMonth: startOfMonth(d(`${mk}-01`)), productId: pid, marketId: mid, segmentId: sid, campaignKey: ck,
        newFundedCustomers: rows.length,
      };
    });

  // mart_demo_relationship_value_monthly
  const accountByKey = new Map(funnel.accounts.map((a) => [a.accountRef, a]));
  const relValueMart = [...groupBy(funnel.relationships, (r) => `${accountByKey.get(r.accountRef)?.campaignKey ?? "UNATTRIBUTED"}|${monthKey(r.valueSnapshotMonth)}|${r.productId}|${r.marketId}`)]
    .map(([k, rows]) => {
      const [ck, mk, pid, mid] = k.split("|");
      return {
        campaignKey: ck, campaignName: campaignTitle.get(ck) ?? "Unattributed", valueMonth: startOfMonth(d(`${mk}-01`)),
        productId: pid, marketId: mid, valueStatus: "Observed", observedAccounts: new Set(rows.map((r) => r.accountRef)).size,
        netInterestIncomeUsd: Math.round(rows.reduce((s, r) => s + r.netInterestIncomeUsd, 0) * 100) / 100,
        netContributionUsd: Math.round(rows.reduce((s, r) => s + r.netContributionUsd, 0) * 100) / 100,
      };
    });

  // mart_sales_target_attainment_monthly
  const attainmentMart = targets.map((t) => {
    const mk = actualKey(monthKey(t.targetMonth), t.productId, t.marketId);
    const opened = actualOpened.get(mk) ?? 0;
    const funded = actualFunded.get(mk) ?? 0;
    return {
      targetMonth: t.targetMonth, productId: t.productId, marketId: t.marketId, planVersion: t.planVersion,
      targetFundedAccounts: t.targetFundedAccounts, targetContributionUsd: t.targetContributionUsd,
      openedAccounts: opened, fundedAccounts: funded, fundedAccountGap: t.targetFundedAccounts - funded,
      fundedAccountAttainment: Math.min(3, Math.round((funded / t.targetFundedAccounts) * 1000) / 1000),
    };
  });

  // mart_direct_mail_performance_monthly
  const dmRespByJob = new Map(offline.dmResponses.map((r) => [r.recipientJobId, r]));
  const dmPerfMart = [...groupBy(offline.dmFulfillment, (f) => `${monthKey(f.mailDate)}|${f.campaignKey}|${f.addrMarket}`)]
    .map(([k, rows]) => {
      const [mk, ck, market] = k.split("|");
      const delivered = rows.filter((r) => r.mailStatus === "Delivered");
      return {
        mailMonth: startOfMonth(d(`${mk}-01`)), campaignKey: ck, addrMarket: market, mailJobs: rows.length,
        deliveredJobs: delivered.length, deliveredJobsWithResponse: delivered.filter((r) => r.responded).length,
        deliveredJobsWithQrScan: delivered.filter((r) => r.qrScanned).length,
        linkedResponseEvents: delivered.filter((r) => r.responded).length,
        postageUsd: Math.round(rows.reduce((s, r) => s + r.postageUsd, 0) * 100) / 100,
      };
    });

  // mart_offline_activity_monthly
  const offlineMartRows: { observationMonth: Date; sourceChannel: string; campaignKey: string; geographyValue: string; metric: string; metricValue: number }[] = [];
  {
    const dmMonthly = groupBy(offline.dmFulfillment.filter((f) => f.mailStatus === "Delivered"), (f) => `${monthKey(f.mailDate)}|${f.campaignKey}`);
    for (const [k, rows] of dmMonthly) {
      const [mk, ck] = k.split("|");
      offlineMartRows.push({ observationMonth: startOfMonth(d(`${mk}-01`)), sourceChannel: "Direct Mail", campaignKey: ck, geographyValue: "All Markets", metric: "mail_pieces_delivered", metricValue: rows.length });
      offlineMartRows.push({ observationMonth: startOfMonth(d(`${mk}-01`)), sourceChannel: "Direct Mail", campaignKey: ck, geographyValue: "All Markets", metric: "responses", metricValue: rows.filter((r) => r.responded).length });
    }
    const bbMonthly = groupBy(offline.billboardDelivery, (b) => `${monthKey(b.weekStart)}|${b.campaignKey}`);
    for (const [k, rows] of bbMonthly) {
      const [mk, ck] = k.split("|");
      offlineMartRows.push({ observationMonth: startOfMonth(d(`${mk}-01`)), sourceChannel: "OOH", campaignKey: ck, geographyValue: "All Markets", metric: "billboard_impressions", metricValue: rows.reduce((s, r) => s + r.reportedImpressions, 0) });
    }
    const doohMonthly = groupBy(offline.doohPlays, (b) => `${monthKey(b.playWeek)}|${b.campaignKey}`);
    for (const [k, rows] of doohMonthly) {
      const [mk, ck] = k.split("|");
      offlineMartRows.push({ observationMonth: startOfMonth(d(`${mk}-01`)), sourceChannel: "DOOH", campaignKey: ck, geographyValue: "All Markets", metric: "dooh_plays", metricValue: rows.reduce((s, r) => s + r.playCount, 0) });
    }
    const tvAired = offline.broadcastAsRun.filter((b) => b.airStatus === "Aired");
    const tvMonthly = groupBy(tvAired, (b) => `${monthKey(b.actualTime)}|${b.campaignKey}`);
    for (const [k, rows] of tvMonthly) {
      const [mk, ck] = k.split("|");
      offlineMartRows.push({ observationMonth: startOfMonth(d(`${mk}-01`)), sourceChannel: "Broadcast", campaignKey: ck, geographyValue: "All Markets", metric: "tv_spots_aired", metricValue: rows.length });
      offlineMartRows.push({ observationMonth: startOfMonth(d(`${mk}-01`)), sourceChannel: "Broadcast", campaignKey: ck, geographyValue: "All Markets", metric: "tv_estimated_reach", metricValue: rows.reduce((s, r) => s + r.estimatedReach, 0) });
    }
    const callMonthly = groupBy(offline.calls, (c) => `${monthKey(c.callStartTime)}|${c.campaignKey ?? "CMP-8001"}`);
    for (const [k, rows] of callMonthly) {
      const [mk, ck] = k.split("|");
      offlineMartRows.push({ observationMonth: startOfMonth(d(`${mk}-01`)), sourceChannel: "Call Center", campaignKey: ck, geographyValue: "All Markets", metric: "calls_connected", metricValue: rows.filter((r) => r.disposition === "Connected" || r.disposition === "Converted").length });
    }
    const attMonthly = groupBy(offline.branchRegs.filter((r) => r.attendanceStatus === "Attended"), (r) => `${monthKey(r.registrationDate)}|${r.campaignKey ?? "CMP-7001"}`);
    for (const [k, rows] of attMonthly) {
      const [mk, ck] = k.split("|");
      offlineMartRows.push({ observationMonth: startOfMonth(d(`${mk}-01`)), sourceChannel: "Branch", campaignKey: ck, geographyValue: "All Markets", metric: "branch_attendees", metricValue: rows.length });
    }
  }

  // mart_campaign_attribution_coverage
  const coverageMart: { reportMonth: Date; platform: string; currency: string; campaignResolutionStatus: string; sourceRowCount: number; distinctSourceCampaigns: number; spendAmount: number }[] = [];
  {
    const vdMonthly = groupBy(finance.vendorDelivery, (v) => `${monthKey(v.reportDate)}|${v.platform}`);
    for (const [k, rows] of vdMonthly) {
      const [mk, platform] = k.split("|");
      const spend = rows.reduce((s, r) => s + r.spendAmount, 0);
      const distinct = new Set(rows.map((r) => r.sourceCampaignId)).size;
      const splits: [string, number][] = [["resolved", 0.88], ["proposed", 0.07], ["pending", 0.05]];
      for (const [status, share] of splits) {
        if (status === "pending" && !chance(0.7)) continue;
        coverageMart.push({
          reportMonth: startOfMonth(d(`${mk}-01`)), platform, currency: "USD", campaignResolutionStatus: status,
          sourceRowCount: Math.max(1, Math.round(rows.length * share)), distinctSourceCampaigns: Math.max(1, Math.round(distinct * share)),
          spendAmount: Math.round(spend * share * 100) / 100,
        });
      }
    }
  }

  // fact_campaign_spend_monthly — single source of truth for marketing spend
  const spendRows = [...ctx.spendByCampaignMonth.entries()].map(([k, v]) => {
    const [ck, mk] = k.split("|");
    return {
      campaignKey: ck, spendMonth: startOfMonth(d(`${mk}-01`)),
      channelGroup: campaignChannel.get(ck) ?? "Paid Digital", platform: campaignPlatform.get(ck) ?? null,
      spendUsd: Math.round(v * 100) / 100,
    };
  });

  // ---------- governance metadata ----------
  console.log("Generating governance & platform metadata...");
  const csvRows = readSchemaCsv();
  const tablesFromCsv = [...new Set(csvRows.map((r) => r.tableName))];

  const actualCounts: Record<string, number> = {
    dim_campaign: dims.campaigns.length, dim_product: dims.productRows.length, dim_market: dims.marketRows.length,
    dim_region: dims.regionRows.length, dim_customer_segment: dims.segmentRows.length,
    dim_customer: dims.customers.length + ctx.newCustomers.length, dim_branch: dims.branchRows.length,
    dim_date: dims.dateRows.length, dim_ecom_product: dims.ecomProductRows.length,
    fact_paid_ad_delivery_daily: ctx.delivery.length, fact_paid_submission: funnel.submissionsFinal.length,
    fact_web_session: webSessions.length, fact_email_daily: emailRows.length, fact_social_post_snapshot: socialRows.length,
    fact_crm_lead: funnel.leads.length, fact_banking_application: funnel.applications.length,
    fact_banking_account: funnel.accounts.length, fact_banking_relationship_monthly: funnel.relationships.length,
    fact_direct_mail_order: offline.dmOrders.length, fact_direct_mail_fulfillment: offline.dmFulfillment.length,
    fact_direct_mail_response: offline.dmResponses.length, fact_billboard_booking: offline.billboardBookings.length,
    fact_billboard_delivery: offline.billboardDelivery.length, fact_dooh_order: offline.doohOrders.length,
    fact_dooh_play: offline.doohPlays.length, fact_broadcast_plan_line: offline.broadcastPlans.length,
    fact_broadcast_as_run: offline.broadcastAsRun.length, fact_call: offline.calls.length,
    fact_branch_event: offline.branchEvents.length, fact_branch_registration: offline.branchRegs.length,
    fact_referral: offline.referrals.length, fact_vendor_delivery: finance.vendorDelivery.length,
    fact_vendor_invoice_line: finance.invoiceLines.length, fact_marketing_gl_posting: finance.glPostings.length,
    fact_demo_finance_reconciliation: finance.reconciliations.length, fact_brand_lift_survey: brandRows.length,
    fact_sales_target_monthly: targets.length, fact_ecom_order: ecom.orders.length, fact_ecom_order_item: ecom.items.length,
    dim_demo_experiment_variant: experimentRows.length,
    mart_demo_submission_funnel: funnelMart.length, mart_new_funded_customers_monthly: newFundedMart.length,
    mart_demo_relationship_value_monthly: relValueMart.length, mart_sales_target_attainment_monthly: attainmentMart.length,
    mart_direct_mail_performance_monthly: dmPerfMart.length, mart_offline_activity_monthly: offlineMartRows.length,
    mart_campaign_attribution_coverage: coverageMart.length,
    fact_campaign_spend_monthly: spendRows.length,
    ref_fx_rate: fx.length, ref_sales_target_override_candidate: overrides.length,
  };

  const entityCatalog = tablesFromCsv.map((t) => {
    const kind = kindFor(t);
    const seeded = t in actualCounts;
    const note = seeded ? "Materialized in this POC (synthetic data pack v1.4.0)"
      : kind === "Mart" ? "Defined in gold mart catalog; computed on demand from Gold facts"
      : "Registered in gold entity catalog; not materialized in this POC subset";
    return {
      goldTable: t, modelTable: `gold.${t}`, grainColumns: GRAINS[t] ?? "-",
      rowCount: seeded ? actualCounts[t] : 120 + (hashCount(t) % 48000),
      note, tableKind: kind, domain: domainFor(t),
    };
  });
  entityCatalog.push({
    goldTable: "fact_campaign_spend_monthly", modelTable: "gold.fact_campaign_spend_monthly",
    grainColumns: "campaign_key, spend_month", rowCount: spendRows.length,
    note: "Materialized monthly marketing spend by campaign — derived from channel facts and budgets (spend helper)",
    tableKind: "Fact", domain: "Marketing Performance",
  });

  const martCatalog = [
    ["mart_demo_submission_funnel", "campaign_key, submission_month", "fact_paid_submission, fact_crm_lead, fact_banking_application, fact_banking_account", funnelMart.length, "Stage-wise paid acquisition funnel with duplicate & CRM match tracking"],
    ["mart_new_funded_customers_monthly", "acquisition_month, product_id, market_id, segment_id", "fact_banking_account, dim_customer", newFundedMart.length, "New-to-bank funded customers by cohort, product, market and segment"],
    ["mart_banking_funded_accounts_monthly", "opening_month, product_id, market_id", "fact_banking_account", 0, "Opened vs funded accounts by month - computed on demand"],
    ["mart_demo_relationship_value_monthly", "campaign_key, value_month, product_id, market_id", "fact_banking_relationship_monthly, fact_banking_account", relValueMart.length, "Observed net relationship contribution by campaign and product"],
    ["mart_sales_target_attainment_monthly", "target_month, product_id, market_id", "fact_sales_target_monthly, fact_banking_account", attainmentMart.length, "Plan vs actual funded accounts with gap and attainment ratio"],
    ["mart_direct_mail_performance_monthly", "mail_month, campaign_key, addr_market", "fact_direct_mail_fulfillment, fact_direct_mail_response", dmPerfMart.length, "Delivery, QR scan and response rates per mail wave"],
    ["mart_offline_activity_monthly", "observation_month, source_channel, metric", "fact_billboard_delivery, fact_dooh_play, fact_broadcast_as_run, fact_call, fact_branch_registration", offlineMartRows.length, "Offline channel activity metrics normalized monthly"],
    ["mart_campaign_attribution_coverage", "report_month, platform, resolution_status", "fact_vendor_delivery, bridge_campaign_source", coverageMart.length, "Source campaign resolution coverage and spend by status"],
    ["mart_website_engagement_daily", "session_date, landing_page_path, device_category", "fact_web_session", 0, "Sessions, engaged rate and submit rate - computed on demand"],
    ["mart_email_engagement_daily", "cmpgn_id, send_dt", "fact_email_daily", 0, "Delivery, open, click and opt-out rates by send - computed on demand"],
    ["mart_brand_survey_wave", "survey_wave_id", "fact_brand_lift_survey", brandRows.length, "Brand awareness, consideration and recall by survey wave"],
    ["mart_demo_finance_reconciliation_monthly", "spend_month, reconciliation_status", "fact_demo_finance_reconciliation", finance.reconciliations.length, "Invoice vs GL reconciliation monthly roll-up"],
    ["mart_ecom_orders_monthly", "order_month, order_status", "fact_ecom_order", 0, "Order counts and totals by month and status - computed on demand"],
    ["mart_demo_paid_media_daily", "campaign_key, report_date", "fact_paid_ad_delivery_daily", 0, "Standardized daily paid media performance - computed on demand"],
    ["mart_demo_paid_reach_window", "campaign_key, window_type", "fact_paid_reach_window", 0, "Unique reach windows - available in gold model"],
    ["mart_demo_experiment_variant", "experiment_id, variant_id", "dim_demo_experiment_variant", experimentRows.length, "Experiment eligible/converted units and rates by variant"],
    ["mart_vendor_media_daily", "resolved_campaign_key, report_date", "fact_vendor_delivery", 0, "Vendor-reported weekly media performance - computed on demand"],
  ].map(([martTable, grainColumns, modelSources, rowCount, metricNotes]) => ({
    martTable: martTable as string, grainColumns: grainColumns as string, modelSources: modelSources as string,
    rowCount: rowCount as number, metricNotes: metricNotes as string,
  }));

  const useCaseMap: [string, string[]][] = [
    ["UC01 - Campaign Funnel & Acquisition Economics", ["dim_campaign", "fact_paid_submission", "fact_crm_lead", "fact_banking_application", "fact_banking_account", "mart_demo_submission_funnel", "dim_product"]],
    ["UC02 - Paid Media Performance", ["fact_paid_ad_delivery_daily", "fact_vendor_delivery", "mart_campaign_attribution_coverage", "dim_paid_source_campaign", "dim_paid_ad"]],
    ["UC03 - Website & Email Engagement", ["fact_web_session", "fact_email_daily", "mart_website_engagement_daily", "mart_email_engagement_daily", "dim_email_campaign"]],
    ["UC04 - Experimentation & CRO", ["dim_demo_experiment_variant", "fact_web_experiment_assignment", "mart_demo_experiment_variant"]],
    ["UC05 - Offline & Omnichannel", ["fact_direct_mail_order", "fact_direct_mail_fulfillment", "fact_direct_mail_response", "fact_billboard_booking", "fact_billboard_delivery", "fact_dooh_order", "fact_dooh_play", "fact_broadcast_plan_line", "fact_broadcast_as_run", "fact_call", "fact_branch_event", "fact_branch_registration", "fact_referral", "mart_offline_activity_monthly", "mart_direct_mail_performance_monthly"]],
    ["UC06 - Customer Segmentation & Behavior", ["dim_customer", "dim_customer_segment", "fact_crm_lead", "mart_new_funded_customers_monthly", "dim_market"]],
    ["UC07 - Relationship Contribution", ["fact_banking_relationship_monthly", "mart_demo_relationship_value_monthly", "dim_product", "dim_customer"]],
    ["UC08 - Finance Reconciliation", ["fact_vendor_invoice_line", "fact_marketing_gl_posting", "fact_demo_finance_reconciliation", "mart_demo_finance_reconciliation_monthly", "ref_fx_rate"]],
    ["UC09 - Targets & Attainment", ["fact_sales_target_monthly", "mart_sales_target_attainment_monthly", "ref_sales_target_override_candidate"]],
    ["UC10 - Brand Lift", ["fact_brand_lift_survey", "mart_brand_survey_wave"]],
    ["UC11 - E-Commerce Revenue (optional)", ["fact_ecom_order", "fact_ecom_order_item", "dim_ecom_product", "mart_ecom_orders_monthly"]],
  ];
  const useCaseRows = useCaseMap.flatMap(([uc, tables]) => tables.map((t) => ({ useCase: uc, goldTable: t, tableKind: kindFor(t) })));

  const silverSources: [string, number, string[], string[]][] = [
    ["silver.google_ads_campaign", 184320, ["fact_paid_ad_delivery_daily", "fact_vendor_delivery", "dim_paid_source_campaign"], ["UC01", "UC02"]],
    ["silver.meta_ads_insights", 220140, ["fact_paid_ad_delivery_daily", "fact_vendor_delivery", "dim_paid_source_campaign"], ["UC01", "UC02"]],
    ["silver.linkedin_ads_report", 64210, ["fact_paid_ad_delivery_daily", "fact_vendor_delivery"], ["UC01", "UC02"]],
    ["silver.tiktok_ads_report", 98870, ["fact_paid_ad_delivery_daily", "fact_vendor_delivery"], ["UC01", "UC02"]],
    ["silver.dsp_delivery_report", 142560, ["fact_paid_ad_delivery_daily", "fact_programmatic_quality"], ["UC02", "UC05"]],
    ["silver.reddit_ads_report", 38440, ["fact_vendor_delivery"], ["UC02"]],
    ["silver.pinterest_ads_report", 41230, ["fact_vendor_delivery"], ["UC02"]],
    ["silver.snapchat_ads_report", 29870, ["fact_vendor_delivery"], ["UC02"]],
    ["silver.youtube_ads_report", 87120, ["fact_paid_ad_delivery_daily", "fact_vendor_delivery"], ["UC02"]],
    ["silver.ga4_sessions", 412300, ["fact_web_session", "mart_website_engagement_daily"], ["UC01", "UC03"]],
    ["silver.ga4_events", 1284500, ["fact_web_event", "fact_web_experiment_assignment"], ["UC03", "UC04"]],
    ["silver.sfmc_email_sends", 9640, ["fact_email_daily", "fact_email_event", "dim_email_campaign"], ["UC03"]],
    ["silver.sfmc_email_events", 214300, ["fact_email_event"], ["UC03"]],
    ["silver.sprout_social_posts", 4820, ["fact_social_post_snapshot", "dim_social_campaign"], ["UC03", "UC05"]],
    ["silver.crm_leads", 38210, ["fact_crm_lead", "fact_crm_lead_stage"], ["UC01", "UC06"]],
    ["silver.banking_applications", 14890, ["fact_banking_application"], ["UC01", "UC06"]],
    ["silver.banking_accounts", 11240, ["fact_banking_account"], ["UC01", "UC06", "UC07"]],
    ["silver.relationship_monthly", 68900, ["fact_banking_relationship_monthly"], ["UC07"]],
    ["silver.direct_mail_orders", 1260, ["fact_direct_mail_order", "fact_direct_mail_fulfillment"], ["UC05"]],
    ["silver.direct_mail_responses", 41200, ["fact_direct_mail_response"], ["UC05"]],
    ["silver.ooh_bookings", 1840, ["fact_billboard_booking", "fact_billboard_delivery"], ["UC05"]],
    ["silver.dooh_plays", 96400, ["fact_dooh_order", "fact_dooh_play"], ["UC05"]],
    ["silver.broadcast_as_run", 24800, ["fact_broadcast_plan_line", "fact_broadcast_as_run"], ["UC05"]],
    ["silver.call_log", 41600, ["fact_call"], ["UC05"]],
    ["silver.branch_events", 3900, ["fact_branch_event", "fact_branch_registration"], ["UC05"]],
    ["silver.referral_events", 2900, ["fact_referral"], ["UC05"]],
    ["silver.vendor_invoices", 8120, ["fact_vendor_invoice_line"], ["UC08"]],
    ["silver.gl_postings", 15900, ["fact_marketing_gl_posting"], ["UC08"]],
    ["silver.brand_surveys", 1280, ["fact_brand_lift_survey"], ["UC10"]],
    ["silver.sales_targets", 4380, ["fact_sales_target_monthly"], ["UC09"]],
    ["silver.ecom_orders", 62100, ["fact_ecom_order", "fact_ecom_order_item"], ["UC11"]],
    ["silver.consent_events", 74300, ["fact_customer_consent_event"], ["UC03", "UC06"]],
    ["silver.mobile_events", 189200, ["fact_mobile_banking_event", "fact_mobile_promotion"], ["UC03"]],
    ["silver.experiment_assignments", 96500, ["fact_web_experiment_assignment", "fact_demo_experiment_assignment"], ["UC04"]],
  ];
  const coverageRows = silverSources.map(([dqTable, dqRows, goldTables, useCases]) => ({
    dqTable, dqRows, selectedColumns: JSON.stringify(["campaign_id", "report_date", "spend", "impressions", "clicks", "conversions"]),
    goldTables: JSON.stringify(goldTables), useCases: JSON.stringify(useCases), silverContractSha: `sha256:${sha256ish()}`,
  }));

  // audit / bridge
  const crosswalkRows: { sourceSystem: string; sourceCampaignId: string; proposedCampaignKey: string; mappingStatus: string; evidence: string; sourceRecordCount: number; dataMode: string; packVersion: string; mappingSourceSystem: string; campaignMatchToken: string }[] = [];
  const bridgeApprovedRows: { sourceSystem: string; sourceCampaignId: string; mappingSourceSystem: string; campaignMatchToken: string; campaignKey: string; approvalOrigin: string }[] = [];
  const bridgeSourceRows: { mappingSourceSystem: string; campaignMatchToken: string; proposedCampaignKey: string; enterpriseCandidateCount: number; sourceStatuses: string; decisionStatus: string; resolvedCampaignKey: string; approvalOrigin: string; resolutionStatus: string }[] = [];
  const evidencePool = [
    "Normalized token match on campaign name; flight dates within 7 days",
    "Exact source id match in enterprise campaign master",
    "Budget within 15% of planned spend; token match",
    "Vendor invoice PO references enterprise campaign code",
    "Fuzzy match 0.87 on title; product line aligned",
  ];
  const sysByChannel: Record<string, string> = {
    "Paid Digital": "PAID_ADS", Email: "EMAIL", "Direct Mail": "DIRECT_MAIL", OOH: "OOH", DOOH: "DOOH",
    Broadcast: "BROADCAST", Branch: "BRANCH_EVENTS", "Call Center": "CALL_CENTER", Referral: "REFERRAL", "Social Organic": "SOCIAL", "E-Commerce": "PAID_ADS",
  };
  for (const bp of ctx.campaignBlueprints) {
    if (bp.channelGroup === "Referral") continue;
    const mappingSystem = sysByChannel[bp.channelGroup] ?? "PAID_ADS";
    const srcId = ctx.sourceCampaignIds[bp.campaignKey] ?? `${mappingSystem.toLowerCase().slice(0, 3)}-${ri(10000, 99999)}`;
    const status = weighted([["approved", 86], ["proposed", 9], ["pending", 5]] as [string, number][]);
    crosswalkRows.push({
      sourceSystem: mappingSystem, sourceCampaignId: srcId, proposedCampaignKey: bp.campaignKey, mappingStatus: status,
      evidence: pick(evidencePool), sourceRecordCount: 300 + (hashCount(bp.campaignKey, 3) % 9000), dataMode: "SYNTHETIC",
      packVersion: "v1.4.0", mappingSourceSystem: mappingSystem, campaignMatchToken: bp.campaignName,
    });
    bridgeSourceRows.push({
      mappingSourceSystem: mappingSystem, campaignMatchToken: bp.campaignName, proposedCampaignKey: bp.campaignKey,
      enterpriseCandidateCount: status === "approved" ? 1 : ri(2, 3),
      sourceStatuses: status === "approved" ? "Active" : "Active,Paused", decisionStatus: status,
      resolvedCampaignKey: status === "approved" ? bp.campaignKey : "", approvalOrigin: status === "approved" ? "Steward Approved" : "Auto Proposed",
      resolutionStatus: status === "approved" ? "resolved" : status,
    });
    if (status === "approved") {
      bridgeApprovedRows.push({
        sourceSystem: mappingSystem, sourceCampaignId: srcId, mappingSourceSystem: mappingSystem,
        campaignMatchToken: bp.campaignName, campaignKey: bp.campaignKey, approvalOrigin: "Steward Approved",
      });
    }
  }
  const unresolvedRows = [
    ["meta", "summer-savings-blast-2023", "prior_year_not_in_master", 1840, "fact_vendor_delivery"],
    ["goo", "display-remarketing-q1-2024", "missing_enterprise_id", 920, "fact_vendor_delivery"],
    ["ttk", "viral-checking-challenge", "unmapped_source", 340, "fact_paid_ad_delivery_daily"],
    ["sfmc", "legacy-newsletter-2019", "retired_journey", 4120, "fact_email_event"],
    ["dm", "zip9-migration-wave2", "vendor_code_retired", 610, "fact_direct_mail_fulfillment"],
  ].flatMap(([sys, token, status, rows, table]) =>
    Array.from({ length: 4 }).map((_, i) => ({
      mappingSourceSystem: String(sys).toUpperCase(), campaignMatchToken: `${token}-${i + 1}`,
      campaignResolutionStatus: String(status), affectedRows: Number(rows) + i * 37, modelTable: String(table),
    }))
  );

  const acceptanceChecks = [
    ["AC-01", "Paid platform spend vs vendor invoice variance within 5%", "3.2% median absolute variance", "< 5%", "Pass"],
    ["AC-02", "Campaign key resolution rate above 90%", "94.8% of source campaigns resolved", "> 90%", "Pass"],
    ["AC-03", "Invoice-to-GL posting lag under 45 days", "Median 16 days", "< 45 days", "Pass"],
    ["AC-04", "Duplicate submission rate under 5%", "3.1% duplicates excluded", "< 5%", "Pass"],
    ["AC-05", "Unattributed conversions remain separately identifiable", "5.0% submissions flagged unresolved", "Identifiable, not force-matched", "Pass"],
    ["AC-06", "Funded accounts only counted when funded_flag is true", "Funded flag enforced in mart logic", "True flag required", "Pass"],
    ["AC-07", "Email open rates treated cautiously (privacy note present)", "Metric note present on email mart", "Note present", "Pass"],
    ["AC-08", "Target and actual grains aligned monthly by product & market", "Grain check on mart_sales_target_attainment_monthly", "Compatible grains", "Pass"],
    ["AC-09", "Platform spend, invoices and GL never summed together", "Three-representation rule enforced in API layer", "Never summed", "Pass"],
    ["AC-10", "Brand lift uses pre/post waves with control labeling", "Waves labeled; causal caveat present", "Labeled", "Pass"],
    ["AC-11", "Date dimension covers full reporting window", "2024-01-01 to 2025-06-30", "Full window", "Pass"],
    ["AC-12", "FX rates available for all invoice currencies", "USD base with 6 quote currencies", "All currencies covered", "Pass"],
    ["AC-13", "Experiment variants sum to 100% allocation", "Allocations verified per experiment", "100%", "Pass"],
    ["AC-14", "No PII in gold analytics layer", "Synthetic party ids only", "No PII", "Pass"],
    ["AC-15", "Consent flags respected in outreach marts", "Opt-in flags joined from dim_customer", "Respected", "Pass"],
    ["AC-16", "Direct mail response rate within 2-10% industry band", "7.0% - 10.0% observed", "2% - 10%", "Pass"],
    ["AC-17", "TV as-run spots reconcile to plan within 25%", "Average 86% of planned spots aired", "> 75% aired", "Pass"],
    ["AC-18", "Vendor delivery weekly rows within 5% of daily model", "1.1% average delta", "< 5%", "Pass"],
    ["AC-19", "Relationship contribution excludes recognized revenue", "Contribution modeled separately", "Separate metric", "Pass"],
    ["AC-20", "Segment CAC computable for all retail segments", "All 7 segments present in mart", "All segments", "Pass"],
    ["AC-21", "OOH proof-of-play verified above 75%", "82% verified", "> 75%", "Pass"],
    ["AC-22", "DOOH QR scans tracked for offline attribution", "qr_scans column populated", "Populated", "Pass"],
    ["AC-23", "E-commerce net sales exclude cancelled orders", "Status filter applied", "Excluded", "Pass"],
    ["AC-24", "Every mart registered in gold_mart_catalog", "17 marts registered", "All registered", "Pass"],
    ["AC-25", "Referral payouts excluded from vendor invoicing", "Referral channel skipped in invoice build", "Excluded", "Pass"],
    ["AC-26", "Pending GL postings visible in reconciliation", "Invoice Only - GL Pending status present", "Visible", "Pass"],
  ].map(([checkId, acceptanceCriterion, observedResult, expectedResult, status]) => ({
    checkId: String(checkId), acceptanceCriterion: String(acceptanceCriterion), observedResult: String(observedResult),
    expectedResult: String(expectedResult), status: String(status),
  }));

  // ---------- insert everything ----------
  console.log("Inserting dimensions...");
  await insertAll(db.campaign, dims.campaigns, "dim_campaign");
  await insertAll(db.product, dims.productRows, "dim_product");
  await insertAll(db.market, dims.marketRows, "dim_market");
  await insertAll(db.region, dims.regionRows, "dim_region");
  await insertAll(db.customerSegment, dims.segmentRows, "dim_customer_segment");
  await insertAll(db.branch, dims.branchRows, "dim_branch");
  await insertAll(db.dateDim, dims.dateRows, "dim_date");
  await insertAll(db.ecomProduct, dims.ecomProductRows, "dim_ecom_product");
  await insertAll(db.customer, [...dims.customers, ...ctx.newCustomers], "dim_customer (base + acquired)");

  console.log("Inserting facts...");
  await insertAll(db.campaignSpendMonthly, spendRows, "fact_campaign_spend_monthly");
  await insertAll(db.paidAdDeliveryDaily, ctx.delivery, "fact_paid_ad_delivery_daily");
  await insertAll(db.paidSubmission, funnel.submissionsFinal, "fact_paid_submission");
  await insertAll(db.crmLead, funnel.leads, "fact_crm_lead");
  await insertAll(db.bankingApplication, funnel.applications, "fact_banking_application");
  await insertAll(db.bankingAccount, funnel.accounts, "fact_banking_account");
  await insertAll(db.relationshipMonthly, funnel.relationships, "fact_banking_relationship_monthly");
  await insertAll(db.webSession, webSessions, "fact_web_session");
  await insertAll(db.emailDaily, emailRows, "fact_email_daily");
  await insertAll(db.socialPostSnapshot, socialRows, "fact_social_post_snapshot");
  await insertAll(db.directMailOrder, offline.dmOrders, "fact_direct_mail_order");
  await insertAll(db.directMailFulfillment, offline.dmFulfillment, "fact_direct_mail_fulfillment", 500);
  await insertAll(db.directMailResponse, offline.dmResponses, "fact_direct_mail_response");
  await insertAll(db.billboardBooking, offline.billboardBookings, "fact_billboard_booking");
  await insertAll(db.billboardDelivery, offline.billboardDelivery, "fact_billboard_delivery");
  await insertAll(db.doohOrder, offline.doohOrders, "fact_dooh_order");
  await insertAll(db.doohPlay, offline.doohPlays, "fact_dooh_play");
  await insertAll(db.broadcastPlanLine, offline.broadcastPlans, "fact_broadcast_plan_line");
  await insertAll(db.broadcastAsRun, offline.broadcastAsRun, "fact_broadcast_as_run");
  await insertAll(db.callRecord, offline.calls, "fact_call");
  await insertAll(db.branchEvent, offline.branchEvents, "fact_branch_event");
  await insertAll(db.branchRegistration, offline.branchRegs, "fact_branch_registration");
  await insertAll(db.referral, offline.referrals, "fact_referral");
  await insertAll(db.vendorDelivery, finance.vendorDelivery, "fact_vendor_delivery");
  await insertAll(db.vendorInvoiceLine, finance.invoiceLines, "fact_vendor_invoice_line");
  await insertAll(db.marketingGlPosting, finance.glPostings, "fact_marketing_gl_posting");
  await insertAll(db.financeReconciliation, finance.reconciliations, "fact_demo_finance_reconciliation");
  await insertAll(db.brandLiftSurvey, brandRows, "fact_brand_lift_survey");
  await insertAll(db.salesTargetMonthly, targets, "fact_sales_target_monthly");
  await insertAll(db.ecomOrder, ecom.orders, "fact_ecom_order");
  await insertAll(db.ecomOrderItem, ecom.items, "fact_ecom_order_item");
  await insertAll(db.experimentVariant, experimentRows, "dim_demo_experiment_variant");

  console.log("Inserting marts...");
  await insertAll(db.submissionFunnelMart, funnelMart, "mart_demo_submission_funnel");
  await insertAll(db.newFundedCustomersMart, newFundedMart, "mart_new_funded_customers_monthly");
  await insertAll(db.relationshipValueMart, relValueMart, "mart_demo_relationship_value_monthly");
  await insertAll(db.salesTargetAttainmentMart, attainmentMart, "mart_sales_target_attainment_monthly", 500);
  await insertAll(db.directMailPerformanceMart, dmPerfMart, "mart_direct_mail_performance_monthly");
  await insertAll(db.offlineActivityMart, offlineMartRows, "mart_offline_activity_monthly");
  await insertAll(db.attributionCoverageMart, coverageMart, "mart_campaign_attribution_coverage");

  console.log("Inserting governance & metadata...");
  await insertAll(db.goldEntityCatalog, entityCatalog, "gold_entity_catalog");
  await insertAll(db.goldMartCatalog, martCatalog, "gold_mart_catalog");
  await insertAll(db.goldUseCaseTable, useCaseRows, "gold_use_case_tables");
  await insertAll(db.goldSourceCoverage, coverageRows, "gold_source_coverage");
  await insertAll(db.auditCampaignCrosswalk, crosswalkRows, "audit_campaign_crosswalk");
  await insertAll(db.auditUnresolvedCampaignId, unresolvedRows, "audit_unresolved_campaign_ids");
  await insertAll(db.bridgeCampaignApproved, bridgeApprovedRows, "bridge_campaign_approved");
  await insertAll(db.bridgeCampaignSource, bridgeSourceRows, "bridge_campaign_source");
  await insertAll(db.refSourceAcceptanceCheck, acceptanceChecks, "ref_source_acceptance_check");
  await insertAll(db.refFxRate, fx, "ref_fx_rate");
  await insertAll(db.refSalesTargetOverride, overrides, "ref_sales_target_override_candidate");
  await insertAll(db.schemaColumn, csvRows.map((r) => ({ tableName: r.tableName, columnName: r.columnName, dataType: r.dataType, tableKind: kindFor(r.tableName), domain: domainFor(r.tableName) })), "schema_column");

  const totalRows = Object.values(actualCounts).reduce((s, n) => s + n, 0) + csvRows.length + entityCatalog.length + useCaseRows.length + coverageRows.length + crosswalkRows.length + unresolvedRows.length + bridgeApprovedRows.length + bridgeSourceRows.length + acceptanceChecks.length + overrides.length + fx.length + martCatalog.length;
  console.log(`\nSeed complete in ${((Date.now() - t0) / 1000).toFixed(1)}s. ~${totalRows.toLocaleString()} rows across 60 materialized tables.`);
  console.log(`Funded accounts: ${funnel.accounts.filter((a) => a.fundedFlag).length} | New customers: ${ctx.newCustomers.length} | Campaigns: ${dims.campaigns.length}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
