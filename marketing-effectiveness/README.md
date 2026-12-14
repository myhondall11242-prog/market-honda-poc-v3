# Marketing Effectiveness — Midwest Regional Bank (demo)

A standalone Databricks App implementing the marketing-intelligence dashboard layout:
Executive overview, Channel performance, Experiment lab, Business outcomes, and
Governance & quality. It reads live from the `media-poc.gold_business` marts via a
Databricks SQL warehouse using the app service principal.

This app lives in its own subdirectory (`marketing-effectiveness/`) of the
`market-honda-poc-v3` repository so it can be deployed as a separate Databricks App
without touching the existing `marketing-poc-v2` deployment.

## Measurement principles

- Platform-attributed conversions, verified banking outcomes, and randomized
  experiment lift are shown as distinct evidence — never blended.
- Spend is USD rows only; non-convertible currencies are excluded, not estimated.
- Observed relationship contribution is not incremental lift or causal ROI.
- Experiment lift is descriptive; no p-values are computed.
- Review-required / unmatched records stay visible; they are not silently
  assigned to canonical campaigns.

All data is synthetic. Midwest Regional Bank is fictional.

## Structure

- `app.yaml` — app manifest (npm start, `sql-warehouse` resource id
  `21a9cc448e906c26`, catalog/schema env vars).
- `src/lib/databricks.ts` — DBSQL client with session reuse and retry.
- `src/lib/queries.ts` — one query set per dashboard section against
  `\`media-poc\`.\`gold_business\`` (backtick-quoted; the catalog name contains a hyphen).
- `src/app/api/*` — thin JSON routes: `/api` (health), `/api/overview`,
  `/api/channels`, `/api/experiments`, `/api/outcomes`, `/api/governance`.
- `src/components/tabs/*` — the five tab views; `src/components/ui.tsx` — shared
  presentational components; charts via `recharts`.
- Server-side responses are cached (`CACHE_TTL_SECONDS`, default 300).

## Local development

```bash
cp .env.example .env   # set DATABRICKS_HOST + a PAT (or OAuth M2M creds)
npm install
npm run dev            # http://localhost:3000
```

## Building

```bash
npm install
npm run build          # next build --webpack
```

## Deploying as a Databricks App (after review)

1. In the Databricks Apps UI, create an app named `marketing-effectiveness` from
   this Git repository (`myhondall11242-prog/market-honda-poc-v3`), branch
   `feature/marketing-effectiveness-app`, root path `marketing-effectiveness`.
2. Confirm the `sql-warehouse` resource from `app.yaml` is attached (warehouse id
   `21a9cc448e906c26`).
3. Grant the app's service principal access (replace `<app-sp>`):

```sql
GRANT USE CATALOG ON CATALOG `media-poc` TO `<app-sp>`;
GRANT USE SCHEMA ON SCHEMA `media-poc`.`gold_business` TO `<app-sp>`;
GRANT SELECT ON SCHEMA `media-poc`.`gold_business` TO `<app-sp>`;
```

4. Deploy and open the app URL. The sidebar foot shows
   `Live · media-poc.gold_business` when the connection is healthy.

## Tables used

`mart_demo_submission_funnel`, `mart_demo_paid_media_daily`,
`mart_vendor_media_daily`, `mart_email_engagement_daily`,
`mart_offline_activity_monthly`, `mart_direct_mail_performance_monthly`,
`dim_social_campaign`, `mart_demo_experiment_variant`,
`dim_web_experiment_variant`, `mart_banking_funded_accounts_monthly`,
`mart_new_funded_customers_monthly`, `mart_demo_relationship_value_monthly`,
`mart_campaign_attribution_coverage`, `mart_demo_finance_reconciliation_monthly`.
