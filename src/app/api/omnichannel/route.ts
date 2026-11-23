import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import type { OmnichannelResponse } from "@/lib/api-types";
import {
  parseFilters,
  spendWhere,
  accountWhere,
  relationshipMartWhere,
  dayRange,
} from "@/lib/server/filters";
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

/** Fixed channel-compare rows (dim_campaign channelGroup -> compare channel). */
const COMPARE_CHANNELS = [
  "Direct Mail",
  "Billboard",
  "DOOH",
  "TV",
  "Call Center",
  "Branch",
  "Referral",
];
const CHANNEL_MAP: Record<string, string> = {
  "Direct Mail": "Direct Mail",
  OOH: "Billboard",
  DOOH: "DOOH",
  Broadcast: "TV",
  "Call Center": "Call Center",
  Branch: "Branch",
  Referral: "Referral",
};

const CONNECTED_DISPOSITIONS = new Set(["Connected", "Converted"]);

export async function GET(req: Request) {
  const f = await parseFilters(req);
  const dr = dayRange(f);

  // ---------- inline where clauses (campaign + date + market where columns exist) ----------
  const dmWhere: Prisma.DirectMailFulfillmentWhereInput = {};
  if (f.campaign) dmWhere.campaignKey = f.campaign;
  if (f.market && f.marketDisplay) dmWhere.addrMarket = f.marketDisplay;
  if (dr) dmWhere.mailDate = dr;

  const dmOrderWhere: Prisma.DirectMailOrderWhereInput = {};
  if (f.campaign) dmOrderWhere.campaignKey = f.campaign;
  if (dr) dmOrderWhere.dateInHome = dr;

  const bbWhere: Prisma.BillboardBookingWhereInput = {};
  if (f.campaign) bbWhere.campaignKey = f.campaign;
  if (dr) bbWhere.endDate = dr;

  const bbdWhere: Prisma.BillboardDeliveryWhereInput = {};
  if (f.campaign) bbdWhere.campaignKey = f.campaign;
  if (f.market && f.marketState) bbdWhere.marketCode = f.marketState;
  if (dr) bbdWhere.weekStart = dr;

  const doohOrderWhere: Prisma.DoohOrderWhereInput = {};
  if (f.campaign) doohOrderWhere.campaignKey = f.campaign;

  const doohPlayWhere: Prisma.DoohPlayWhereInput = {};
  if (f.campaign) doohPlayWhere.campaignKey = f.campaign;
  if (dr) doohPlayWhere.playWeek = dr;

  const bplWhere: Prisma.BroadcastPlanLineWhereInput = {};
  if (f.campaign) bplWhere.campaignKey = f.campaign;
  if (dr) bplWhere.airEnd = dr;

  const asRunWhere: Prisma.BroadcastAsRunWhereInput = { airStatus: { not: "Cancelled" } };
  if (f.campaign) asRunWhere.campaignKey = f.campaign;
  if (f.market && f.marketState) asRunWhere.marketCode = f.marketState;
  if (dr) asRunWhere.actualTime = dr;

  const callWhere: Prisma.CallRecordWhereInput = {};
  if (f.campaign) callWhere.campaignKey = f.campaign;
  if (f.market && f.marketDisplay) callWhere.market = f.marketDisplay;
  if (dr) callWhere.callStartTime = dr;

  const eventWhere: Prisma.BranchEventWhereInput = {};
  if (f.campaign) eventWhere.campaignKey = f.campaign;
  if (f.market) eventWhere.marketId = f.market;
  if (dr) eventWhere.eventDate = dr;

  const regWhere: Prisma.BranchRegistrationWhereInput = {};
  if (f.campaign) regWhere.campaignKey = f.campaign;
  if (f.market) regWhere.marketId = f.market;
  if (dr) regWhere.registrationDate = dr;

  const referralWhere: Prisma.ReferralWhereInput = {};
  if (f.campaign) referralWhere.campaignKey = f.campaign;
  if (f.market && f.marketDisplay) referralWhere.market = f.marketDisplay;
  if (dr) referralWhere.createdDt = dr;

  const [
    dmRows,
    dmOrderRows,
    bbRows,
    bbdRows,
    doohOrderRows,
    doohPlayRows,
    bplRows,
    asRunRows,
    callRows,
    eventRows,
    regRows,
    referralRows,
    campaigns,
    spendRows,
    accountRows,
    valueRows,
  ] = await Promise.all([
    db.directMailFulfillment.findMany({
      where: dmWhere,
      select: {
        orderNo: true,
        campaignKey: true,
        mailDate: true,
        mailStatus: true,
        postageUsd: true,
        qrScanned: true,
        responded: true,
      },
    }),
    db.directMailOrder.findMany({
      where: dmOrderWhere,
      select: { orderNo: true, campaignKey: true, estimatedCost: true },
    }),
    db.billboardBooking.findMany({
      where: bbWhere,
      select: {
        bookingRef: true,
        campaignKey: true,
        vendor: true,
        format: true,
        marketLabel: true,
      },
    }),
    db.billboardDelivery.findMany({
      where: bbdWhere,
      select: {
        bookingRef: true,
        reportedImpressions: true,
        estimatedCost: true,
      },
    }),
    db.doohOrder.findMany({
      where: doohOrderWhere,
      select: { orderId: true, campaignKey: true, screenNetwork: true, grossCost: true },
    }),
    db.doohPlay.findMany({
      where: doohPlayWhere,
      select: {
        orderId: true,
        campaignKey: true,
        playCount: true,
        estimatedAudience: true,
        qrScans: true,
      },
    }),
    db.broadcastPlanLine.findMany({
      where: bplWhere,
      select: {
        mediaPlanLine: true,
        campaignKey: true,
        station: true,
        programTier: true,
        plannedSpots: true,
        grossRate: true,
      },
    }),
    db.broadcastAsRun.findMany({
      where: asRunWhere,
      select: { mediaPlanLine: true, estimatedReach: true },
    }),
    db.callRecord.findMany({
      where: callWhere,
      select: { callStartTime: true, disposition: true },
    }),
    db.branchEvent.findMany({
      where: eventWhere,
      select: {
        eventCode: true,
        campaignKey: true,
        eventTitle: true,
        eventType: true,
        branchOrMarket: true,
        eventDate: true,
        budgetUsd: true,
      },
    }),
    db.branchRegistration.findMany({
      where: regWhere,
      select: {
        eventCode: true,
        attendanceStatus: true,
        appointmentBooked: true,
      },
    }),
    db.referral.findMany({
      where: referralWhere,
      select: { createdDt: true, referralStatus: true },
    }),
    db.campaign.findMany({ select: { campaignKey: true, campaignTitle: true, channelGroup: true } }),
    db.campaignSpendMonthly.findMany({
      where: spendWhere(f),
      select: { campaignKey: true, spendUsd: true },
    }),
    db.bankingAccount.findMany({
      where: { ...accountWhere(f), fundedFlag: true },
      select: { campaignKey: true },
    }),
    db.relationshipValueMart.findMany({
      where: relationshipMartWhere(f),
      select: { campaignKey: true, netContributionUsd: true },
    }),
  ]);

  const campaignMap = new Map(campaigns.map((c) => [c.campaignKey, c]));
  const titleOf = (key: string): string => campaignMap.get(key)?.campaignTitle ?? key;

  // ---------- KPIs ----------
  const dmDelivered = dmRows.filter((r) => r.mailStatus === "Delivered").length;
  const dmResponded = dmRows.filter((r) => r.responded).length;
  const dmQrScanned = dmRows.filter((r) => r.qrScanned).length;
  const connectedCalls = callRows.filter((r) => CONNECTED_DISPOSITIONS.has(r.disposition)).length;

  const kpis: OmnichannelResponse["kpis"] = {
    dmDelivered,
    dmResponseRate: round4(safeDiv(dmResponded, dmDelivered)),
    qrScanRate: round4(safeDiv(dmQrScanned, dmDelivered)),
    billboardImpressions: sumBy(bbdRows, (r) => r.reportedImpressions),
    doohPlays: sumBy(doohPlayRows, (r) => r.playCount),
    tvSpots: asRunRows.length,
    tvReach: sumBy(asRunRows, (r) => r.estimatedReach),
    calls: callRows.length,
    connectedRate: round4(safeDiv(connectedCalls, callRows.length)),
    branchAttendees: regRows.filter((r) => r.attendanceStatus === "Attended").length,
    referralCompleted: referralRows.filter((r) => r.referralStatus === "Completed").length,
  };

  // ---------- direct mail monthly ----------
  const dmByMonth = groupBy(dmRows, (r) => monthKey(r.mailDate));
  const dmAxis = monthAxis(f.from, f.to, dmRows.map((r) => r.mailDate));
  const directMailMonthly = dmAxis.map((m) => {
    const k = monthKey(m);
    const rows = dmByMonth.get(k) ?? [];
    const delivered = rows.filter((r) => r.mailStatus === "Delivered").length;
    const responses = rows.filter((r) => r.responded).length;
    const qrScans = rows.filter((r) => r.qrScanned).length;
    return {
      month: k,
      jobs: new Set(rows.map((r) => r.orderNo)).size,
      delivered,
      responses,
      qrScans,
      responseRate: round4(safeDiv(responses, delivered)),
      postage: round2(sumBy(rows, (r) => r.postageUsd)),
    };
  });

  // ---------- direct mail campaigns ----------
  const dmOrdersByCmp = groupBy(dmOrderRows, (r) => r.campaignKey);
  const dmByCmp = groupBy(dmRows, (r) => r.campaignKey);
  const dmCampaignKeys = new Set([...dmByCmp.keys(), ...dmOrdersByCmp.keys()]);
  const directMailCampaigns = Array.from(dmCampaignKeys)
    .map((key) => {
      const rows = dmByCmp.get(key) ?? [];
      const orders = dmOrdersByCmp.get(key) ?? [];
      const delivered = rows.filter((r) => r.mailStatus === "Delivered").length;
      const responses = rows.filter((r) => r.responded).length;
      const qrScans = rows.filter((r) => r.qrScanned).length;
      const cost = sumBy(orders, (r) => r.estimatedCost);
      return {
        campaignKey: key,
        campaignTitle: titleOf(key),
        jobs: orders.length,
        delivered,
        responses,
        responseRate: round4(safeDiv(responses, delivered)),
        qrRate: round4(safeDiv(qrScans, delivered)),
        cost: round2(cost),
        costPerResponse: round2(safeDiv(cost, responses)),
      };
    })
    .sort((a, b) => b.responses - a.responses);

  // ---------- billboards ----------
  const bbdByBooking = groupBy(bbdRows, (r) => r.bookingRef);
  const billboards = bbRows
    .map((b) => {
      const rows = bbdByBooking.get(b.bookingRef) ?? [];
      const impressions = sumBy(rows, (r) => r.reportedImpressions);
      const cost = sumBy(rows, (r) => r.estimatedCost);
      return {
        campaignKey: b.campaignKey,
        campaignTitle: titleOf(b.campaignKey),
        market: b.marketLabel,
        vendor: b.vendor,
        format: b.format,
        weeks: rows.length,
        impressions,
        cost: round2(cost),
        cpm: round2(safeDiv(cost, impressions) * 1000),
      };
    })
    .filter((b) => b.weeks > 0)
    .sort((a, b) => b.impressions - a.impressions);

  // ---------- DOOH ----------
  const doohOrderMap = new Map(doohOrderRows.map((o) => [o.orderId, o]));
  const playsByOrder = groupBy(doohPlayRows, (r) => r.orderId);
  const dooh = Array.from(playsByOrder.entries())
    .map(([orderId, rows]) => {
      const order = doohOrderMap.get(orderId);
      const campaignKey = order?.campaignKey ?? rows[0].campaignKey;
      return {
        campaignKey,
        campaignTitle: titleOf(campaignKey),
        network: order?.screenNetwork ?? "Unknown",
        plays: sumBy(rows, (r) => r.playCount),
        audience: sumBy(rows, (r) => r.estimatedAudience),
        qrScans: sumBy(rows, (r) => r.qrScans),
        cost: round2(order?.grossCost ?? 0),
      };
    })
    .sort((a, b) => b.plays - a.plays);

  // ---------- broadcast ----------
  const asRunByLine = groupBy(asRunRows, (r) => r.mediaPlanLine);
  const bplByGroup = groupBy(bplRows, (r) => `${r.campaignKey}||${r.station}||${r.programTier}`);
  const broadcast = Array.from(bplByGroup.entries())
    .map(([, lines]) => {
      const first = lines[0];
      const airedRows = lines.flatMap((l) => asRunByLine.get(l.mediaPlanLine) ?? []);
      const reach = sumBy(airedRows, (r) => r.estimatedReach);
      const cost = sumBy(lines, (l) => l.plannedSpots * l.grossRate);
      return {
        campaignKey: first.campaignKey,
        campaignTitle: titleOf(first.campaignKey),
        station: first.station,
        tier: first.programTier,
        spots: sumBy(lines, (l) => l.plannedSpots),
        aired: airedRows.length,
        reach,
        cost: round2(cost),
        costPerThousand: round2(safeDiv(cost, reach) * 1000),
      };
    })
    .sort((a, b) => b.reach - a.reach);

  // ---------- calls ----------
  const callsByMonth = groupBy(callRows, (r) => monthKey(r.callStartTime));
  const callAxis = monthAxis(f.from, f.to, callRows.map((r) => r.callStartTime));
  const callsMonthly = callAxis.map((m) => {
    const k = monthKey(m);
    const rows = callsByMonth.get(k) ?? [];
    return {
      month: k,
      calls: rows.length,
      connected: rows.filter((r) => CONNECTED_DISPOSITIONS.has(r.disposition)).length,
      converted: rows.filter((r) => r.disposition === "Converted").length,
    };
  });

  const dispCounts = new Map<string, number>();
  for (const r of callRows) bump(dispCounts, r.disposition, 1);
  const callDispositions = Array.from(dispCounts.entries())
    .map(([disposition, count]) => ({ disposition, count }))
    .sort((a, b) => b.count - a.count);

  // ---------- branch events ----------
  const regByEvent = groupBy(regRows, (r) => r.eventCode);
  const branchEvents = eventRows
    .map((e) => {
      const regs = regByEvent.get(e.eventCode) ?? [];
      return {
        eventCode: e.eventCode,
        title: e.eventTitle,
        type: e.eventType,
        market: e.branchOrMarket,
        date: dateKey(e.eventDate),
        registrations: regs.length,
        attended: regs.filter((r) => r.attendanceStatus === "Attended").length,
        appointments: regs.filter((r) => r.appointmentBooked).length,
        budget: round2(e.budgetUsd),
      };
    })
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.eventCode < b.eventCode ? -1 : 1));

  // ---------- referrals ----------
  const refByMonth = groupBy(referralRows, (r) => monthKey(r.createdDt));
  const refAxis = monthAxis(f.from, f.to, referralRows.map((r) => r.createdDt));
  const referrals = refAxis.map((m) => {
    const k = monthKey(m);
    const rows = refByMonth.get(k) ?? [];
    return {
      month: k,
      completed: rows.filter((r) => r.referralStatus === "Completed").length,
      pending: rows.filter((r) => r.referralStatus === "Pending").length,
      expired: rows.filter((r) => r.referralStatus === "Expired").length,
      rejected: rows.filter((r) => r.referralStatus === "Rejected").length,
    };
  });

  // ---------- channel compare ----------
  const spendByChannel = new Map<string, number>();
  for (const r of spendRows) {
    const ch = CHANNEL_MAP[campaignMap.get(r.campaignKey)?.channelGroup ?? ""];
    if (ch) bump(spendByChannel, ch, r.spendUsd);
  }
  const fundedByChannel = new Map<string, number>();
  for (const r of accountRows) {
    if (!r.campaignKey) continue;
    const ch = CHANNEL_MAP[campaignMap.get(r.campaignKey)?.channelGroup ?? ""];
    if (ch) bump(fundedByChannel, ch, 1);
  }
  const contribByChannel = new Map<string, number>();
  for (const r of valueRows) {
    const ch = CHANNEL_MAP[campaignMap.get(r.campaignKey)?.channelGroup ?? ""];
    if (ch) bump(contribByChannel, ch, r.netContributionUsd);
  }
  const channelCompare = COMPARE_CHANNELS.map((channel) => {
    const spend = spendByChannel.get(channel) ?? 0;
    const funded = fundedByChannel.get(channel) ?? 0;
    return {
      channel,
      spend: round2(spend),
      fundedAccounts: funded,
      cac: round2(safeDiv(spend, funded)),
      contribution: round2(contribByChannel.get(channel) ?? 0),
    };
  });

  const res: OmnichannelResponse = {
    kpis,
    directMailMonthly,
    directMailCampaigns,
    billboards,
    dooh,
    broadcast,
    callsMonthly,
    callDispositions,
    branchEvents,
    referrals,
    channelCompare,
  };
  return NextResponse.json(res);
}
