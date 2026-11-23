# Task 4-c — Finance & Advanced API Routes (finance / targets / experiments / brand / ecom / governance)

Agent: backend-api agent (Task 4-c)
Status: COMPLETE — all 6 route files fully rewritten for the gold_business schema, zero
TypeScript errors and zero ESLint problems in these files, all endpoints verified with curl
(base + `?from=2024-07-01&to=2025-06-30` + edge cases) returning HTTP 200 with valid JSON.
All response shapes validated key-by-key against the DTOs in `src/lib/api-types.ts`.

## Files rewritten (only these 6)

1. `src/app/api/finance/route.ts`      -> FinanceResponse
2. `src/app/api/targets/route.ts`      -> TargetsResponse
3. `src/app/api/experiments/route.ts`  -> ExperimentsResponse
4. `src/app/api/brand/route.ts`        -> BrandResponse
5. `src/app/api/ecom/route.ts`         -> EcomResponse
6. `src/app/api/governance/route.ts`   -> GovernanceResponse

All routes: `export const dynamic = "force-dynamic"`, `GET(req: Request)` starts with
`const f = await parseFilters(req);`, response typed as `const res: XResponse = {...}` and
returned via `NextResponse.json(res)`. Where-builders from `@/lib/server/filters`
(paidMediaWhere / vendorWhere / reconWhere / targetWhere / relWhere / brandWhere /
ecomWhere); math/date helpers from `@/lib/server/helpers` (round2/round4, safeDiv, monthKey,
dateKey, monthAxis, groupBy, bump, sumBy, twoProportionZ). No console.log, no test files,
no new dependencies.

## Implementation notes per route

### /api/finance (reconWhere + vendorWhere + paidMediaWhere + campaign dim)
- kpis: platformSpend = paid mart sum(spendUsd); invoiced/glPosted = recon mart
  sum(invoiceNetUsd / glNetUsd); invoiceGlVariance = invoiced-glPosted;
  reconciliationRate = links(Matched)/links(all); openVarianceUsd = sum |invoiceMinusGlUsd|
  for status !== "Matched"; pendingLinks = links where "Pending Review".
- monthly over monthAxis(recon spendMonths ∪ paid reportDate months): platformSpend from
  paid mart, invoiceNet/glNet/variance from recon. glMonthly = same recon grouping
  (month asc). statusMix grouped by reconciliationStatus (invoiceNet desc).
- vendorLines: vendor mart ordered reportDate desc (tiebreak sourceTable, sourceCampaignId),
  top 40; period = "reportDate → reportEndDate"; campaignTitle from mart campaignName.
- varianceByCampaign: paid spend by campaignKey vs vendor spendAmount by resolvedCampaignKey
  (44 null-key vendor rows skipped for this section only); variance = vendor-model;
  variancePct = (vendor-model)/model; title from dim_campaign with vendor campaignName
  fallback; sorted |variance| desc, top 20.
- sourceMix: vendor mart by sourceTable (spend desc, rows = sum sourceRowCount).

### /api/targets (targetWhere + relWhere + override candidates + product/market dims)
- kpis: gap = actualFunded - targetFunded (negative = behind; attainment 0.965 unfiltered);
  monthsOnTrack = months with month-level actual >= target; monthsTotal = distinct months.
- monthly over monthAxis(target months ∪ rel valueMonths): actualContribution from
  mart_demo_relationship_value_monthly sum(netRelationshipContributionUsd) by valueMonth.
  NOTE: rel mart contribution ramps 9k (2024-01) → ~300k (2024-09) → 167k (2025-06); the
  2024-H1 actualContribution << targetContribution is a seed-data artifact, not a bug.
- byProduct (target desc) / byMarket: target, actual, attainment, gap = actual-target.
- overrides: product/market filters respected, DATE RANGE INTENTIONALLY IGNORED (full
  40-row review queue, latest targetMonth first, top 40); amount = selectedContributionUsd;
  reason ?? "".
- planVersions from the attainment mart (PLAN-2024.v3 / PLAN-2025.v1).

### /api/experiments (params intentionally ignored — verified identical payload with filters)
- mart_demo_experiment_variant grouped by experimentId (12 experiments, 28 variant rows);
  joined to dim_web_experiment_variant by testKey+variantId for name/hypothesis/
  primaryMetric/status/ownerTeam/variant label (all 28 mart rows match a dim row in the
  seed). Fallbacks per spec: campaignName / "" / primaryEvent / "Completed" / "Unknown" /
  variantId. campaignTitle prefers the mart campaignName, then dim_campaign.
- window via Intl.DateTimeFormat("en-US", {month:"short",day:"numeric"(,year),timeZone:"UTC"}),
  start year omitted when single-year ("Jul 7 – Aug 12, 2024"; EXP-010 correctly renders
  "Dec 10, 2024 – Jan 24, 2025").
- allocationPct = Math.round(allocationFraction*100) (mart field; dim allocationPct unused).
- Control = dim variant label "Control"; control first (stable). Treatment rows: liftAbs/
  liftRel vs control rate; significant = twoProportionZ pValue < 0.05; confidence =
  round4(1-pValue). Control row: 0/0/false/0.
- bestVariant = variantId (not label) of max liftRel among significant treatments with
  liftRel > 0. summary: total 12, completed 11, running 1, winners 9, avgLift 0.3434.

### /api/brand (brandWhere — ONLY campaign filter applies)
- Waves carry decimals 0-1 directly (NO /100 conversion — differs from the old schema!).
  marketCode values are MKT-* market ids mapped through dim_market.marketDisplayName
  (fallback: raw code). campaignKey = resolvedCampaignKey ?? campaignRef (all 72 rows
  resolve in the seed).
- lift: campaigns with BOTH Pre-Wave and Post-Wave (averaging multiple rows per wave);
  channel from campaignChannelGroups() ?? "Brand"; relLift = lift/pre; markets = distinct
  marketCodes; sorted lift desc (11 of 11 campaigns qualify).
- byMarket: (campaign, market) pairs with both waves → market-level avg pre/post/lift
  (display names), lift desc. byMethod: waves = row count per collectionMethod; avgLift =
  mean of campaign lifts attributed to methods found among that campaign's POST waves
  (0 when a method has no lift campaigns); waves desc. timeline by monthKey(surveyDate)
  (18 months incl. 2023-12 pre-waves), asc.

### /api/ecom (ecomWhere — ONLY date filters apply)
- NET = orderStatus NOT IN (Cancelled, Returned, Refunded). kpis: orders (all),
  grossSales (all), netSales/aov over net rows (aov = netSales/net order count),
  returnRate = (Returned+Refunded orders)/orders, avgTax/avgShipping = sum/orders (all).
- monthly by orderMonth asc; statusMix orders desc (tax+shipping sums per status);
  catalog = dim_ecom_product unfiltered (margin = (list-cost)/list, listPrice desc);
  categoryPrices: products count desc, avgPrice round2, avgMargin round4 (mean of
  per-product margins).

### /api/governance (params intentionally ignored — verified identical payload with filters)
- crosswalk combines all 7 resolution-bearing dims (801 rows): resolved/pending/proposed
  by campaignResolutionStatus ("Unresolved" counted as pending). IMPORTANT SCHEMA DEVIATION:
  dim_paid_ad has NO mappingSourceSystem/campaignMatchToken columns (task brief said it
  did; prisma/schema.prisma is authoritative) — its `platform` is used as sourceSystem and
  `sourceCampaignId` as token, so bySource mixes display names ("Google Ads") with
  system codes ("google_ads_ads") and unresolved lists those ads under "dim_paid_ad".
- unresolved: rows with resolvedCampaignKey === null grouped by system+token (verified: no
  token group spans multiple dim tables), affectedRows = row count, modelTable = dim table
  name, affectedRows desc top 30.
- resolutionStatus from mart_campaign_attribution_coverage by campaignResolutionStatus
  (rows = sum sourceRowCount, spend desc-rounded). coverage by platform: months = distinct
  reportMonths, distinctCampaigns = SUM of distinctSourceCampaigns (per spec), sourceRows desc.
- acceptance: ref_source_acceptance_check (25 rows, checkId asc).
- useCaseMap / kpiDictionary / lineage: STATIC, exactly as specified in the task brief
  (UC01..UC10; 12 KPI entries; Bronze / Silver (DQX) / gold_business layers). Table kind:
  dim_→Dimension, mart_→Mart, ref_→Reference.
- fxRates: ref_fx_rate by rateDate asc (108 rows, 6 pairs, 2024-01..2025-06).

## Verification evidence (dev server on :3000)

| Endpoint | base | ?from=2024-07-01&to=2025-06-30 | Sensible values (base) |
| --- | --- | --- | --- |
| /api/finance | 200 | 200 | platformSpend 4,759,593 (≈$4.76M ✓), invoiced 4,774,576.72, glPosted 4,772,766.48, invoiceGlVariance 1,810.24, reconciliationRate 0.6394, openVarianceUsd 21,641.48, pendingLinks 161; 18 monthly rows / 12 filtered; 6 sourceTables |
| /api/targets | 200 | 200 | attainment 0.965 (≈0.95 ✓), targetFunded 7,744 / actualFunded 7,473, gap -271, monthsOnTrack 3/18, 40 overrides (date range ignored ✓), 2 plan versions |
| /api/experiments | 200 | 200 (identical payload — params ignored ✓) | 12 experiments ✓, completed 11, running 1, winners 9, avgLift 0.3434; EXP-001 window "Jul 7 – Aug 12, 2024" |
| /api/brand | 200 | 200 | 72 waves, 11 lift campaigns, 10 markets (display names), 3 methods, 18 timeline months; campaign filter verified (CMP-1001 → 7 waves) |
| /api/ecom | 200 | 200 | orders 5,678, grossSales 801,698.95, netSales 650,541.42, aov 139.72, returnRate 0.09; catalog 30 SKUs; 12 filtered months; catalog unfiltered by date |
| /api/governance | 200 | 200 (identical payload — params ignored ✓) | crosswalk total 801, resolved 698 / pending 97 / proposed 6; 18 bySource rows; 30 unresolved; 8 coverage platforms × 18 months; 25 acceptance checks; 10 use cases; 108 fx rates |

- DTO shape audit: every section of every response checked key-by-key against
  api-types.ts — exact match (incl. nested variants / bySource / use-case tables).
- Edge cases (200, clean JSON, no NaN/Infinity): out-of-range windows
  (2020 ranges), unknown campaign (CMP-9999), unknown product (PRD-XXX), from-only filter.
- `bunx tsc --noEmit`: ZERO errors in the 6 route files (remaining errors are pre-existing
  in src/components/tabs/*, prisma/seed-generate.ts, examples/, skills/ — see below).
- `bun run lint`: 0 errors / 1 pre-existing warning in prisma/seed.ts (unused eslint-disable
  directive) — none in my files.
- dev.log tail: clean — only `GET /api/<route> 200` lines for these endpoints.

### Discrepancies vs the task brief's expected magnitudes (seed data is authoritative)
- brand waves: 72 rows (brief said ~99); 11 campaigns all with pre+post.
- ecom orders: 5,678 summed (brief said ~2,900); 108 mart rows, 6 statuses.
- governance crosswalk total: 801 (brief said ≈950+); email 108 + paidAd 240 +
  paidSource 45 + programmatic 38 + social 320 + vendorCampaign 22 + webExperiment 28.
- mart_campaign_attribution_coverage: 181 rows / 8 platforms (brief said ~290 / 9 paid + 2).
- mart_sales_target_attainment_monthly: 984 rows (brief said 982).
- experiments mart/dim: 28 rows each (brief said 32 each).
All implementations follow the spec formulas; only the underlying row counts differ.

## Infra incident handled (important for other agents)
Mid-task the dev server (started 09:42) began returning 500 for EVERY /api route with
`TypeError: Cannot read properties of undefined (reading 'findMany')` on new-schema
delegates — the running process held a stale in-memory Prisma client generated before the
gold_business `prisma generate` (client on disk regenerated 10:01, schema finalized 09:52).
The server later died entirely (dev.log truncated to a partial boot). I restarted it with
the project convention (`bun run dev`, i.e. `next dev -p 3000 2>&1 | tee dev.log`, nohup)
at 10:31; it picked up the fresh client and every route went green. A transient
EADDRINUSE in the log came from a second instance racing mine; that one exited and exactly
one dev server is running now. LESSON: after any `prisma generate`/schema change, the dev
server must be restarted or all routes 500 with undefined delegates.

## Pre-existing issues noticed elsewhere (NOT mine, not touched)
- tsc errors (frontend tabs, will be fixed by frontend agents): governance-tab (15),
  omnichannel-tab (14), ecom-tab (13), paid-media-tab (10), finance-tab (10),
  digital-tab (10), customers-tab (1), contribution-tab (1) — mostly old response-shape
  usage (e.g. ecom-tab missing `tax`/`shipping`, finance-tab using removed
  `unmatchedValue`/`pendingInvoices`/`invoices`/`gl`/`accountMix` fields, governance-tab
  using removed `approved`/`dqTable`/`goldTables`/`sha` fields).
- prisma/seed.ts lint warning (unused eslint-disable directive).
- prisma/seed-generate.ts TS2322 (string vs number) line 615; examples/websocket and
  skills/image-edit tsc errors — out of project scope.
- As of the end of this task ALL 17 /api endpoints return 200 (sibling agents finished
  overview/campaigns/paid-media/funnel/digital/customers/contribution/omnichannel/schema/
  filters/export).

## Conventions for downstream agents
- Brand metrics are DECIMALS 0-1 in mart_brand_survey_wave (no /100 scaling anywhere).
- dim_paid_ad is the only resolution dim without mappingSourceSystem/campaignMatchToken/
  proposedCampaignKey — use platform + sourceCampaignId as system/token stand-ins.
- rel mart (mart_demo_relationship_value_monthly) contribution is heavily ramped across
  2024 (9k Jan → 300k Sep); don't "fix" the targets actualContribution curve.
- gap in targets = actual - target (negative = behind), per spec (old code used
  target - actual).
- bestVariant in experiments is the variantId (e.g. "EXP-001-V1"), not the variant label.
- experiments/brand(/campaign only)/ecom(date only)/governance intentionally ignore most
  query params; targets ignores the date range ONLY for the overrides queue.
- monthAxis fills the requested from/to window even when no data rows match (zero rows).
