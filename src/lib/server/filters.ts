// ============================================================
// Global query-param filter parsing + per-table Prisma where
// builders. Shared by every analytics API route.
//
// Filter semantics (per task contract):
//  - daily facts:  date column within [from 00:00, to 23:59:59]
//  - monthly tables: month-start within month-start(from)..month-start(to)
//  - PaidSubmission / WebSession always include NULL campaignKey rows
//    ("unattributed") when a campaign filter is applied.
// ============================================================

import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { startOfMonthUTC } from "./helpers";

export interface FilterParams {
  from?: Date;
  to?: Date;
  campaign?: string;
  platform?: string;
  market?: string;
  product?: string;
  segment?: string;
  /** dim_market.stateAbbr for the selected market (join helper). */
  marketState?: string;
  /** dim_market.marketDisplayName for the selected market (join helper). */
  marketDisplay?: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseDateParam(v: string | null): Date | undefined {
  if (!v || !DATE_RE.test(v)) return undefined;
  const d = new Date(`${v}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/** Parse global filters from the request URL (invalid/empty values are ignored). */
export async function parseFilters(req: Request): Promise<FilterParams> {
  const sp = new URL(req.url).searchParams;
  const get = (k: string): string | undefined => {
    const v = sp.get(k);
    return v !== null && v.trim() !== "" ? v.trim() : undefined;
  };
  const f: FilterParams = {
    from: parseDateParam(sp.get("from")),
    to: parseDateParam(sp.get("to")),
    campaign: get("campaign"),
    platform: get("platform"),
    market: get("market"),
    product: get("product"),
    segment: get("segment"),
  };
  if (f.market) {
    const m = await db.market.findUnique({ where: { marketId: f.market } });
    if (m) {
      f.marketState = m.stateAbbr;
      f.marketDisplay = m.marketDisplayName;
    }
  }
  return f;
}

/** Inclusive daily range [from 00:00:00, to 23:59:59.999] (UTC). */
export function dayRange(f: FilterParams): Prisma.DateTimeFilter | undefined {
  if (!f.from && !f.to) return undefined;
  const r: Prisma.DateTimeFilter = {};
  if (f.from) r.gte = f.from;
  if (f.to) r.lte = new Date(f.to.getTime() + 86_399_999);
  return r;
}

/** Month-start range used for monthly/period tables. */
export function monthRange(f: FilterParams): Prisma.DateTimeFilter | undefined {
  if (!f.from && !f.to) return undefined;
  const r: Prisma.DateTimeFilter = {};
  if (f.from) r.gte = startOfMonthUTC(f.from);
  if (f.to) r.lte = startOfMonthUTC(f.to);
  return r;
}

// ---------- per-table where builders ----------

/** fact_campaign_spend_monthly — campaign + platform + month. */
export function spendWhere(f: FilterParams): Prisma.CampaignSpendMonthlyWhereInput {
  const w: Prisma.CampaignSpendMonthlyWhereInput = {};
  if (f.campaign) w.campaignKey = f.campaign;
  if (f.platform) w.platform = f.platform;
  const m = monthRange(f);
  if (m) w.spendMonth = m;
  return w;
}

/** fact_paid_ad_delivery_daily — campaign + platform + market + day. */
export function deliveryWhere(f: FilterParams): Prisma.PaidAdDeliveryDailyWhereInput {
  const w: Prisma.PaidAdDeliveryDailyWhereInput = {};
  if (f.campaign) w.campaignKey = f.campaign;
  if (f.platform) w.platform = f.platform;
  if (f.market) w.marketId = f.market;
  const d = dayRange(f);
  if (d) w.reportDate = d;
  return w;
}

/** fact_paid_submission — campaign (incl. unattributed) + platform + market + day. */
export function submissionWhere(f: FilterParams): Prisma.PaidSubmissionWhereInput {
  const w: Prisma.PaidSubmissionWhereInput = {};
  if (f.campaign) w.OR = [{ campaignKey: f.campaign }, { campaignKey: null }];
  if (f.platform) w.platform = f.platform;
  if (f.market) w.marketId = f.market;
  const d = dayRange(f);
  if (d) w.submittedAt = d;
  return w;
}

/** fact_crm_lead — campaign + product + day (no market column). */
export function leadWhere(f: FilterParams): Prisma.CrmLeadWhereInput {
  const w: Prisma.CrmLeadWhereInput = {};
  if (f.campaign) w.campaignKey = f.campaign;
  if (f.product) w.productId = f.product;
  const d = dayRange(f);
  if (d) w.leadCreatedAt = d;
  return w;
}

/** fact_banking_application — campaign + product + market + day. */
export function applicationWhere(f: FilterParams): Prisma.BankingApplicationWhereInput {
  const w: Prisma.BankingApplicationWhereInput = {};
  if (f.campaign) w.campaignKey = f.campaign;
  if (f.product) w.productId = f.product;
  if (f.market) w.marketId = f.market;
  const d = dayRange(f);
  if (d) w.appReceivedTs = d;
  return w;
}

/** fact_banking_account — campaign + product + market + day. */
export function accountWhere(f: FilterParams): Prisma.BankingAccountWhereInput {
  const w: Prisma.BankingAccountWhereInput = {};
  if (f.campaign) w.campaignKey = f.campaign;
  if (f.product) w.productId = f.product;
  if (f.market) w.marketId = f.market;
  const d = dayRange(f);
  if (d) w.openedDate = d;
  return w;
}

/** fact_banking_relationship_monthly — product + market + month. */
export function relationshipWhere(f: FilterParams): Prisma.RelationshipMonthlyWhereInput {
  const w: Prisma.RelationshipMonthlyWhereInput = {};
  if (f.product) w.productId = f.product;
  if (f.market) w.marketId = f.market;
  const m = monthRange(f);
  if (m) w.valueSnapshotMonth = m;
  return w;
}

/** mart_demo_relationship_value_monthly — campaign + product + market + month. */
export function relationshipMartWhere(f: FilterParams): Prisma.RelationshipValueMartWhereInput {
  const w: Prisma.RelationshipValueMartWhereInput = {};
  if (f.campaign) w.campaignKey = f.campaign;
  if (f.product) w.productId = f.product;
  if (f.market) w.marketId = f.market;
  const m = monthRange(f);
  if (m) w.valueMonth = m;
  return w;
}

/** mart_new_funded_customers_monthly — campaign + product + market + segment + month. */
export function newFundedWhere(f: FilterParams): Prisma.NewFundedCustomersMartWhereInput {
  const w: Prisma.NewFundedCustomersMartWhereInput = {};
  if (f.campaign) w.campaignKey = f.campaign;
  if (f.product) w.productId = f.product;
  if (f.market) w.marketId = f.market;
  if (f.segment) w.segmentId = f.segment;
  const m = monthRange(f);
  if (m) w.acquisitionMonth = m;
  return w;
}

/** mart_sales_target_attainment_monthly — product + market + month. */
export function targetWhere(f: FilterParams): Prisma.SalesTargetAttainmentMartWhereInput {
  const w: Prisma.SalesTargetAttainmentMartWhereInput = {};
  if (f.product) w.productId = f.product;
  if (f.market) w.marketId = f.market;
  const m = monthRange(f);
  if (m) w.targetMonth = m;
  return w;
}

/** fact_email_daily — campaign + day. */
export function emailWhere(f: FilterParams): Prisma.EmailDailyWhereInput {
  const w: Prisma.EmailDailyWhereInput = {};
  if (f.campaign) w.campaignKey = f.campaign;
  const d = dayRange(f);
  if (d) w.sendDt = d;
  return w;
}

/** fact_web_session — campaign (incl. unattributed) + day; market via geoRegion=stateAbbr. */
export function webSessionWhere(f: FilterParams): Prisma.WebSessionWhereInput {
  const w: Prisma.WebSessionWhereInput = {};
  if (f.campaign) w.OR = [{ campaignKey: f.campaign }, { campaignKey: null }];
  if (f.market && f.marketState) w.geoRegion = f.marketState;
  const d = dayRange(f);
  if (d) w.sessionStartTime = d;
  return w;
}

/** fact_ecom_order — campaign + day. */
export function ecomOrderWhere(f: FilterParams): Prisma.EcomOrderWhereInput {
  const w: Prisma.EcomOrderWhereInput = {};
  if (f.campaign) w.campaignKey = f.campaign;
  const d = dayRange(f);
  if (d) w.orderTs = d;
  return w;
}

/** fact_vendor_delivery — campaign + platform + day (used by paid-media). */
export function vendorDeliveryWhere(f: FilterParams): Prisma.VendorDeliveryWhereInput {
  const w: Prisma.VendorDeliveryWhereInput = {};
  if (f.campaign) w.campaignKey = f.campaign;
  if (f.platform) w.platform = f.platform;
  const d = dayRange(f);
  if (d) w.reportDate = d;
  return w;
}

/** fact_demo_finance_reconciliation — campaign + month. */
export function reconWhere(f: FilterParams): Prisma.FinanceReconciliationWhereInput {
  const w: Prisma.FinanceReconciliationWhereInput = {};
  if (f.campaign) w.campaignKey = f.campaign;
  const m = monthRange(f);
  if (m) w.spendMonth = m;
  return w;
}

/** fact_vendor_invoice_line — campaign + day (received). */
export function invoiceWhere(f: FilterParams): Prisma.VendorInvoiceLineWhereInput {
  const w: Prisma.VendorInvoiceLineWhereInput = {};
  if (f.campaign) w.campaignKey = f.campaign;
  const d = dayRange(f);
  if (d) w.invoiceReceivedDt = d;
  return w;
}

/** fact_marketing_gl_posting — campaign + month (period). */
export function glWhere(f: FilterParams): Prisma.MarketingGlPostingWhereInput {
  const w: Prisma.MarketingGlPostingWhereInput = {};
  if (f.campaign) w.campaignKey = f.campaign;
  const m = monthRange(f);
  if (m) w.periodLabel = m;
  return w;
}
