import { monthKey } from "@/lib/server/helpers";

export interface CommerceOrder {
  orderMonth: Date;
  currency: string;
  orderStatus: string;
  orders: number;
  orderTotalAmount: number;
}

export interface FxRate {
  rateDate: Date;
  baseCcy: string;
  quoteCcy: string;
  rate: number;
}

export interface NormalizedOrder {
  month: string;
  currency: string;
  status: string;
  orders: number;
  nativeAmount: number;
  usdAmount: number | null;
  recognized: boolean;
  fxRateUsed: number | null;
}

export function isRecognizedOrder(status: string): boolean {
  return ["COMPLETED", "SHIPPED"].includes((status ?? "").toUpperCase());
}

/** Latest USD-base rate on or before the order month end. USD is identity. */
export function fxRateForMonth(
  currency: string,
  month: string,
  rates: FxRate[]
): number | null {
  const ccy = (currency ?? "").toUpperCase();
  if (ccy === "USD") return 1;
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const monthEnd = new Date(Date.UTC(year, monthNumber, 0));
  let best: FxRate | null = null;
  for (const rate of rates) {
    if (rate.baseCcy.toUpperCase() !== "USD") continue;
    if (rate.quoteCcy.toUpperCase() !== ccy) continue;
    if (!Number.isFinite(rate.rate) || rate.rate <= 0) continue;
    if (rate.rateDate.getTime() <= monthEnd.getTime() && (!best || rate.rateDate.getTime() > best.rateDate.getTime())) {
      best = rate;
    }
  }
  return best?.rate ?? null;
}

export function normalizeCommerceOrders(orders: CommerceOrder[], fxRates: FxRate[]): NormalizedOrder[] {
  return orders.map((order) => {
    const month = monthKey(order.orderMonth);
    const rate = fxRateForMonth(order.currency, month, fxRates);
    const nativeAmount = order.orderTotalAmount ?? 0;
    return {
      month,
      currency: order.currency?.toUpperCase() ?? "UNKNOWN",
      status: (order.orderStatus ?? "UNKNOWN").toUpperCase(),
      orders: order.orders ?? 0,
      nativeAmount,
      usdAmount: rate ? nativeAmount / rate : null,
      recognized: isRecognizedOrder(order.orderStatus),
      fxRateUsed: rate,
    };
  });
}

export function commerceMonthly(rows: NormalizedOrder[]) {
  const byMonth = new Map<string, NormalizedOrder[]>();
  for (const row of rows) {
    const list = byMonth.get(row.month) ?? [];
    list.push(row);
    byMonth.set(row.month, list);
  }
  return [...byMonth.entries()]
    .map(([month, monthRows]) => {
      const recognizedRows = monthRows.filter((r) => r.recognized);
      const otherRows = monthRows.filter((r) => !r.recognized);
      return {
        month,
        orders: monthRows.reduce((a, r) => a + r.orders, 0),
        recognizedOrders: recognizedRows.reduce((a, r) => a + r.orders, 0),
        recognizedSalesUsd: recognizedRows.reduce((a, r) => a + (r.usdAmount ?? 0), 0),
        otherOrders: otherRows.reduce((a, r) => a + r.orders, 0),
        otherSalesUsd: otherRows.reduce((a, r) => a + (r.usdAmount ?? 0), 0),
      };
    })
    .sort((a, b) => a.month.localeCompare(b.month));
}
