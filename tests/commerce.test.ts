import test from "node:test";
import assert from "node:assert/strict";
import { fxRateForMonth, isRecognizedOrder, normalizeCommerceOrders } from "@/lib/server/commerce";

const month = (s: string) => new Date(s);

const rates = [
  { rateDate: month("2026-04-25"), baseCcy: "USD", quoteCcy: "CAD", rate: 1.25 },
  { rateDate: month("2026-04-30"), baseCcy: "USD", quoteCcy: "CAD", rate: 1.4 },
  { rateDate: month("2026-05-15"), baseCcy: "USD", quoteCcy: "EUR", rate: 0.9 },
];

test("recognized sales use completed and shipped orders only", () => {
  assert.equal(isRecognizedOrder("completed"), true);
  assert.equal(isRecognizedOrder("SHIPPED"), true);
  assert.equal(isRecognizedOrder("CANCELLED"), false);
  assert.equal(isRecognizedOrder("REFUNDED"), false);
});

test("FX uses latest USD-base rate on or before month end", () => {
  assert.equal(fxRateForMonth("CAD", "2026-04", rates), 1.4);
  assert.equal(fxRateForMonth("USD", "2026-04", rates), 1);
  assert.equal(fxRateForMonth("CAD", "2026-03", rates), null);
});

test("native amounts convert to USD without gap filling or zero rates", () => {
  const rows = normalizeCommerceOrders(
    [
      { orderMonth: month("2026-04-01"), currency: "CAD", orderStatus: "COMPLETED", orders: 10, orderTotalAmount: 1400 },
      { orderMonth: month("2026-04-01"), currency: "USD", orderStatus: "CANCELLED", orders: 3, orderTotalAmount: 99 },
      { orderMonth: month("2026-04-01"), currency: "EUR", orderStatus: "SHIPPED", orders: 2, orderTotalAmount: 180 },
    ],
    rates
  );
  assert.equal(rows[0].usdAmount, 1000);
  assert.equal(rows[0].fxRateUsed, 1.4);
  assert.equal(rows[1].usdAmount, 99);
  assert.equal(rows[2].usdAmount, null);
});
