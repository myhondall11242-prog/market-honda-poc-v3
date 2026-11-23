# myhonda Gold Layer — Sample Data Package

Sample row-level data for every **materialized gold table** powering the
**myhonda Marketing IQ** analytics app (Gold Layer Analytics explorer).

- **Source of truth for structure**: `schema/gold-schema.csv` — the exact gold schema file
  you supplied (99 tables / 1,403 columns, `schema_name,table_name,column_name,data_type`).
- **Data**: generated sample rows that conform 1:1 to that schema (correct column names,
  types, grains and referential integrity) so every tab, visual, report and filter in the
  app is fully populated. Replace these files with your real gold extracts and the app
  works unchanged — it reads the same columns.
- **Scale**: 60 materialized tables · 151,750 sample rows · 17 MB uncompressed.

## Contents

```
myhonda-gold-sample-data/
├── README.md                  <- this file
├── manifest.json              <- machine-readable inventory (tables, rows, columns, files)
├── schema/
│   ├── gold-schema.csv        <- YOUR original gold schema (source of truth)
│   └── gold-schema-clean.csv  <- whitespace-normalized copy used by the app
└── data/                      <- one CSV per gold table (column order = schema order)
    ├── dim_*.csv                conformed dimensions
    ├── fact_*.csv               transactional / daily-grain facts
    ├── mart_*.csv               consumption marts (pre-aggregated for the use cases)
    ├── gold_*.csv               platform metadata catalogs
    ├── audit_*.csv / bridge_*.csv  campaign identity resolution
    ├── ref_*.csv                reference data
    └── schema_column.csv        the imported schema itself (1403 rows)
```

## Table inventory (row counts = sample rows in this package)

### Conformed dimensions
| Table | Rows | Grain |
|---|---:|---|
| dim_campaign | 45 | campaign_key |
| dim_customer | 6,336 | customer_id |
| dim_customer_segment | 7 | segment_id |
| dim_product | 10 | product_id |
| dim_market | 12 | market_id |
| dim_region | 5 | region_id |
| dim_branch | 36 | branch_code |
| dim_date | 547 | calendar_date |
| dim_ecom_product | 30 | sku |

### Facts — paid & digital
| Table | Rows | Grain |
|---|---:|---|
| fact_campaign_spend_monthly | 284 | campaign_key, spend_month |
| fact_paid_ad_delivery_daily | 11,076 | ad_id, report_date |
| fact_paid_submission | 16,517 | submission_id |
| fact_web_session | 11,619 | ga_session_id |
| fact_email_daily | 142 | cmpgn_id, send_dt |
| fact_social_post_snapshot | 320 | post_key |

### Facts — customers & banking
| Table | Rows | Grain |
|---|---:|---|
| fact_crm_lead | 18,555 | lead_number |
| fact_banking_application | 7,253 | application_ref |
| fact_banking_account | 5,118 | relationship_account_ref |
| fact_banking_relationship_monthly | 31,815 | relationship_account_ref, value_snapshot_month |

### Facts — omnichannel & offline
| Table | Rows | Grain |
|---|---:|---|
| fact_direct_mail_order | 19 | order_no |
| fact_direct_mail_fulfillment | 14,122 | recipient_job_id |
| fact_direct_mail_response | 729 | response_key |
| fact_billboard_booking | 29 | booking_ref |
| fact_billboard_delivery | 316 | vendor_report_id |
| fact_dooh_order | 7 | order_id |
| fact_dooh_play | 85 | play_log_key |
| fact_broadcast_plan_line | 32 | media_plan_line |
| fact_broadcast_as_run | 1,321 | as_run_id |
| fact_call | 2,361 | call_id |
| fact_branch_event | 44 | event_code |
| fact_branch_registration | 1,770 | registration_id |
| fact_referral | 800 | referral_event_id |

### Facts — finance, planning, brand, e-commerce, experiments
| Table | Rows | Grain |
|---|---:|---|
| fact_vendor_delivery | 768 | source_table, report_date, breakdown_key |
| fact_vendor_invoice_line | 546 | invoice_line_id |
| fact_marketing_gl_posting | 445 | gl_batch_id, post_date, account_code |
| fact_demo_finance_reconciliation | 271 | finance_link_id |
| fact_sales_target_monthly | 1,111 | target_month, product_id, market_id, plan_version |
| fact_brand_lift_survey | 99 | survey_wave_id |
| fact_ecom_order | 3,000 | order_id |
| fact_ecom_order_item | 4,815 | order_item_id |
| dim_demo_experiment_variant | 25 | experiment_id, variant_id |

### Consumption marts
| Table | Rows | Grain |
|---|---:|---|
| mart_demo_submission_funnel | 96 | campaign_key, submission_month |
| mart_new_funded_customers_monthly | 2,151 | acquisition_month, product_id, market_id, segment_id |
| mart_demo_relationship_value_monthly | 3,578 | campaign_key, value_month, product_id, market_id |
| mart_sales_target_attainment_monthly | 1,111 | target_month, product_id, market_id |
| mart_direct_mail_performance_monthly | 97 | mail_month, campaign, addr_market |
| mart_offline_activity_monthly | 127 | observation_month, source_channel, campaign, metric |
| mart_campaign_attribution_coverage | 217 | report_month, platform, resolution_status |

### Governance, metadata & reference
| Table | Rows | Grain |
|---|---:|---|
| gold_entity_catalog | 100 | table_name |
| gold_mart_catalog | 17 | mart_table |
| gold_use_case_tables | 58 | use_case, table_name |
| gold_source_coverage | 34 | source_system, gold_table |
| audit_campaign_crosswalk | 44 | source_system, source_campaign_id |
| audit_unresolved_campaign_ids | 20 | mapping_source_system, campaign_match_token |
| bridge_campaign_approved | 33 | source_system, source_campaign_id |
| bridge_campaign_source | 44 | mapping_source_system, campaign_match_token |
| ref_source_acceptance_check | 26 | source_system, check_name |
| ref_fx_rate | 108 | currency, rate_month |
| ref_sales_target_override_candidate | 44 | candidate_id |
| schema_column | 1,403 | table_name, column_name |

## How this data maps to the app (use cases → tables)

| App tab | Use case | Primary gold tables |
|---|---|---|
| Control Tower | Executive overview | fact_campaign_spend_monthly, mart_demo_submission_funnel, mart_new_funded_customers_monthly |
| Campaign Performance | UC01 | dim_campaign, fact_campaign_spend_monthly, mart_demo_submission_funnel |
| Paid Media | UC02 | fact_paid_ad_delivery_daily, fact_paid_submission, dim_campaign |
| Acquisition Funnel | UC01 | mart_demo_submission_funnel, fact_crm_lead, fact_banking_application, fact_banking_account |
| Digital Engagement | UC03 | fact_web_session, fact_email_daily, fact_social_post_snapshot |
| Experiments | UC04 | dim_demo_experiment_variant |
| Omnichannel & Offline | UC05 | fact_direct_mail_*, fact_billboard_*, fact_dooh_*, fact_broadcast_*, fact_call, fact_branch_*, fact_referral |
| Customer Acquisition | UC06 | mart_new_funded_customers_monthly, dim_customer, dim_customer_segment, fact_crm_lead |
| Revenue & Contribution | UC07 | mart_demo_relationship_value_monthly, fact_banking_relationship_monthly, fact_campaign_spend_monthly |
| Finance Reconciliation | UC08 | fact_vendor_delivery, fact_vendor_invoice_line, fact_marketing_gl_posting, fact_demo_finance_reconciliation |
| Targets & Attainment | UC09 | fact_sales_target_monthly, mart_sales_target_attainment_monthly, ref_sales_target_override_candidate |
| Brand Lift | UC10 | fact_brand_lift_survey |
| E-Commerce | Supplemental | fact_ecom_order, fact_ecom_order_item, dim_ecom_product |
| Schema Explorer | Platform | schema_column, gold_entity_catalog, gold_mart_catalog |
| Governance & Quality | Platform | audit_*, bridge_*, gold_source_coverage, ref_source_acceptance_check, gold_use_case_tables |

## Conventions

- **Dates**: `YYYY-MM-DD`; **timestamps**: full ISO-8601 UTC (`2024-01-01T15:22:00.000Z`).
- **Booleans**: `true` / `false`. **Nulls**: empty field.
- **ARRAY columns** (e.g. `bridge_campaign_source.source_statuses`): pipe-joined string (`Active|Paused`).
- **Money**: USD decimals. **Rates**: decimals (0.0594 = 5.94%).
- Campaign attribution uses `campaign_key` (NULL = unattributed volume, kept intentionally
  per the gold convention so coverage can be measured — see the Governance tab).
- `dataMode = SYNTHETIC` and `packVersion` fields are carried through from the gold schema.

## Replacing with production gold data

1. Export each real gold table to CSV with **exactly these column names** (any order).
2. Drop the files into `data/` (same file names) and re-run the app's seed/import step, or
   point the app's Prisma models at your warehouse.
3. No app code changes are required — all 16 API routes and 15 tabs read only these columns.
