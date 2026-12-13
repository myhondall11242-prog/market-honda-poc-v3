import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { normalizeCommerceOrders, commerceMonthly } from "@/lib/server/commerce";

export const dynamic = "force-dynamic";

export const GET = async () => {
  const [orders, fxRates] = await Promise.all([
    db.ecomOrdersMonthly.findMany({
      select: {
        orderMonth: true,
        currency: true,
        orderStatus: true,
        orders: true,
        orderTotalAmount: true,
      },
      orderBy: { orderMonth: "asc" },
    }),
    db.fxRate.findMany({ orderBy: { rateDate: "asc" } }),
  ]);

  const normalized = normalizeCommerceOrders(
    orders.map((o) => ({ ...o, orderTotalAmount: Number(o.orderTotalAmount) })),
    fxRates
  );
  const recognized = normalized.filter((r) => r.recognized);
  const recognizedKnownFx = recognized.filter((r) => r.usdAmount !== null);
  const recognizedOrders = recognized.reduce((a, r) => a + r.orders, 0);
  const recognizedUsdOrders = recognizedKnownFx.reduce((a, r) => a + r.orders, 0);
  const recognizedSalesUsd = recognizedKnownFx.reduce((a, r) => a + (r.usdAmount ?? 0), 0);

  const monthly = commerceMonthly(normalized).map((m) => ({
    ...m,
    recognizedSalesUsd: Math.round(m.recognizedSalesUsd * 100) / 100,
    otherSalesUsd: Math.round(m.otherSalesUsd * 100) / 100,
    unrecognizedFxRows: normalized.filter((r) => r.recognized && r.month === m.month && r.usdAmount === null).length,
  }));

  const byStatus = [...new Set(normalized.map((r) => r.status))].sort().map((status) => {
    const rows = normalized.filter((r) => r.status === status);
    return {
      status,
      orders: rows.reduce((a, r) => a + r.orders, 0),
      nativeAmount: Math.round(rows.reduce((a, r) => a + r.nativeAmount, 0) * 100) / 100,
      currencies: rows.map((r) => r.currency).join(", "),
      recognized: rows.some((r) => r.recognized),
    };
  });

  const byCurrency = [...new Set(normalized.map((r) => r.currency))].sort().map((currency) => {
    const rows = normalized.filter((r) => r.currency === currency);
    return {
      currency,
      orders: rows.reduce((a, r) => a + r.orders, 0),
      nativeAmount: Math.round(rows.reduce((a, r) => a + r.nativeAmount, 0) * 100) / 100,
      recognizedOrders: rows.filter((r) => r.recognized).reduce((a, r) => a + r.orders, 0),
      recognizedNativeAmount: Math.round(rows.filter((r) => r.recognized).reduce((a, r) => a + r.nativeAmount, 0) * 100) / 100,
      recognizedSalesUsd: Math.round(rows.filter((r) => r.recognized).reduce((a, r) => a + (r.usdAmount ?? 0), 0) * 100) / 100,
      missingFxRows: rows.filter((r) => r.recognized && r.usdAmount === null).length,
    };
  });

  return NextResponse.json({
    kpis: {
      totalOrders: normalized.reduce((a, r) => a + r.orders, 0),
      recognizedOrders,
      recognizedSalesUsd: Math.round(recognizedSalesUsd * 100) / 100,
      aovUsd: recognizedUsdOrders ? Math.round((recognizedSalesUsd / recognizedUsdOrders) * 100) / 100 : null,
      sourceMonths: new Set(normalized.map((r) => r.month)).size,
      fxIncompleteRecognizedRows: recognized.filter((r) => r.usdAmount === null).length,
    },
    monthly,
    byStatus,
    byCurrency,
    sourceNote: "Commerce is operational order data; it has no campaign key and must not be used for marketing ROAS.",
  });
};
