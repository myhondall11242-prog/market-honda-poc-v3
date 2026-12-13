import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { parseFilters, bankingWhere } from "@/lib/server/filters";
import { monthKey, safeDiv, round4, groupBy, sumBy, withErrorHandler } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

export const GET = withErrorHandler("banking", async (req: Request) => {
  const f = await parseFilters(req);
  const [rows, products, markets] = await Promise.all([
    db.bankingFundedAccountsMonthly.findMany({
      where: bankingWhere(f),
      select: {
        openingMonth: true,
        productId: true,
        marketId: true,
        openedAccounts: true,
        fundedAccounts: true,
      },
    }),
    db.product.findMany({ select: { productId: true, productName: true } }),
    db.market.findMany({ select: { marketId: true, marketDisplayName: true } }),
  ]);
  const productName = new Map(products.map((p) => [p.productId, p.productName]));
  const marketName = new Map(markets.map((m) => [m.marketId, m.marketDisplayName]));

  const monthly = Array.from(groupBy(rows, (r) => monthKey(r.openingMonth)).entries())
    .map(([month, monthRows]) => {
      const opened = sumBy(monthRows, (r) => r.openedAccounts);
      const funded = sumBy(monthRows, (r) => r.fundedAccounts);
      return {
        month,
        openedAccounts: opened,
        fundedAccounts: funded,
        fundingRate: round4(safeDiv(funded, opened)),
      };
    })
    .sort((a, b) => a.month.localeCompare(b.month));

  const byProduct = Array.from(groupBy(rows, (r) => r.productId).entries())
    .map(([productId, productRows]) => {
      const opened = sumBy(productRows, (r) => r.openedAccounts);
      const funded = sumBy(productRows, (r) => r.fundedAccounts);
      return {
        productId,
        product: productName.get(productId) ?? productId,
        openedAccounts: opened,
        fundedAccounts: funded,
        fundingRate: round4(safeDiv(funded, opened)),
      };
    })
    .sort((a, b) => b.fundedAccounts - a.fundedAccounts);

  const byMarket = Array.from(groupBy(rows, (r) => r.marketId).entries())
    .map(([marketId, marketRows]) => {
      const opened = sumBy(marketRows, (r) => r.openedAccounts);
      const funded = sumBy(marketRows, (r) => r.fundedAccounts);
      return {
        marketId,
        market: marketName.get(marketId) ?? marketId,
        openedAccounts: opened,
        fundedAccounts: funded,
        fundingRate: round4(safeDiv(funded, opened)),
      };
    })
    .sort((a, b) => b.fundedAccounts - a.fundedAccounts);

  return NextResponse.json({
    monthly,
    byProduct,
    byMarket,
    sourceNote: "Banking funded accounts are operational outcomes, not marketing-attributed customers; do not combine with campaign CAC.",
  });
});
