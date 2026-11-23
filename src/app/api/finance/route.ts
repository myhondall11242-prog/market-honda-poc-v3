import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { FinanceResponse } from "@/lib/api-types";
import { parseFilters, spendWhere, invoiceWhere, glWhere, reconWhere } from "@/lib/server/filters";
import {
  dateKey,
  monthKey,
  monthAxis,
  safeDiv,
  round2,
  round4,
  groupBy,
  bump,
  sumBy,
} from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const f = await parseFilters(req);

  const [spendRows, invoiceRows, glRows, reconRows, campaigns] = await Promise.all([
    db.campaignSpendMonthly.findMany({
      where: spendWhere(f),
      select: { campaignKey: true, spendMonth: true, spendUsd: true },
    }),
    db.vendorInvoiceLine.findMany({
      where: invoiceWhere(f),
      select: {
        vendorInvoiceNo: true,
        supplierName: true,
        campaignKey: true,
        invoicePeriodStart: true,
        invoicePeriodEnd: true,
        invoiceLineType: true,
        invoiceStatus: true,
        invoiceReceivedDt: true,
        amount: true,
      },
    }),
    db.marketingGlPosting.findMany({
      where: glWhere(f),
      select: {
        campaignKey: true,
        periodLabel: true,
        accountCode: true,
        debitUsd: true,
        creditUsd: true,
      },
    }),
    db.financeReconciliation.findMany({
      where: reconWhere(f),
      select: {
        spendMonth: true,
        invoiceNetUsd: true,
        glNetUsd: true,
        invoiceMinusGlUsd: true,
        reconciliationStatus: true,
      },
    }),
    db.campaign.findMany({ select: { campaignKey: true, campaignTitle: true } }),
  ]);

  const campaignMap = new Map(campaigns.map((c) => [c.campaignKey, c]));

  // ---------- KPIs ----------
  const platformSpend = sumBy(spendRows, (r) => r.spendUsd);
  const invoiced = sumBy(invoiceRows, (r) => r.amount);
  const glPosted = sumBy(glRows, (r) => r.debitUsd - r.creditUsd);
  const invoiceGlVariance = invoiced - glPosted;
  const matchedCount = reconRows.filter((r) => r.reconciliationStatus === "Matched").length;
  const reconciliationRate = safeDiv(matchedCount, reconRows.length);
  const unmatchedValue = sumBy(
    reconRows.filter((r) => r.reconciliationStatus !== "Matched"),
    (r) => Math.abs(r.invoiceMinusGlUsd)
  );
  const pendingInvoices = invoiceRows.filter((r) => r.invoiceStatus === "Pending").length;

  // ---------- monthly ----------
  const spendM = new Map<string, number>();
  for (const r of spendRows) bump(spendM, monthKey(r.spendMonth), r.spendUsd);
  const reconByMonth = groupBy(reconRows, (r) => monthKey(r.spendMonth));
  const axis = monthAxis(
    f.from,
    f.to,
    [...reconRows.map((r) => r.spendMonth), ...spendRows.map((r) => r.spendMonth)]
  );
  const monthly = axis.map((m) => {
    const k = monthKey(m);
    const rows = reconByMonth.get(k) ?? [];
    return {
      month: k,
      platformSpend: round2(spendM.get(k) ?? 0),
      invoiceNet: round2(sumBy(rows, (r) => r.invoiceNetUsd)),
      glNet: round2(sumBy(rows, (r) => r.glNetUsd)),
      variance: round2(sumBy(rows, (r) => r.invoiceMinusGlUsd)),
    };
  });

  // ---------- statusMix ----------
  const reconByStatus = groupBy(reconRows, (r) => r.reconciliationStatus);
  const statusMix = Array.from(reconByStatus.entries()).map(([status, rows]) => ({
    status,
    links: rows.length,
    invoiceNet: round2(sumBy(rows, (r) => r.invoiceNetUsd)),
    glNet: round2(sumBy(rows, (r) => r.glNetUsd)),
  }));

  // ---------- invoices ----------
  const invoices = invoiceRows
    .map((r) => ({
      invoiceNo: r.vendorInvoiceNo,
      supplier: r.supplierName,
      campaignTitle: campaignMap.get(r.campaignKey)?.campaignTitle ?? r.campaignKey,
      period: `${dateKey(r.invoicePeriodStart)} – ${dateKey(r.invoicePeriodEnd)}`,
      lineType: r.invoiceLineType,
      amount: round2(r.amount),
      status: r.invoiceStatus,
      received: dateKey(r.invoiceReceivedDt),
    }))
    .sort((a, b) => (a.received < b.received ? 1 : a.received > b.received ? -1 : 0))
    .slice(0, 25);

  // ---------- gl ----------
  const glGroup = groupBy(glRows, (r) => `${monthKey(r.periodLabel)}|${r.accountCode}`);
  const gl = Array.from(glGroup.entries())
    .map(([key, rows]) => {
      const [month, accountStr] = key.split("|");
      return {
        month,
        account: Number(accountStr),
        debit: round2(sumBy(rows, (r) => r.debitUsd)),
        credit: round2(sumBy(rows, (r) => r.creditUsd)),
      };
    })
    .sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : a.account - b.account));

  // ---------- varianceByCampaign ----------
  const spendByCmp = new Map<string, number>();
  for (const r of spendRows) bump(spendByCmp, r.campaignKey, r.spendUsd);
  const invByCmp = new Map<string, number>();
  for (const r of invoiceRows) bump(invByCmp, r.campaignKey, r.amount);
  const cmpKeys = new Set([...spendByCmp.keys(), ...invByCmp.keys()]);
  const varianceByCampaign = Array.from(cmpKeys)
    .map((k) => {
      const cSpend = spendByCmp.get(k) ?? 0;
      const cInvoiced = invByCmp.get(k) ?? 0;
      const variance = cInvoiced - cSpend;
      return {
        campaignKey: k,
        campaignTitle: campaignMap.get(k)?.campaignTitle ?? k,
        platformSpend: round2(cSpend),
        invoiced: round2(cInvoiced),
        variance: round2(variance),
        variancePct: round4(safeDiv(variance, cSpend)),
      };
    })
    .filter((r) => r.platformSpend > 0 || r.invoiced !== 0)
    .sort((a, b) => Math.abs(b.variance) - Math.abs(a.variance))
    .slice(0, 15);

  // ---------- accountMix ----------
  const accDebit = new Map<string, number>();
  for (const r of glRows) bump(accDebit, String(r.accountCode), r.debitUsd);
  const accountMix = Array.from(accDebit.entries())
    .map(([account, debit]) => ({ account, debit: round2(debit) }))
    .sort((a, b) => b.debit - a.debit);

  const res: FinanceResponse = {
    kpis: {
      platformSpend: round2(platformSpend),
      invoiced: round2(invoiced),
      glPosted: round2(glPosted),
      invoiceGlVariance: round2(invoiceGlVariance),
      reconciliationRate: round4(reconciliationRate),
      unmatchedValue: round2(unmatchedValue),
      pendingInvoices,
    },
    monthly,
    statusMix,
    invoices,
    gl,
    varianceByCampaign,
    accountMix,
  };
  return NextResponse.json(res);
}
