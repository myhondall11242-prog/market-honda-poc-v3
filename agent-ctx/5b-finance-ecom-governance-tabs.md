# Task 5-b — Frontend Tabs Rework (Finance / E-Commerce / Governance / Paid Media + page.tsx)

Agent: frontend agent (Task 5-b)
Status: COMPLETE — 4 tab components reworked to the new `gold_business` DTOs plus the small
page.tsx edits. `bunx tsc --noEmit` reports ZERO errors in all 5 files (grep filter empty),
`bun run lint` reports zero problems in all 5 files (only a pre-existing unrelated warning in
`prisma/seed.ts`), dev server compiles clean, and all 4 tabs were smoke-tested in a headless
browser (section titles, table rows, KPI values and recharts SVGs verified against live API
data; zero page/console errors). Screenshots: `agent-ctx/5b-finance.png`, `5b-ecom.png`,
`5b-governance.png`, `5b-paidmedia.png`.

## Files changed (only these 5)

1. `src/components/tabs/finance-tab.tsx` — `export function FinanceTab()`
2. `src/components/tabs/ecom-tab.tsx` — `export function EcomTab()`
3. `src/components/tabs/governance-tab.tsx` — `export function GovernanceTab()`
4. `src/components/tabs/paid-media-tab.tsx` — `export function PaidMediaTab()`
5. `src/app/page.tsx` — 2 small copy edits (sidebar footer + Schema Explorer description)

All tabs keep `"use client"`, fetch via `useAnalyticsQuery<XResponse>("finance" | "ecom" |
"governance" | "paid-media")` from `@/lib/api`, and use only existing shared building blocks
(KpiCard, ChartCard, EmptyState, DataTable/Column, ChartTooltip, shadcn ui badge/card/
separator/skeleton/progress/accordion, recharts, lucide-react, fmt* helpers, chart-theme
constants). No new dependencies. Teal-first CHART_COLORS palette; no blue/indigo. ChartTooltip
always uses the `labelFormatter={(l) => fmtMonth(String(l))}` wrapper pattern. No console.log,
no test files. Mobile-first responsive grids preserved (`grid-cols-2 → md:grid-cols-3 →
xl:grid-cols-6` etc.).

## 1. FinanceTab (FinanceResponse)

- KPI row (6): Platform Spend (CreditCard, slate), Invoiced (Receipt, cyan), GL Posted
  (BookOpenCheck, violet), Invoice−GL Variance (Scale, amber — KpiValueCard with value colored
  emerald/rose by sign via `varianceTone`), Reconciliation Rate (CheckCircle2, teal, "share of
  finance links matched"), Pending Links (Hourglass, rose, description shows
  `open variance $X` from `openVarianceUsd`).
- "Three-way reconciliation" ComposedChart (monthly) — unchanged; statusMix card list —
  unchanged; varianceByCampaign DataTable — unchanged.
- NEW "Vendor media lines" DataTable (`vendorLines`): Source (mono sourceTable), Platform,
  Period (mono), Campaign, Spend, Impressions (compact), Clicks (compact), CPC, Resolution
  badge (emerald resolved / amber pending / rose unmatched), `maxHeight="max-h-96"`, sorted by
  spend desc.
- NEW "GL vs invoice by month" ComposedChart (`glMonthly`): invoiceNet + glNet lines (left $
  axis), variance bars on right axis with per-month Cell fill GOOD (>=0) / BAD (<0), x = month
  via fmtMonth.
- NEW "Spend by source table" card (`sourceMix`): horizontal BarChart of spend by sourceTable
  (truncated mono tick labels, LabelList with compact $) + compact rows-per-source chip grid
  below a Separator.
- Removed: invoices table, GL postings table/accountMix pie, `gl`/`invoices`/`accountMix`
  references, `pendingInvoices`/`unmatchedValue` KPIs, unused helpers (magnitudeTone,
  invoiceStatusClass, lineTypeClass, fmtPeriod) and unused imports (useMemo, fmtDate, Pie*).

## 2. EcomTab (EcomResponse)

- KPI row (6): Orders (ShoppingCart, teal), Net Sales (DollarSign, cyan), AOV (Receipt, amber),
  Return Rate (RotateCcw, rose, pct), Gross Sales (TrendingUp, violet, "before returns"), and
  avgTax/avgShipping folded into one compact card "Avg Tax & Shipping" (Coins, slate) with
  value = tax+shipping and description `tax $X · shipping $Y per order`.
- "Monthly performance" ComposedChart (orders bars + net sales line) — unchanged.
- "Order status mix": DataTable (status badge, Orders, Amount, Tax, Shipping) sorted by orders
  desc — replaces the old orders-only pie so the amount/tax/shipping columns are surfaced.
- NEW "Category economics" card (`categoryPrices`): horizontal BarChart of avgPrice by category
  with avgMargin rendered as right-side LabelList (pct); currency tooltip.
- NEW "Product catalog" DataTable (`catalog`): SKU (mono), Product (+brand subtext), Category,
  List Price, Unit Cost, Margin (pct colored emerald >=0.4 / amber >=0.25 / rose), Active badge
  (emerald/slate), `maxHeight="max-h-96"`, sorted by margin desc.
- Removed entirely: byCampaign ROAS table, payments chart, categories revenue chart,
  topProducts table, STATUS_COLORS pie palette, fmtX import. recharts import list now exactly
  matches usage (incl. BarChart + LabelList) — the historical missing-BarChart-import defect is
  gone.

## 3. GovernanceTab (GovernanceResponse)

- `approved` → `resolved` everywhere: crosswalk KPI (Resolution Rate description now "crosswalk
  mappings resolved"), bySource columns renamed to "Resolved Mappings" / "Resolved %" (progress
  bar + tone logic kept).
- Coverage section replaced: NEW "Attribution coverage by platform" DataTable (`coverage`):
  Platform, Months Covered, Source Rows (compact), Distinct Campaigns, Attributed Spend
  (fmtCurrency), delivered sort order (no initialSort), `max-h-96`. The old dqTable accordion
  (dqRows/goldTables/useCases/sha) is gone.
- NEW "FX rates" ChartCard next to it (grid xl:grid-cols-3, coverage spans 2): groups `fxRates`
  by pair via useMemo, keeps the latest date per pair, renders a compact 6-tile stat grid —
  Pair (mono teal), rate `toFixed(4)`, "as of {fmtDate}".
- Unresolved-tokens subtitle reworded to "still awaiting crosswalk resolution".
- Kept as-is (field-name adaptation only): KPI row, medallion lineage (Bronze / Silver (DQX) /
  gold_business layers render with the existing gold/teal styling), resolution-by-source table,
  unresolved tokens table, resolutionStatus table, acceptance checks table, use case map
  accordion, KPI dictionary. Accordion still used for the use case map.

## 4. PaidMediaTab (PaidMediaResponse)

- `ads` is now a registry: "Ad registry" DataTable with Ad (mono adId + campaignTitle subtext),
  Platform, Format, Market (mono), Flight (`fmtDate(effectiveStart) → fmtDate(effectiveEnd)`,
  mono), Resolution badge (emerald Resolved / amber otherwise). Removed impressions/clicks/ctr/
  spend/submissions columns; initialSort adId asc; section retitled from "Top ads".
- Everything else untouched: KPI row, daily delivery chart, platform performance table,
  creative format mix, model vs vendor spend, reach & frequency.

## 5. page.tsx (small edits only)

- Sidebar footer: "Bronze → Silver (DQX) → Gold · 99 tables · 10 use cases" →
  "Bronze → Silver (DQX) → gold_business · 39 tables · 10 use cases".
- Schema Explorer TABS description → "Browse all 39 tables in the gold_business schema —
  dimensions, marts, reference data and lineage".
- Digital Engagement "(UC03)" description untouched; no other TABS entries modified.

## Verification evidence

- `bunx tsc --noEmit 2>&1 | grep -E "finance-tab|ecom-tab|governance-tab|paid-media-tab|page\.tsx"`
  → EMPTY. (Remaining project errors are only pre-existing ones in examples/, prisma/,
  skills/ — outside this task's scope.)
- `bun run lint` → 0 errors / 0 warnings in these 5 files.
- curl confirmed live DTO fields: finance (kpis incl. pendingLinks=161, openVarianceUsd,
  vendorLines 40 rows, glMonthly 18 months, sourceMix 6 tables), ecom (avgTax/avgShipping,
  catalog 30 SKUs, categoryPrices 9 categories), governance (crosswalk.resolved, coverage 8
  platforms, fxRates 6 pairs), paid-media (ads registry with effectiveStart/End +
  resolutionStatus).
- Headless browser (agent-browser): all 4 tabs navigated, zero page errors, recharts SVGs
  rendered (10 chart surfaces on Finance), real values verified in DOM (e.g. "open variance
  $15.1K", "AVG TAX & SHIPPING $16.73 · tax $9.98 · shipping $6.75 per order", "EUR/USD 1.0979
  as of Jun 1, 2025", "Jan 1, 2024 → Mar 12, 2024 · Resolved"). Sidebar footer text confirmed
  rendered. dev.log tail shows all API routes 200 with no compile errors.
