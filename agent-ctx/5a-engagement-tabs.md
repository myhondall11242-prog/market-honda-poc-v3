# Task 5-a — Engagement Frontend Tabs Rework (Completion Report)

**Agent:** frontend (Task 5-a) · **Date:** 2025-XX-XX · **Status:** ✅ Complete

Reworked the 4 engagement React tabs to the new `gold_business` DTOs in
`src/lib/api-types.ts`. All 4 files typecheck clean, lint clean, and render
error-free in the live app (browser smoke-tested on :3000).

## Files changed

### 1. `src/components/tabs/digital-tab.tsx` (major rework)
- **`channels` → `attribution`**: replaced the old "Sessions by channel"
  ComposedChart with a **"Session attribution"** card in the same grid position
  (3rd card in the website grid). Compact 2-row comparison (Attributed vs
  Unattributed): status label, sessions count + %-of-total pill, proportional
  share bar (teal gradient for Attributed, slate for Unattributed — funnel-tab
  visual language), plus engaged-rate / submit-rate stats per row.
- **Shared top KPI row**: 6th card changed "Social Reach" → **"Social Posts"**
  (`sk.posts`, desc shows `platforms` active).
- **Social KPI row** (5 cards → 4): Social Posts (`posts`, MessagesSquare),
  Platforms Active (`platforms`, Share2), Resolved to Campaign (`resolvedRate`,
  pct, Link2), Legal Cleared (`clearedRate`, pct, ShieldCheck). Grid
  `grid-cols-2 md:grid-cols-4`.
- **`socialPlatform`**: chart is now a donut of **posts** by platform
  (`dataKey="posts"`, CHART_COLORS cells) + "Platform scorecard" DataTable
  (Platform / Posts / Share-of-posts).
- **NEW `socialCampaigns` registry** (150 rows): full-width DataTable
  (max-h-80, dense, initialSort publishDate desc) — Post (postRef + theme
  subtext), Platform, Type, Published (fmtDate), Goal, Campaign, Legal badge
  (Cleared=emerald / Review Required=amber), Resolution badge
  (Resolved=emerald / Pending=amber). Badges via a local `toneBadge` helper
  (shadcn `Badge variant="outline"` + tailwind tint classes).
- Website / Email sections untouched (webKpis, webDaily, landingPages,
  devices, emailKpis, emailDaily, emailCampaigns all kept verbatim).
- Imports cleaned: dropped Users/Heart/Zap; added Link2, ShieldCheck, Badge.

### 2. `src/components/tabs/omnichannel-tab.tsx` (biggest rework — flattened structure)
Old 5-way sub-tabs removed (billboards/dooh/broadcast/callDispositions/
branchEvents/referrals data no longer exists). New layout:
1. **KPI row** — 8 KpiCards (`grid-cols-2 md:grid-cols-4`): DM Delivered
   (Mail), DM Response Rate (MailCheck, qrScanRate folded into desc),
   Billboard Impressions (Signpost, compact), DOOH Plays (MonitorPlay,
   compact), TV Spots Aired (Tv, compact — replaces removed tvReach), Call
   Center Calls (PhoneCall, desc = connectedRate — `calls` is new), Branch
   Attendees (Users, compact), Referrals Completed (Handshake, compact).
2. **Channel economics** — channelCompare ComposedChart kept verbatim.
3. **Direct Mail** — directMailMonthly ComposedChart + directMailCampaigns
   DataTable kept verbatim (incl. cost-per-response median coloring).
4. **NEW "Offline channel activity"** — ChartCard with internal shadcn Tabs,
   one trigger per channel (Billboard / DOOH / Broadcast TV / Call Center /
   Branch Event / Referral, icon per channel, `grid h-auto grid-cols-3
   sm:inline-flex sm:flex-wrap` list). Each tab renders that channel's
   metrics as compact AreaChart tiles (`grid md:grid-cols-2`, single-metric
   channels span full width). x = month (fmtMonth), y = value (fmtNumber,
   compact for impressions/reach), "latest" value in the tile header.
   Grouping + channel ordering done client-side from flat `channelActivity`.
5. **NEW "Offline activity by campaign"** — DataTable with dynamic columns:
   Campaign (title + channel badge) + one right-aligned column per metric in
   `metrics[]` (delivery order preserved, no initialSort). Humanized metric
   headers (`estimated_reach` → "Estimated reach").
6. **Call Center** — callsMonthly ComposedChart (calls bars + connected /
   converted lines) promoted to its own full-width section.
7. **NEW "Branch directory"** — DataTable (max-h-80): Code (mono), Branch,
   Market, Type, Status badge (Open=emerald, Closed=rose).
8. **NEW "Vendor campaigns"** — DataTable (max-h-80): Campaign, Platform,
   Vendor System (mono), Status badge (Active=emerald, Paused=amber,
   Completed=slate), Budget (fmtCurrency compact), Flight (mono).
- Skeleton loading + EmptyState preserved everywhere (DataTable/KpiCard/
  ChartCard handle internally).

### 3. `src/components/tabs/customers-tab.tsx` (single fix)
- Segment profile footer no longer reads `segStats.contribution` (removed
  from `bySegment`). Now shows share ("X% of funded base") + customer count
  (both fields still exist). Segment-mix donut untouched (never used
  contribution). This was the only TS error in the file.

### 4. `src/components/tabs/contribution-tab.tsx` (single rename)
- KPI `feeIncome` → `otherIncome`: label **"Non-Interest Income"** (Receipt
  icon kept), desc "fees and other income, accrued". Net Contribution desc
  updated to "interest + non-interest, net".
- Monthly contribution chart: bar `dataKey "fees"` → `"other"` (series would
  have silently rendered empty otherwise), legend name "Non-interest income",
  subtitle updated.

## Conventions preserved
- `useAnalyticsQuery<XResponse>(...)` from `@/lib/api`; same named exports
  (DigitalTab / OmnichannelTab / CustomersTab / ContributionTab); "use client".
- Only existing building blocks: KpiCard, ChartCard, EmptyState, DataTable
  (Column<T>), ChartTooltip, shadcn tabs/card/badge, recharts, lucide-react,
  fmt* helpers, CHART_COLORS/AXIS/GRID_STROKE. **No new dependencies.**
- All ChartTooltip labelFormatters use the type-safe wrapper pattern
  `labelFormatter={(l) => fmtMonth(String(l))}`.
- Teal-first palette (CHART_COLORS), no blue/indigo. Mobile-first grids that
  collapse (grid-cols-2 → md:grid-cols-4 etc.). No console.log, no tests.

## Verification evidence

- **TypeScript:** `bunx tsc --noEmit 2>&1 | grep -E "digital-tab|omnichannel-tab|customers-tab|contribution-tab"`
  → **empty** (0 errors in all 4 files). Remaining project errors are
  pre-existing in unrelated files (examples/, prisma/seed-generate.ts,
  skills/) — none in src/.
- **Lint:** `bun run lint` → **0 errors, 1 pre-existing warning**
  (prisma/seed.ts unused eslint-disable — not ours).
- **Live APIs curl-verified** (field names confirmed against payloads):
  `/api/digital` (attribution 2 rows, socialKpis posts/platforms/resolvedRate/
  clearedRate, socialPlatform posts, 150 socialCampaigns),
  `/api/omnichannel` (10 kpis incl. calls+connectedRate, no tvReach;
  channelActivity 7 series across 6 channels; offlineByCampaign 12 rows;
  callsMonthly 17 mo; branchDirectory 36 rows Open/Closed; vendorCampaigns 22
  rows Active/Paused/Completed; channelCompare 10 channels),
  `/api/customers` (bySegment has share, no contribution),
  `/api/contribution` (kpis.otherIncome, monthly.interest/other/net).
- **dev.log:** `○ Compiling / ... GET / 200` after edits — no compile errors.
- **Browser smoke test (agent-browser, headless):**
  - Digital Engagement → Social sub-tab: registry table, posts donut,
    scorecard, SOC- post refs all present; 0 page errors, 0 console errors.
  - Omnichannel: all 8 KPIs + all 8 sections present; channel tabs render
    (Broadcast TV tab shows "Estimated reach" + "Spots aired" tiles).
  - Customers: all 6 KPIs + all sections; share footer present.
  - Contribution: "Non-Interest Income" KPI + "Non-interest income" legend +
    all sections render.
  - Screenshots: `agent-ctx/omnichannel-check.png`,
    `agent-ctx/contribution-check.png`.

## Notes / decisions
- Omnichannel page is intentionally flat (no top-level sub-tabs) per spec;
  the old Direct Mail sub-tab content is preserved as stacked sections and
  the other channels live under the "Offline channel activity" card's
  internal tabs.
- `offlineByCampaign` metric columns are built from the payload (union of
  metric names in delivery order), so the table auto-adapts if the API adds
  metrics later.
- Segment footer in customers-tab now shows customer count instead of the
  removed contribution figure (keeps the two-sided footer layout).
- The agent-browser CLI intermittently spawns a fresh browser session (state
  resets between commands); verification was done with single-shot evals /
  fresh-ref clicks to avoid the flakiness — app behavior itself was stable.
