# Task 1-a — Backend API Routes (Digital / Ecom / Experiments / Brand / Schema)

Agent: backend-api agent (Task 1-a)
Status: COMPLETE — all 5 route files created, zero TypeScript errors in the new files, zero ESLint
problems in the new files, dev server hot-reloaded each route, all 5 endpoints verified with curl
(valid JSON, HTTP 200), including filtered and unfiltered variants.

## Files created (only these 5, no existing file touched)

1. `src/app/api/digital/route.ts`      -> DigitalResponse
2. `src/app/api/ecom/route.ts`         -> EcomResponse
3. `src/app/api/experiments/route.ts`  -> ExperimentsResponse
4. `src/app/api/brand/route.ts`        -> BrandResponse
5. `src/app/api/schema/route.ts`       -> SchemaResponse

All routes follow the reference pattern from `/api/campaigns` and `/api/overview`:
`export const dynamic = "force-dynamic"`, `GET(req: Request)` starts with
`const f = await parseFilters(req);`, imports the response type from `@/lib/api-types`,
builds a fully-typed `const res: XResponse = {...}` and returns `NextResponse.json(res)`.
Where-builders come from `@/lib/server/filters` (webSessionWhere, emailWhere, ecomOrderWhere,
spendWhere); math/date helpers from `@/lib/server/helpers`. Rates are decimals rounded via round4,
money via round2, months "YYYY-MM", dates "YYYY-MM" / "YYYY-MM-DD" via monthKey/dateKey.
No console.log, no test files.

## /api/digital
- Web: webSessionWhere (campaign incl. unattributed NULL rows, market via geoRegion, day range).
  webKpis: sessions, engagedRate = sessionEngaged/total, submitRate = appSubmitted/total,
  avgSessionsPerDay = sessions / distinct session days.
  webDaily grouped by dateKey(sessionStartTime) (asc). landingPages (by landingPagePath),
  devices (deviceCategory), channels (channelGroup) — each with sessions/engagedRate/submitRate,
  sorted sessions desc.
- Email: emailWhere. KPI sums + deliveryRate=delivered/sent, openRate/clickRate/optOutRate over
  delivered, bounceRate over sent. emailDaily by sendDt (asc). emailCampaigns grouped by
  campaignKey joined to dim_campaign title, rates over per-campaign delivered, sorted sends desc.
- Social: INLINE where (Prisma.SocialPostSnapshotWhereInput) — campaignKey filter only +
  dayRange on publishedDate (per spec; no platform filter). KPIs: posts, reach, engagements
  (likesReactions+comments+shares), engagementRate, linkClicks. socialPlatform grouped by
  platform, sorted reach desc.

## /api/ecom
- Orders via ecomOrderWhere; items fetched for the filtered orderIds in chunks of 500
  (`orderId: { in: chunk }`); products via db.ecomProduct.findMany; spend via spendWhere summed
  per campaignKey.
- NET = orderStatus NOT IN (Cancelled, Returned, Refunded). kpis: orders (all), netSales (net),
  aov = netSales / net order count, returnRate = (Returned+Refunded)/orders, roas = netSales /
  ecomSpend, ecomSpend = spend sums restricted to campaigns present in byCampaign (all 3000 seeded
  orders carry a campaignKey; 4 campaigns have orders), unitsSold = quantity of net-order items.
- monthly grouped by monthKey(orderTs) (asc; months without orders omitted, matching the literal
  spec "group orders by month"). statusMix by orderStatus (orders desc). categories from net-order
  items joined products (revenue = salePrice*quantity, distinct orderIds). topProducts per sku
  (margin = (revenue - unitCostUsd*qty) / revenue), revenue desc, top 12. byCampaign: attributed
  orders only; orders = all orders for the campaign, revenue = net revenue, aov = net revenue /
  net order count (mirrors the KPI aov definition), spend from the spend map, roas = revenue/spend,
  sorted revenue desc. payments by paymentMethod: orders (all), amount = net order totals, amount desc.

## /api/experiments (query params intentionally ignored)
- All ExperimentVariant rows grouped by experimentId (ordered experimentId, id). Window formatted
  "Feb 15 – Mar 20, 2024" via Intl.DateTimeFormat("en-US", {month:"short",day:"numeric"(,year)}),
  always timeZone:"UTC" to avoid drift; begin year omitted when both dates share a year (all seeded
  windows are single-year, so output matches the spec example exactly).
- Variants ordered control first (stable). rate = safeDiv(converted, eligible); for treatments
  liftAbs/liftRel vs control rate; significant = twoProportionZ pValue < 0.05;
  confidence = round4(1 - pValue). Control row: liftAbs/liftRel 0, significant false, confidence 0.
- bestVariant = max-liftRel among significant treatments with liftRel > 0 (null if none);
  bestLiftRel accordingly. summary: total 12, completed 11, running 1, winners 3, avgLift 0.1832.

## /api/brand (query params intentionally ignored)
- All BrandLiftSurvey rows + campaign map (title + channelGroup). pct fields (0-100) divided by
  100 to decimals, round4.
- waves: every row sorted by date (then campaignKey, wave). lift: campaigns having BOTH Pre-Wave
  and Post-Wave (multiple rows per wave averaged); lift/relLift/considerationLift/recallLift,
  markets = distinct marketCodes across all of the campaign's waves; sorted lift desc
  (10 of 11 seeded campaigns qualify; CMP-8201 has no Pre-Wave).
- byMarket: (campaign, market) pairs having both pre+post rows, grouped by market -> avg pre,
  avg post, lift; sorted lift desc. byMethod: waves = ALL wave rows per collectionMethod;
  avgLift = mean of campaign pre/post lift attributed to each distinct method found among that
  campaign's POST waves; sorted waves desc. timeline: waves grouped by monthKey(surveyDate) (asc).

## /api/schema (query params intentionally ignored)
- tables = UNION of schema_column tableNames (99) and gold_entity_catalog goldTables (100) so the
  catalog-only registration `fact_campaign_spend_monthly` still appears (columns: []). Metadata
  (tableKind/domain/rowCount/grain/note) from GoldEntityCatalog with the specified fallback
  (SchemaColumn kind/domain, rowCount 0, grain "-", note ""); columns ordered by insertion id;
  tables sorted by name asc.
- groups = tableKind counts over the tables array (count desc, kind asc).
- marts from GoldMartCatalog (all fields), sorted martTable asc.
- stats: tables 100, columns 1403 (total SchemaColumn rows), materialized 100
  (catalog rowCount > 0), totalRows 1,185,797 (catalog sum).

## Verification (curl against the running dev server on :3000)

| Endpoint | Result |
| --- | --- |
| `/api/digital?from=2024-07-01&to=2025-06-30` | 200 — `{"webKpis":{"sessions":7787,"engagedRate":0.5939,"submitRate":0.0171,"avgSessionsPerDay":21.33},"webDaily":[{"date":"2024-07-01"...` |
| `/api/digital` (no params) | 200 — sessions 11619, 320 social posts |
| `/api/digital?...&campaign=CMP-2001` | 200 — 3405 sessions (incl. unattributed NULL-campaign rows) |
| `/api/digital?...&market=MKT-ATL` | 200 — geoRegion filter applied |
| `/api/ecom?from=2024-07-01&to=2025-06-30` | 200 — `{"kpis":{"orders":2284,"netSales":468103.23,"aov":247.94,"returnRate":0.1108,"roas":2.04,"ecomSpend":229088.12,"unitsSold":3849},"monthly":[...]}` |
| `/api/ecom` (no params) | 200 — orders 3000, netSales 673443.1, returnRate 0.1087 |
| `/api/ecom?...&campaign=CMP-9003` | 200 — 943 orders, ecomSpend 103464.73 (single campaign) |
| `/api/experiments` | 200 — `{"experiments":[{"experimentId":"EXP-001","name":"Checking Landing Page Hero Test",...,"window":"Feb 15 – Mar 20, 2024"...` summary {total:12, completed:11, running:1, winners:3, avgLift:0.1832} |
| `/api/brand` | 200 — `{"waves":[{"waveId":"SW-00051",...,"awareness":0.387,...}]`; 99 waves, 10 lift rows, 10 markets, 3 methods, 14 timeline months |
| `/api/schema` | 200 — `{"groups":[{"kind":"Fact","count":51},...],"tables":[{"tableName":"audit_campaign_crosswalk",...`; stats {tables:100, columns:1403, materialized:100, totalRows:1185797}, 17 marts |

Also validated: `bunx tsc --noEmit` reports ZERO errors in the 5 new route files;
`bun run lint` reports ZERO problems in the 5 new route files. dev.log clean for these routes.

## Notes for downstream agents

- PRE-EXISTING (not mine, cannot touch): `src/components/tabs/ecom-tab.tsx` is missing the
  `BarChart` import in its recharts import list -> `react/jsx-no-undef` eslint errors at lines
  161/184 and TS2304; the ecom Payments/Categories charts will crash at runtime until the frontend
  agent adds `BarChart` to the recharts import. Same file has a `labelFormatter={fmtMonth}`
  typing warning. `src/lib/server/filters.ts` has pre-existing TS2694 errors for
  `Prisma.DateTimeNullableFilter` (type not generated by this Prisma 6 client); harmless at
  runtime (Next dev uses SWC and serves fine), but a `tsc` gate would flag it.
- The dev server on :3000 was restarted by the system once mid-task (it was down for ~2 min);
  it recovered on its own and all routes were re-verified afterwards.
- Data conventions relied on (verified in the seeded DB): WebSession window 2024-01-01..2025-06-30
  (547 days, 11619 rows, 5321 with NULL campaignKey); EmailDaily 5 campaigns; SocialPostSnapshot
  320 posts / 5 platforms; EcomOrder 3000 rows all attributed across 4 campaigns
  (CMP-9002/9003/9004 + one more outside the test window); ExperimentVariant 25 rows / 12
  experiments; BrandLiftSurvey 99 rows / 11 campaigns / Pre-Mid-Post waves / 10 state markets /
  3 methods; SchemaColumn 1403 rows / 99 tables; GoldEntityCatalog 100; GoldMartCatalog 17.
