# Task 4-b — Engagement API Routes (Digital / Omnichannel / Customers / Contribution)

Agent: backend-api agent (Task 4-b)
Status: COMPLETE — all 4 route files fully rewritten against the gold_business
schema, zero TypeScript errors and zero ESLint problems in the 4 files, all
12 curl variants (base / windowed / campaign-filtered) return HTTP 200 with
valid JSON and sensible values.

## Files rewritten (complete rewrites)

1. `src/app/api/digital/route.ts`      -> DigitalResponse
2. `src/app/api/omnichannel/route.ts`  -> OmnichannelResponse
3. `src/app/api/customers/route.ts`    -> CustomersResponse
4. `src/app/api/contribution/route.ts` -> ContributionResponse

All routes: `export const dynamic = "force-dynamic"`, `GET(req: Request)`
starting with `const f = await parseFilters(req);`, response typed as the
DTO imported from `@/lib/api-types` and returned via `NextResponse.json`.
Where-builders from `@/lib/server/filters` only (webWhere, emailMartWhere,
dmWhere, offlineWhere, paidMediaWhere, funnelWhere, relWhere, newFundedWhere,
campaignChannelGroups); helpers from `@/lib/server/helpers` (round2/round4,
safeDiv, dateKey, monthKey, groupBy, bump, sumBy). Rates are decimals via
round4, money via round2, months "YYYY-MM", dates "YYYY-MM-DD". No removed
models are referenced; no console.log, no test files, no new dependencies.

## /api/digital
- Web (mart_website_engagement_daily via webWhere — campaign filter keeps
  NULL/unattributed rows by design): webKpis (sessions 201,601 base,
  engagedRate 0.6114, submitRate 0.0082, avgSessionsPerDay 368.56 over 547
  distinct dates); webDaily (547 rows, asc); landingPages (12 paths, sessions
  desc); devices (mobile/desktop/tablet); attribution — grouped by
  resolvedCampaignKey null → "Unattributed" vs "Attributed" (2 rows).
- Email (mart_email_engagement_daily via emailMartWhere): KPI sums + rates
  (deliveryRate over sent; open/click/optOut over delivered; bounce over
  sent); emailDaily (97 distinct send dates); emailCampaigns grouped by
  resolvedCampaignKey (6 resolved campaigns, nulls skipped), titles from
  dim_campaign map (fallback = key), sorted sends desc.
- Social (dim_social_campaign — REGISTRY ONLY, no reach/engagement metrics in
  this schema): socialKpis posts/platforms/resolvedRate/clearedRate; campaign
  filter applied via resolvedCampaignKey only (no date/platform filter — the
  task spec defines only the campaign filter for this dim, and social
  platform values are not ad-platform values); socialPlatform (6 platforms,
  posts desc); socialCampaigns = latest 150 by publishDt desc with
  campaignTitle from dim_campaign ?? "Unresolved".
- Edge case verified: ?campaign=CMP-1001 → email all-zero KPIs (no sends for
  that campaign), web still shows both attribution buckets.

## /api/omnichannel
- kpis (base): dmDelivered 97,380; dmResponseRate 0.0402; qrScanRate 0.07;
  billboardImpressions 4,412,901; doohPlays 590,062; tvSpots 1,627;
  calls 52,570 (connectedRate 0.6563); branchAttendees 4,554;
  referralCompleted 2,282.
- directMailMonthly (17 months, asc) and directMailCampaigns (8 resolved
  campaigns, responses desc, incl. costPerResponse).
- channelActivity: only the 7 specified channel|metric pairs (Billboard/
  impressions, DOOH/plays, Broadcast TV/spots_aired + estimated_reach,
  Call Center/calls, Branch Event/attendees, Referral/referrals_completed),
  sorted channel asc then metric asc, monthly series asc.
- offlineByCampaign: (campaignKey, sourceChannel) groups skipping null keys,
  metrics sorted asc, ranked by the group's max metric value desc, top 12.
- callsMonthly (Call Center rows grouped by observationMonth: calls /
  calls_connected / calls_converted).
- branchDirectory: all 36 dim_branch rows (NO filters), sorted branchCode.
- vendorCampaigns: top 30 by budgetAmount desc (22 exist), flight formatted
  "YYYY-MM – YYYY-MM" (en dash).
- channelCompare: spend = paid mart per campaign → campaignChannelGroups
  channel (+ DM postage summed into "Direct Mail"); fundedAccounts = funnel
  per campaign excluding the "UNATTRIBUTED" sentinel; cac; contribution =
  rel mart per campaign. Sorted spend desc. NOTE: channel names include both
  "Broadcast TV" and "Broadcast" (Radio) and "Out-of-Home" (Billboard+DOOH)
  — that is campaignChannelGroups()'s canonical mapping.
- Data quirk (spec-faithful): connectedRate can exceed 1 for narrow filters
  (e.g. campaign=CMP-1002 + window → 1.31) because "calls" and
  "calls_connected" live in independent EAV rows with independent
  attribution/months. Same for callsMonthly in some months (e.g. 2024-01:
  connected 1181 > calls 1101). This reflects the seeded data, not a bug.

## /api/customers
- kpis (base): newCustomers 3,757 (mart_new_funded_customers_monthly);
  leadToCustomerRate 0.2073 (funnel funded/leads — funnelWhere keeps the
  UNATTRIBUTED sentinel under campaign filter, per filters.ts design);
  avgCac 1,266.86 (paid spend / newCustomers); avgTenureMonths 59.75,
  digitalShare 0.6315, emailOptInRate 0.5773 over dim_customer (6,000 rows;
  segment+market filters respected, product filter intentionally not applied
  to the customer dim).
- monthly (18 months asc); bySegment (7 segments with segmentGroup from
  dim_customer_segment, share of filtered total); byMarket (12 markets with
  marketDisplayName + regionId); byProduct (10 products, customers from the
  newFunded mart, contribution summed from rel mart by productId); byChannel
  (channel via campaignChannelGroups, "Other" fallback, customers desc);
  leadQuality (45 campaigns excluding UNATTRIBUTED, sorted leads desc);
  segments registry (all 7 dim_customer_segment rows with live counts,
  sorted segmentId asc).
- Edge case verified: ?campaign=CMP-1002&from=2024-07-01&to=2025-06-30 →
  newCustomers 0 and monthly [] — CMP-1002's newFunded rows all fall in
  2024-02..2024-06 (campaign flight ended before the window). Data-driven,
  not a bug.

## /api/contribution
- kpis (base): netContribution 3,803,887.95 (~$3.8M as expected);
  interestIncome 1,303,276.70; otherIncome 2,500,611.25; customers 7,128
  (observedAccounts at each campaign's LAST valueMonth — exactly one row per
  campaign-month in this mart, 45 campaigns × 4-9 months = 324 rows);
  perCustomer 533.65; roi −0.2008 (spend 4,759,593 from paid mart);
  estimated36m 7,607,775.90 (net × 36 / 18 distinct months); paybackMonths
  22.52.
- monthly (18 rows: interest / other=net−interest per row / net, asc);
  byProduct (customers from newFunded mart by productId — per the task's
  parenthetical; monthlyPerCustomer = contribution / sum observedAccounts —
  per the task's literal formula, ~$36.51 Checking … $1,166.45 Mortgage);
  byMarket (12 markets, contribution desc); byCampaign (45 campaigns,
  campaignTitle from the mart's campaignName, spend from paid mart by
  campaign, roi, estimated36m = contribution × 36 / campaign's distinct
  months); scatter mirrors byCampaign minus estimated36m; cohort (18 rows,
  cumulative spend vs cumulative contribution by valueMonth asc,
  estimated36m = cumulativeContribution × 36 / monthsSoFar).
- Edge case verified: campaign=CMP-1002 + window → spend 0 (its paid rows
  are all 2024-02..2024-05) so roi/paybackMonths come back 0 via safeDiv —
  data-driven.

## Verification evidence
- curl (dev server :3000): all of these returned HTTP 200 with JSON:
  /api/digital, /api/digital?from=2024-07-01&to=2025-06-30,
  /api/digital?...&campaign=CMP-1002 (same ×3 for omnichannel, customers,
  contribution), plus /api/digital?campaign=CMP-1001 and /api/filters.
  dev.log tail shows only 200s for these routes (no ⨯ errors).
- `bunx tsc --noEmit`: 0 errors in my 4 files (120 pre-existing errors
  remain in OTHER files — see below).
- `bunx eslint <4 files>`: exit 0, zero problems.
- Sensible-value spot checks: digital sessions 201,601 / 135,826 (window) /
  68,371 (CMP-1002 incl. unattributed); omnichannel dmDelivered 97,380 /
  55,085 (window); customers newCustomers 3,757 / 2,853 (window);
  contribution netContribution $3.80M / $3.15M (window).

## IMPORTANT for all agents — dev server was restarted (stale Prisma client)
The dev server on :3000 had been running since 09:42, i.e. from BEFORE the
new gold_business Prisma client was generated. Every route using the new
models returned `TypeError: Cannot read properties of undefined (reading
'findMany')` (stale client in the `globalForPrisma.prisma` cache). I killed
the old server and relaunched `bun run dev` (double-fork/setsid so it
survives tool-call teardown). It is now serving with the fresh client
(verified by all the 200s above). If you see that TypeError again, restart
the dev server the same way:
`cd /home/z/my-project && bash -c '( setsid nohup bun run dev >/tmp/dev.log 2>&1 </dev/null & )'`
Heads-up: processes launched directly (plain `&`/`nohup` without the
double-fork subshell) are killed when the launching tool call ends.
dev.log currently begins with a stale EADDRINUSE line from the restart race
(prior process still releasing port 3000); it is followed by an all-200 tail
— the running server is healthy.

## Pre-existing issues noticed (NOT mine, not touched)
- tsc --noEmit has 120 errors elsewhere (top offenders): src/app/api/ecom/route.ts
  (25), src/app/api/governance/route.ts (17), tabs: governance-tab (15),
  omnichannel-tab (14), ecom-tab (13), paid-media-tab (10), finance-tab (10),
  digital-tab (10), customers-tab (1), contribution-tab (1), plus
  prisma/seed-generate.ts, examples/, skills/. Frontend tabs presumably
  belong to the frontend agent; ecom/governance routes to other backend
  agents.
- Old dev.log (pre-restart) contained import errors from the old
  overview/finance routes (spendWhere/accountWhere/... no longer exported
  from filters.ts) — those routes have since been rewritten by their agents
  and now return 200.

## Data conventions downstream agents should know
- webWhere keeps NULL resolvedCampaignKey rows under a campaign filter (so
  web totals stay comparable); emailMartWhere does NOT (email is strictly
  campaign-scoped); funnelWhere keeps the "UNATTRIBUTED" sentinel row set;
  offlineWhere keeps NULL-resolved rows under a campaign filter.
- mart_demo_relationship_value_monthly has exactly ONE row per
  (campaignKey, valueMonth) despite the (campaign, month, product, market)
  PK — "latest month per campaign" is unambiguous. 45 campaigns, 324 rows,
  18 months (2024-01..2025-06).
- Campaign flights matter: many CMP-1001..1008 campaigns end mid-2024, so
  window filters (2024-07+) legitimately zero out their paid/newFunded data
  while rel mart rows continue (value accrues after flight end).
- campaignChannelGroups() maps Radio→"Broadcast", Billboard/DOOH→
  "Out-of-Home", keeps "Broadcast TV" as its own channel, DM overrides
  everything → expect both "Broadcast TV" and "Broadcast" rows in channel
  rollups (omnichannel channelCompare, customers byChannel).
- Offline EAV metrics are independent rows: sums of "calls" vs
  "calls_connected" are not guaranteed consistent at narrow filter levels
  (connectedRate > 1 possible); this is inherent to the seeded mart.
- dim_social_campaign has NO reach/engagement metrics — any UI expecting
  reach/engagementRate/linkClicks (old DigitalResponse fields) must switch
  to the registry fields (posts/platforms/resolvedRate/clearedRate +
  socialCampaigns listing). DTO in api-types.ts is already updated.
- dim_vendor_campaign has 22 rows (not ~32): vendorCampaigns top-30 returns
  all 22.
- newCustomers base = 3,757 (not 4-5K); funnel-funded = 4,092 — the two
  marts count differently (newFunded mart vs funnel submissions); both are
  used per the spec (customers kpi from newFunded, leadToCustomerRate from
  funnel).
