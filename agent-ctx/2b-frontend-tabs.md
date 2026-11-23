# Task 2-b — Frontend Tab Components (Omnichannel / Customers / Contribution)

Agent: frontend-tabs agent (Task 2-b)
Status: COMPLETE — all 3 files written, tsc clean, eslint clean, dev server compiles, all 3 API endpoints live and validated against real responses.

## Files created (only these 3, no other file touched)

1. `src/components/tabs/omnichannel-tab.tsx` — `export function OmnichannelTab()`
2. `src/components/tabs/customers-tab.tsx` — `export function CustomersTab()`
3. `src/components/tabs/contribution-tab.tsx` — `export function ContributionTab()`

All fetch via `useAnalyticsQuery<XResponse>("omnichannel" | "customers" | "contribution")` from `@/lib/api`.
Only existing shared building blocks used: KpiCard, ChartCard, EmptyState, DataTable, ChartTooltip,
shadcn ui (tabs, card, badge, separator, skeleton), recharts, lucide-react, fmt* helpers, chart-theme.
No new dependencies. No blue/indigo; teal-first CHART_COLORS.

## OmnichannelTab structure
- Top KPI row (6): DM Delivered (Mail), DM Response Rate (MailCheck), Billboard Impressions compact
  (Signpost), DOOH Plays compact (MonitorPlay), TV Reach compact (Tv, desc shows spots aired),
  Call Connected Rate (PhoneCall, desc shows calls handled). qrScanRate folded into DM Delivered description.
- "Channel economics" ChartCard before sub-tabs: ComposedChart, spend bars (left $ axis),
  fundedAccounts bars + CAC line (right count axis; magnitudes overlap so one right axis works),
  angled category ticks, CAC shown in tooltip.
- Internal sub-tabs (shadcn Tabs, defaultValue="direct-mail", 5 triggers with icons, grid-cols-3 on mobile):
  - Direct Mail: directMailMonthly ComposedChart (delivered bars left, responses line right)
    + directMailCampaigns DataTable (8 cols; Cost/Response colored emerald/amber/rose vs row-set median).
  - Outdoor: billboards DataTable then dooh DataTable, stacked vertically.
  - TV & Broadcast: broadcast DataTable; Aired cell colored by aired/spots fill (>=0.95 / >=0.8).
  - Call Center: callsMonthly ComposedChart (calls slate bars, connected teal + converted amber lines right)
    + callDispositions donut PieChart side by side (lg:grid-cols-2).
  - Branch & Referral: mini KPI row folding branchAttendees (Users) + referralCompleted (Handshake),
    referrals stacked BarChart (completed teal / pending amber / expired violet / rejected rose),
    branchEvents DataTable (title+eventCode subtext, fmtDate).

## CustomersTab structure
- KPI row (6): New Funded Customers (UserPlus), Lead to Customer Rate (UserCheck), Avg CAC (Target),
  Avg Tenure "17.8 mo" (Clock), Digital Banking Share (Smartphone), Email Opt-in (Mail).
- New customers by month (2/3): AreaChart teal with linearGradient fill, fmtMonth axis.
- Segment mix (1/3): donut bySegment, nameKey enriched to "Segment · 23%" so legend/tooltip carry share.
- Acquisition by product / by market DataTables side by side (lg:grid-cols-2), title+key subtext cells.
- Segment profiles: md:2 / xl:3 card grid — segment name + segmentGroup outline Badge, description,
  italic theme, prominent customer count, footer share + contribution looked up from bySegment by segmentId;
  skeleton cards while loading.
- Lead quality by campaign DataTable: conversion rate colored emerald/rose vs overall leadToCustomerRate,
  sorted leads desc.

## ContributionTab structure
- KPI row (6): Net Contribution (DollarSign), Per Customer (User), Interest Income (Percent),
  Fee Income (Receipt), Blended ROI — custom KpiCard-clone Card so the fmtX value itself is colored
  emerald/rose by ROI sign with "above/below break-even" caption (KpiCard has no value-color prop),
  Est. 36-Mo Value (CalendarClock).
- Monthly contribution (2/3): ComposedChart — interest bars [0], fees bars [1] grouped, net Line [3], $ axis.
- Payback card (1/3): Card with big "50.8 mo" paybackMonths, "months to recover spend" caption, Hourglass
  icon, Separator, then est. 36-mo value / net contribution / per customer stat rows.
- Contribution vs spend ScatterChart: two Scatter series colored GOOD/BAD by ROI sign, dashed NEUTRAL
  ReferenceLine segment (0,0)->(max,max) labeled "break-even", ZAxis uniform dot size.
- Cohort payback: ComposedChart — cumulativeSpend slate line, cumulativeContribution teal line,
  estimated36m amber dashed line, fmtMonth axis.
- Campaign contribution detail DataTable: ROI colored (>=1 emerald / >=0 amber / <0 rose), sorted contribution desc.
- By product DataTable + By market vertical BarChart with LabelList (lg:grid-cols-2).

## Data-semantics note for other agents
Verified against live API responses: `roi` = contribution/spend - 1, so **roi 0 = break-even**.
Break-even coloring throughout the contribution tab keys off 0 (scatter split, KPI card), table uses
>=1 / >=0 / <0 tiers. `paybackMonths` and `estimated36m` are plain numbers; all money plain USD numbers.

## Pre-existing issues NOT touched (owned by other agents)
- `ecom-tab.tsx` uses `<BarChart>` without importing it (4 jsx-no-undef lint errors + TS2304) — needs
  `BarChart` added to its recharts import.
- Project-wide TS2322: `labelFormatter={fmtMonth}` passed directly to ChartTooltip (prop expects
  `(label: string | number) => string`). Present in ecom/digital/overview/finance/targets/brand tabs.
  My 3 files use the type-safe wrapper `labelFormatter={(l) => fmtMonth(String(l))}`.
- `src/lib/server/filters.ts` Prisma DateTimeNullableFilter TS2694 errors; api/filters + api/overview
  route property errors — backend agents' scope.

## Verification
- `bunx tsc --noEmit`: zero errors in the 3 new files.
- `bun run lint`: zero errors/warnings in the 3 new files (remaining lint failures are ecom-tab's
  missing BarChart import, pre-existing).
- dev.log: `GET / 200` after edits; `/api/omnichannel`, `/api/customers`, `/api/contribution` all 200
  with contract-shaped payloads (11 kpis, 15 DM months, 29 billboards, 44 branch events, 40 scatter
  points, 20 cohorts, 7 segments, etc.).
