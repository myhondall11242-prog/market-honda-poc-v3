// ============================================================
// Server-side SQL data layer for the marketing effectiveness
// dashboard. Every query targets `media-poc`.`gold_business`
// (the catalog name contains a hyphen, so all identifiers are
// backtick-quoted via qualifyTable()).
//
// Measurement principles enforced here (mirrored in the UI):
// - Spend is summed from USD rows only; currencies that cannot
//   be safely converted are excluded from spend, not guessed.
// - Platform-reported, bank-verified and experiment-lift
//   evidence are kept as separate result sets, never blended.
// - Experiment lift is descriptive only; no p-values.
// - Observed relationship contribution is not causal ROI.
// ============================================================
import { executeSql, qualifyTable } from "./databricks";
import { cached } from "./server/cache";
import { groupBy, monthLabel, round2, round4, safeDiv, sumBy, windowLabel } from "./server/helpers";
import type {
  AcceptanceCheckRow,
  CampaignPortfolioRow,
  ChannelsResponse,
  ExperimentsResponse,
  ExperimentReadout,
  ExperimentVariantRow,
  FinanceReconRow,
  FunnelQualityMonthRow,
  GovernanceResponse,
  OverviewResponse,
  OutcomesResponse,
  ProductMarketRow,
  ResolutionSummaryRow,
} from "./types";

/** Coerce a possibly-string/BigInt SQL value to a finite number. */
const num = (v: unknown): number => {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "bigint" ? Number(v) : Number(v);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string => (v === null || v === undefined ? "" : String(v));

const T = {
  paidMedia: qualifyTable("mart_demo_paid_media_daily"),
  funnel: qualifyTable("mart_demo_submission_funnel"),
  vendor: qualifyTable("mart_vendor_media_daily"),
  email: qualifyTable("mart_email_engagement_daily"),
  offline: qualifyTable("mart_offline_activity_monthly"),
  directMail: qualifyTable("mart_direct_mail_performance_monthly"),
  social: qualifyTable("dim_social_campaign"),
  experimentMart: qualifyTable("mart_demo_experiment_variant"),
  experimentDim: qualifyTable("dim_web_experiment_variant"),
  banking: qualifyTable("mart_banking_funded_accounts_monthly"),
  newFunded: qualifyTable("mart_new_funded_customers_monthly"),
  contribution: qualifyTable("mart_demo_relationship_value_monthly"),
  coverage: qualifyTable("mart_campaign_attribution_coverage"),
  finance: qualifyTable("mart_demo_finance_reconciliation_monthly"),
  acceptance: qualifyTable("ref_source_acceptance_check"),
};

// ============================================================
// Executive overview: campaign portfolio + monthly activity
// ============================================================
export async function getOverviewData(): Promise<OverviewResponse> {
  return cached("me:overview", async () => {
    const [paidRows, funnelRows, trendRows] = await Promise.all([
      executeSql(`
        SELECT campaign_key,
               MAX(campaign_name) AS campaign_name,
               SUM(spend_usd) AS spend_usd,
               SUM(impressions) AS impressions,
               SUM(link_clicks) AS link_clicks,
               SUM(reported_response_submissions) AS reported_submissions
        FROM ${T.paidMedia}
        WHERE currency = 'USD'
        GROUP BY campaign_key`),
      executeSql(`
        SELECT campaign_key,
               MAX(campaign_name) AS campaign_name,
               SUM(submissions) AS submissions,
               SUM(submissions_with_qualified_leads) AS qualified_leads,
               SUM(submissions_with_applications) AS applications,
               SUM(submissions_with_funded_accounts) AS funded_accounts
        FROM ${T.funnel}
        GROUP BY campaign_key`),
      executeSql(`
        SELECT submission_month AS month,
               SUM(submissions) AS submissions,
               SUM(submissions_with_qualified_leads) AS qualified_leads,
               SUM(submissions_with_applications) AS applications,
               SUM(submissions_with_funded_accounts) AS funded_accounts
        FROM ${T.funnel}
        GROUP BY submission_month
        ORDER BY submission_month`),
    ]);

    const paidByKey = new Map(paidRows.map((r) => [str(r.campaign_key), r]));
    const funnelByKey = new Map(funnelRows.map((r) => [str(r.campaign_key), r]));
    const keys = new Set([...paidByKey.keys(), ...funnelByKey.keys()]);

    const portfolio: CampaignPortfolioRow[] = [];
    for (const key of keys) {
      const p = paidByKey.get(key);
      const f = funnelByKey.get(key);
      const spendUsd = num(p?.spend_usd);
      const impressions = num(p?.impressions);
      const linkClicks = num(p?.link_clicks);
      const fundedAccounts = num(f?.funded_accounts);
      portfolio.push({
        campaignKey: key,
        campaignName: str(p?.campaign_name) || str(f?.campaign_name) || key,
        spendUsd,
        impressions,
        linkClicks,
        ctr: round4(safeDiv(linkClicks, impressions)),
        reportedSubmissions: num(p?.reported_submissions),
        submissions: num(f?.submissions),
        qualifiedLeads: num(f?.qualified_leads),
        applications: num(f?.applications),
        fundedAccounts,
        costPerFundedUsd: round2(safeDiv(spendUsd, fundedAccounts)),
        hasPaidData: Boolean(p),
        hasFunnelData: Boolean(f),
      });
    }
    portfolio.sort((a, b) => b.spendUsd - a.spendUsd || b.fundedAccounts - a.fundedAccounts);

    const totalSpendUsd = sumBy(portfolio, (r) => r.spendUsd);
    const totalFundedAccounts = sumBy(portfolio, (r) => r.fundedAccounts);

    return {
      kpis: {
        totalSpendUsd,
        totalImpressions: sumBy(portfolio, (r) => r.impressions),
        totalQualifiedLeads: sumBy(portfolio, (r) => r.qualifiedLeads),
        totalApplications: sumBy(portfolio, (r) => r.applications),
        totalFundedAccounts,
        costPerFundedUsd: round2(safeDiv(totalSpendUsd, totalFundedAccounts)),
        campaignCount: portfolio.length,
      },
      portfolio,
      monthlyTrend: trendRows.map((r) => ({
        month: monthLabel(r.month),
        submissions: num(r.submissions),
        qualifiedLeads: num(r.qualified_leads),
        applications: num(r.applications),
        fundedAccounts: num(r.funded_accounts),
      })),
    };
  });
}

// ============================================================
// Channel performance: paid digital, vendor detail, email,
// offline media and owned social — each kept separate.
// ============================================================
export async function getChannelsData(): Promise<ChannelsResponse> {
  return cached("me:channels", async () => {
    const [digitalRows, vendorRows, emailRows, offlineRows, directMailRows, socialRows] =
      await Promise.all([
        executeSql(`
          SELECT platform,
                 SUM(spend_usd) AS spend_usd,
                 SUM(impressions) AS impressions,
                 SUM(link_clicks) AS link_clicks,
                 SUM(response_starts) AS response_starts,
                 SUM(reported_response_submissions) AS reported_submissions
          FROM ${T.paidMedia}
          WHERE currency = 'USD'
          GROUP BY platform
          ORDER BY spend_usd DESC`),
        executeSql(`
          SELECT platform,
                 SUM(spend_amount) AS spend_usd,
                 SUM(reported_impressions) AS impressions,
                 SUM(reported_clicks) AS clicks,
                 SUM(reported_conversions) AS conversions,
                 SUM(source_row_count) AS source_rows
          FROM ${T.vendor}
          WHERE currency = 'USD'
          GROUP BY platform
          ORDER BY spend_usd DESC`),
        executeSql(`
          SELECT send_dt AS month,
                 SUM(sent) AS sent,
                 SUM(delivered) AS delivered,
                 SUM(unique_opens) AS unique_opens,
                 SUM(unique_clicks) AS unique_clicks,
                 SUM(hard_soft_bounces) AS bounces,
                 SUM(opt_outs) AS opt_outs
          FROM ${T.email}
          GROUP BY send_dt
          ORDER BY send_dt`),
        executeSql(`
          SELECT observation_month AS month,
                 source_channel AS channel,
                 metric AS metric,
                 SUM(metric_value) AS value
          FROM ${T.offline}
          GROUP BY observation_month, source_channel, metric
          ORDER BY observation_month, source_channel, metric`),
        executeSql(`
          SELECT mail_month AS month,
                 SUM(mail_jobs) AS mail_jobs,
                 SUM(delivered_jobs) AS delivered_jobs,
                 SUM(delivered_jobs_with_response) AS delivered_jobs_with_response,
                 SUM(delivered_jobs_with_qr_scan) AS delivered_jobs_with_qr_scan,
                 SUM(linked_response_events) AS linked_response_events,
                 SUM(postage_usd) AS postage_usd
          FROM ${T.directMail}
          GROUP BY mail_month
          ORDER BY mail_month`),
        executeSql(`
          SELECT platform,
                 owned_handle,
                 COUNT(*) AS posts,
                 COUNT(DISTINCT CASE WHEN resolved_campaign_key IS NOT NULL THEN resolved_campaign_key END) AS resolved_campaigns,
                 SUM(CASE WHEN resolved_campaign_key IS NULL THEN 1 ELSE 0 END) AS unresolved_posts
          FROM ${T.social}
          GROUP BY platform, owned_handle
          ORDER BY posts DESC`),
      ]);

    return {
      digital: digitalRows.map((r) => {
        const impressions = num(r.impressions);
        const clicks = num(r.link_clicks);
        return {
          platform: str(r.platform),
          spendUsd: num(r.spend_usd),
          impressions,
          linkClicks: clicks,
          ctr: round4(safeDiv(clicks, impressions)),
          responseStarts: num(r.response_starts),
          reportedSubmissions: num(r.reported_submissions),
        };
      }),
      vendor: vendorRows.map((r) => ({
        platform: str(r.platform),
        spendUsd: num(r.spend_usd),
        impressions: num(r.impressions),
        clicks: num(r.clicks),
        conversions: num(r.conversions),
        sourceRows: num(r.source_rows),
      })),
      email: emailRows.map((r) => {
        const delivered = num(r.delivered);
        const sent = num(r.sent);
        return {
          month: monthLabel(r.month),
          sent,
          delivered,
          uniqueOpens: num(r.unique_opens),
          uniqueClicks: num(r.unique_clicks),
          bounces: num(r.bounces),
          optOuts: num(r.opt_outs),
          deliveryRate: round4(safeDiv(delivered, sent)),
          openRate: round4(safeDiv(num(r.unique_opens), delivered)),
          clickToDelivered: round4(safeDiv(num(r.unique_clicks), delivered)),
        };
      }),
      offline: offlineRows.map((r) => ({
        month: monthLabel(r.month),
        channel: str(r.channel),
        metric: str(r.metric),
        value: num(r.value),
      })),
      directMail: directMailRows.map((r) => {
        const deliveredJobs = num(r.delivered_jobs);
        return {
          month: monthLabel(r.month),
          mailJobs: num(r.mail_jobs),
          deliveredJobs,
          deliveredJobsWithResponse: num(r.delivered_jobs_with_response),
          deliveredJobsWithQrScan: num(r.delivered_jobs_with_qr_scan),
          linkedResponseEvents: num(r.linked_response_events),
          postageUsd: num(r.postage_usd),
          responseRate: round4(safeDiv(num(r.delivered_jobs_with_response), deliveredJobs)),
          qrScanRate: round4(safeDiv(num(r.delivered_jobs_with_qr_scan), deliveredJobs)),
        };
      }),
      social: socialRows.map((r) => ({
        platform: str(r.platform),
        ownedHandle: str(r.owned_handle),
        posts: num(r.posts),
        resolvedCampaigns: num(r.resolved_campaigns),
        unresolvedPosts: num(r.unresolved_posts),
      })),
    };
  });
}

// ============================================================
// Experiment lab: descriptive lift vs control, no p-values.
// ============================================================
export async function getExperimentsData(): Promise<ExperimentsResponse> {
  return cached("me:experiments", async () => {
    const [rows, catalogRows] = await Promise.all([
      executeSql(`
      SELECT m.experiment_id AS experiment_id,
             m.variant_id AS variant_id,
             m.campaign_key AS campaign_key,
             m.campaign_name AS campaign_name,
             m.allocation_fraction AS allocation_fraction,
             m.primary_event AS primary_event,
             m.window_start AS window_start,
             m.window_end AS window_end,
             m.eligible_units AS eligible_units,
             m.converted_units AS converted_units,
             d.experiment_name AS experiment_name,
             d.hypothesis_text AS hypothesis_text,
             d.primary_metric AS primary_metric,
             d.variant AS variant_label,
             d.status AS status,
             d.owner_team AS owner_team
      FROM ${T.experimentMart} m
      LEFT JOIN ${T.experimentDim} d
        ON m.experiment_id = d.test_key AND m.variant_id = d.variant_id
      ORDER BY m.experiment_id, m.variant_id`),
      // The dim's website experiments have no observed assignment data in
      // the mart yet; they are returned as separate catalog evidence.
      executeSql(`
        SELECT test_key,
               experiment_name,
               hypothesis_text,
               primary_metric,
               variant,
               variant_id,
               allocation_pct,
               status,
               owner_team,
               begin_date,
               end_date,
               proposed_campaign_key,
               campaign_resolution_status
        FROM ${T.experimentDim}
        ORDER BY test_key, variant_id`),
    ]);

    const experiments: ExperimentReadout[] = [];
    for (const [experimentId, group] of groupBy(rows, (r) => str(r.experiment_id))) {
      const head = group[0];
      const explicitControl =
        group.find((r) => str(r.variant_label).toLowerCase().includes("control")) ??
        group.find((r) => str(r.variant_id).toLowerCase().includes("control"));
      const hasExplicitControl = Boolean(explicitControl);
      // Without an explicit control variant, the first row is the baseline
      // and lift is measured against it.
      const baselineRow = explicitControl ?? group[0];
      const controlRate = safeDiv(num(baselineRow.converted_units), num(baselineRow.eligible_units));

      const variants: ExperimentVariantRow[] = group.map((r) => {
        const eligible = num(r.eligible_units);
        const converted = num(r.converted_units);
        const rate = safeDiv(converted, eligible);
        const label = str(r.variant_label) || str(r.variant_id);
        const isControl = r === baselineRow;
        return {
          variantId: str(r.variant_id),
          variant: isControl && !hasExplicitControl ? `${label} (baseline)` : label,
          isControl,
          allocationPct: Math.round(num(r.allocation_fraction) * 100),
          eligible,
          converted,
          rate: round4(rate),
          liftPctPoints: isControl ? 0 : round2((rate - controlRate) * 100),
        };
      });
      // Control first, then by absolute lift.
      variants.sort((a, b) =>
        Number(b.isControl) - Number(a.isControl) || b.liftPctPoints - a.liftPctPoints
      );

      const treatments = variants.filter((v) => !v.isControl);
      experiments.push({
        experimentId,
        name: str(head.experiment_name) || str(head.campaign_name) || experimentId,
        hypothesis: str(head.hypothesis_text),
        primaryMetric: str(head.primary_metric) || str(head.primary_event),
        status: str(head.status) || "Completed",
        ownerTeam: str(head.owner_team) || "Unknown",
        campaignName: str(head.campaign_name),
        windowLabel: windowLabel(head.window_start, head.window_end),
        controlRate: round4(controlRate),
        bestLiftPctPoints: treatments.length
          ? Math.max(...treatments.map((v) => v.liftPctPoints))
          : 0,
        variants,
      });
    }

    return {
      experiments,
      catalog: catalogRows.map((r) => ({
        experimentId: str(r.test_key),
        name: str(r.experiment_name),
        hypothesis: str(r.hypothesis_text),
        primaryMetric: str(r.primary_metric),
        variant: str(r.variant),
        variantId: str(r.variant_id),
        allocationPct: num(r.allocation_pct),
        status: str(r.status),
        ownerTeam: str(r.owner_team),
        windowLabel: windowLabel(r.begin_date, r.end_date),
        proposedCampaignKey: str(r.proposed_campaign_key),
        resolutionStatus: str(r.campaign_resolution_status),
      })),
      summary: {
        total: experiments.length,
        totalEligible: sumBy(rows, (r) => num(r.eligible_units)),
        totalConverted: sumBy(rows, (r) => num(r.converted_units)),
      },
    };
  });
}

// ============================================================
// Business outcomes: bank-verified stages, new funded
// customers and observed relationship economics.
// ============================================================
export async function getOutcomesData(): Promise<OutcomesResponse> {
  return cached("me:outcomes", async () => {
    const [
      bankingRows,
      newFundedRows,
      contributionRows,
      productRows,
      marketRows,
      bankingProductRows,
      bankingMarketRows,
    ] = await Promise.all([
        executeSql(`
          SELECT opening_month AS month,
                 SUM(opened_accounts) AS opened_accounts,
                 SUM(funded_accounts) AS funded_accounts
          FROM ${T.banking}
          GROUP BY opening_month
          ORDER BY opening_month`),
        executeSql(`
          SELECT acquisition_month AS month,
                 SUM(new_funded_customers) AS new_funded_customers,
                 SUM(CASE WHEN resolved_campaign_key IS NOT NULL THEN new_funded_customers ELSE 0 END) AS linked,
                 SUM(CASE WHEN resolved_campaign_key IS NULL THEN new_funded_customers ELSE 0 END) AS unlinked
          FROM ${T.newFunded}
          GROUP BY acquisition_month
          ORDER BY acquisition_month`),
        executeSql(`
          SELECT value_month AS month,
                 SUM(observed_accounts) AS observed_accounts,
                 SUM(net_interest_income_usd) AS net_interest_income_usd,
                 SUM(net_relationship_contribution_usd) AS net_contribution_usd
          FROM ${T.contribution}
          GROUP BY value_month
          ORDER BY value_month`),
        executeSql(`
          SELECT COALESCE(product_id, '(unspecified)') AS key,
                 SUM(new_funded_customers) AS new_funded_customers,
                 SUM(CASE WHEN resolved_campaign_key IS NOT NULL THEN new_funded_customers ELSE 0 END) AS linked,
                 SUM(CASE WHEN resolved_campaign_key IS NULL THEN new_funded_customers ELSE 0 END) AS unlinked
          FROM ${T.newFunded}
          GROUP BY COALESCE(product_id, '(unspecified)')
          ORDER BY new_funded_customers DESC`),
        executeSql(`
          SELECT COALESCE(market_id, '(unspecified)') AS key,
                 SUM(new_funded_customers) AS new_funded_customers,
                 SUM(CASE WHEN resolved_campaign_key IS NOT NULL THEN new_funded_customers ELSE 0 END) AS linked,
                 SUM(CASE WHEN resolved_campaign_key IS NULL THEN new_funded_customers ELSE 0 END) AS unlinked
          FROM ${T.newFunded}
          GROUP BY COALESCE(market_id, '(unspecified)')
          ORDER BY new_funded_customers DESC`),
        // Bank-verified account counts by product and market from the
        // banking mart — a separate evidence stream from new funded customers.
        executeSql(`
          SELECT COALESCE(product_id, '(unspecified)') AS key,
                 SUM(opened_accounts) AS opened_accounts,
                 SUM(funded_accounts) AS funded_accounts
          FROM ${T.banking}
          GROUP BY COALESCE(product_id, '(unspecified)')
          ORDER BY funded_accounts DESC`),
        executeSql(`
          SELECT COALESCE(market_id, '(unspecified)') AS key,
                 SUM(opened_accounts) AS opened_accounts,
                 SUM(funded_accounts) AS funded_accounts
          FROM ${T.banking}
          GROUP BY COALESCE(market_id, '(unspecified)')
          ORDER BY funded_accounts DESC`),
      ]);

    const result: OutcomesResponse = {
      banking: bankingRows.map((r) => ({
        month: monthLabel(r.month),
        openedAccounts: num(r.opened_accounts),
        fundedAccounts: num(r.funded_accounts),
      })),
      newFunded: newFundedRows.map((r) => ({
        month: monthLabel(r.month),
        newFundedCustomers: num(r.new_funded_customers),
        linked: num(r.linked),
        unlinked: num(r.unlinked),
      })),
      contribution: contributionRows.map((r) => ({
        month: monthLabel(r.month),
        observedAccounts: num(r.observed_accounts),
        netInterestIncomeUsd: num(r.net_interest_income_usd),
        netContributionUsd: num(r.net_contribution_usd),
      })),
      // Populated below from merged new-funded and banking evidence streams.
      byProduct: [],
      byMarket: [],
    };

    // Merge new-funded-customer counts (campaign-linked view) with
    // bank-verified account counts. Keys present in only one evidence
    // stream get zero for the other — the streams are never blended.
    const mergeProductMarket = (
      fundedRows: Array<Record<string, unknown>>,
      bankingRowsToMerge: Array<Record<string, unknown>>
    ): ProductMarketRow[] => {
      const fundedByKey = new Map(
        fundedRows.map((r: Record<string, unknown>) => [str(r.key), r])
      );
      const bankingByKey = new Map(
        bankingRowsToMerge.map((r: Record<string, unknown>) => [str(r.key), r])
      );
      const keys = new Set<string>([...fundedByKey.keys(), ...bankingByKey.keys()]);
      const merged: ProductMarketRow[] = [];
      for (const key of keys) {
        const f = fundedByKey.get(key);
        const b = bankingByKey.get(key);
        merged.push({
          key,
          newFundedCustomers: num(f?.new_funded_customers),
          linked: num(f?.linked),
          unlinked: num(f?.unlinked),
          openedAccounts: num(b?.opened_accounts),
          fundedAccounts: num(b?.funded_accounts),
        });
      }
      merged.sort(
        (a: ProductMarketRow, b: ProductMarketRow) =>
          b.newFundedCustomers - a.newFundedCustomers || b.fundedAccounts - a.fundedAccounts
      );
      return merged;
    };

    result.byProduct = mergeProductMarket(productRows, bankingProductRows);
    result.byMarket = mergeProductMarket(marketRows, bankingMarketRows);
    return result;
  });
}

// ============================================================
// Governance & quality: mapping coverage, finance
// reconciliation and campaign-resolution exceptions.
// ============================================================
function isExceptionStatus(status: string): boolean {
  return !/match|balanced|reconciled|^ok$|approved|resolved/i.test(status);
}

export async function getGovernanceData(): Promise<GovernanceResponse> {
  return cached("me:governance", async () => {
    const [coverageRows, financeRows, resolutionRows, funnelQualityRows, acceptanceRows] =
      await Promise.all([
      executeSql(`
        SELECT report_month AS month,
               platform,
               campaign_resolution_status AS resolution_status,
               SUM(source_row_count) AS source_rows,
               SUM(spend_amount) AS spend_amount
        FROM ${T.coverage}
        GROUP BY report_month, platform, campaign_resolution_status
        ORDER BY report_month, platform`),
      executeSql(`
        SELECT spend_month AS month,
               currency,
               reconciliation_status AS status,
               SUM(finance_links) AS finance_links,
               SUM(invoice_net_usd) AS invoice_net_usd,
               SUM(gl_net_usd) AS gl_net_usd,
               SUM(invoice_minus_gl_usd) AS invoice_minus_gl_usd
        FROM ${T.finance}
        GROUP BY spend_month, currency, reconciliation_status
        ORDER BY spend_month`),
      executeSql(`
        SELECT 'paid_vendor' AS source, campaign_resolution_status AS status, COUNT(*) AS rows
        FROM ${T.vendor} GROUP BY campaign_resolution_status
        UNION ALL
        SELECT 'email', campaign_resolution_status, COUNT(*)
        FROM ${T.email} GROUP BY campaign_resolution_status
        UNION ALL
        SELECT 'offline', campaign_resolution_status, COUNT(*)
        FROM ${T.offline} GROUP BY campaign_resolution_status
        UNION ALL
        SELECT 'owned_social', campaign_resolution_status, COUNT(*)
        FROM ${T.social} GROUP BY campaign_resolution_status
        UNION ALL
        SELECT 'direct_mail', campaign_resolution_status, COUNT(*)
        FROM ${T.directMail} GROUP BY campaign_resolution_status`),
      // Duplicate and CRM-unmatched submissions by month — first-class
      // quality exceptions, kept separate from campaign-resolution status.
      executeSql(`
        SELECT submission_month AS month,
               SUM(submissions) AS submissions,
               SUM(duplicate_submissions) AS duplicate_submissions,
               SUM(submissions_without_crm_match) AS submissions_without_crm_match
        FROM ${T.funnel}
        GROUP BY submission_month
        ORDER BY submission_month`),
      // Gold-layer source acceptance checks (observed vs expected).
      executeSql(`
        SELECT check_id,
               acceptance_criterion,
               observed_result,
               expected_result,
               status
        FROM ${T.acceptance}
        ORDER BY check_id`),
    ]);

    const coverage = coverageRows.map((r) => ({
      month: monthLabel(r.month),
      platform: str(r.platform),
      resolutionStatus: str(r.resolution_status),
      sourceRows: num(r.source_rows),
      spendUsd: num(r.spend_amount),
    }));

    const finance: FinanceReconRow[] = financeRows.map((r) => ({
      month: monthLabel(r.month),
      currency: str(r.currency),
      status: str(r.status),
      financeLinks: num(r.finance_links),
      invoiceNetUsd: num(r.invoice_net_usd),
      glNetUsd: num(r.gl_net_usd),
      invoiceMinusGlUsd: num(r.invoice_minus_gl_usd),
    }));

    const resolutionSummary: ResolutionSummaryRow[] = resolutionRows.map((r) => ({
      source: str(r.source),
      status: str(r.status),
      rows: num(r.rows),
    }));

    const funnelQuality: FunnelQualityMonthRow[] = funnelQualityRows.map((r) => ({
      month: monthLabel(r.month),
      submissions: num(r.submissions),
      duplicateSubmissions: num(r.duplicate_submissions),
      submissionsWithoutCrmMatch: num(r.submissions_without_crm_match),
    }));

    const acceptanceChecks: AcceptanceCheckRow[] = acceptanceRows.map((r) => ({
      checkId: str(r.check_id),
      criterion: str(r.acceptance_criterion),
      observedResult: str(r.observed_result),
      expectedResult: str(r.expected_result),
      status: str(r.status),
    }));

    // Acceptance failures count as exceptions (PASS does not). Duplicates
    // and CRM mismatches stay per-month metrics rather than booleans.
    const acceptanceFailures = acceptanceChecks.filter(
      (r: AcceptanceCheckRow) => !/^pass$/i.test(r.status)
    ).length;

    const exceptionCount =
      finance.filter((r) => isExceptionStatus(r.status) && r.invoiceMinusGlUsd !== 0).length +
      resolutionSummary.filter((r) => isExceptionStatus(r.status)).length +
      acceptanceFailures;

    return {
      coverage,
      finance,
      resolutionSummary,
      funnelQuality,
      acceptanceChecks,
      exceptionCount,
    };
  });
}
