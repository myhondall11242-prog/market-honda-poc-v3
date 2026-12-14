// Shared response DTOs between the API routes and the tab components.

export interface HealthResponse {
  status: "ok" | "error";
  catalog?: string;
  schema?: string;
  error?: string;
}

// ---------- Executive overview ----------

export interface CampaignPortfolioRow {
  campaignKey: string;
  campaignName: string;
  spendUsd: number;
  impressions: number;
  linkClicks: number;
  ctr: number;
  reportedSubmissions: number;
  submissions: number;
  qualifiedLeads: number;
  applications: number;
  fundedAccounts: number;
  costPerFundedUsd: number;
  hasPaidData: boolean;
  hasFunnelData: boolean;
}

export interface MonthlyTrendPoint {
  month: string;
  submissions: number;
  qualifiedLeads: number;
  applications: number;
  fundedAccounts: number;
}

export interface OverviewKpis {
  totalSpendUsd: number;
  totalImpressions: number;
  totalQualifiedLeads: number;
  totalApplications: number;
  totalFundedAccounts: number;
  costPerFundedUsd: number;
  campaignCount: number;
}

export interface OverviewResponse {
  kpis: OverviewKpis;
  portfolio: CampaignPortfolioRow[];
  monthlyTrend: MonthlyTrendPoint[];
}

// ---------- Channel performance ----------

export interface DigitalPlatformRow {
  platform: string;
  spendUsd: number;
  impressions: number;
  linkClicks: number;
  ctr: number;
  responseStarts: number;
  reportedSubmissions: number;
}

export interface VendorPlatformRow {
  platform: string;
  spendUsd: number;
  impressions: number;
  clicks: number;
  conversions: number;
  sourceRows: number;
}

export interface EmailMonthRow {
  month: string;
  sent: number;
  delivered: number;
  uniqueOpens: number;
  uniqueClicks: number;
  bounces: number;
  optOuts: number;
  deliveryRate: number;
  openRate: number;
  clickToDelivered: number;
}

export interface OfflineMetricRow {
  month: string;
  channel: string;
  metric: string;
  value: number;
}

export interface DirectMailMonthRow {
  month: string;
  mailJobs: number;
  deliveredJobs: number;
  deliveredJobsWithResponse: number;
  deliveredJobsWithQrScan: number;
  linkedResponseEvents: number;
  postageUsd: number;
  responseRate: number;
  qrScanRate: number;
}

export interface SocialHandleRow {
  platform: string;
  ownedHandle: string;
  posts: number;
  resolvedCampaigns: number;
  unresolvedPosts: number;
}

export interface ChannelsResponse {
  digital: DigitalPlatformRow[];
  vendor: VendorPlatformRow[];
  email: EmailMonthRow[];
  offline: OfflineMetricRow[];
  directMail: DirectMailMonthRow[];
  social: SocialHandleRow[];
}

// ---------- Experiment lab ----------

export interface ExperimentVariantRow {
  variantId: string;
  variant: string;
  isControl: boolean;
  allocationPct: number;
  eligible: number;
  converted: number;
  rate: number;
  liftPctPoints: number;
}

export interface ExperimentReadout {
  experimentId: string;
  name: string;
  hypothesis: string;
  primaryMetric: string;
  status: string;
  ownerTeam: string;
  campaignName: string;
  windowLabel: string;
  controlRate: number;
  bestLiftPctPoints: number;
  variants: ExperimentVariantRow[];
}

export interface ExperimentCatalogRow {
  experimentId: string;
  name: string;
  hypothesis: string;
  primaryMetric: string;
  variant: string;
  variantId: string;
  allocationPct: number;
  status: string;
  ownerTeam: string;
  windowLabel: string;
  proposedCampaignKey: string;
  resolutionStatus: string;
}

export interface ExperimentsResponse {
  experiments: ExperimentReadout[];
  catalog: ExperimentCatalogRow[];
  summary: {
    total: number;
    totalEligible: number;
    totalConverted: number;
  };
}

// ---------- Business outcomes ----------

export interface OutcomeMonthRow {
  month: string;
  openedAccounts: number;
  fundedAccounts: number;
}

export interface NewFundedMonthRow {
  month: string;
  newFundedCustomers: number;
  linked: number;
  unlinked: number;
}

export interface ContributionMonthRow {
  month: string;
  observedAccounts: number;
  netInterestIncomeUsd: number;
  netContributionUsd: number;
}

export interface ProductMarketRow {
  key: string;
  newFundedCustomers: number;
  linked: number;
  unlinked: number;
  // Bank-verified account counts from the banking funded-accounts mart,
  // kept as separate evidence from new-funded-customer counts.
  openedAccounts: number;
  fundedAccounts: number;
}

export interface OutcomesResponse {
  banking: OutcomeMonthRow[];
  newFunded: NewFundedMonthRow[];
  contribution: ContributionMonthRow[];
  byProduct: ProductMarketRow[];
  byMarket: ProductMarketRow[];
}

// ---------- Governance & quality ----------

export interface CoverageRow {
  month: string;
  platform: string;
  resolutionStatus: string;
  sourceRows: number;
  spendUsd: number;
}

export interface FinanceReconRow {
  month: string;
  currency: string;
  status: string;
  financeLinks: number;
  invoiceNetUsd: number;
  glNetUsd: number;
  invoiceMinusGlUsd: number;
}

export interface ResolutionSummaryRow {
  source: string;
  status: string;
  rows: number;
}

// Duplicated and CRM-unmatched submissions by month — first-class
// quality exceptions kept separate from campaign-resolution status.
export interface FunnelQualityMonthRow {
  month: string;
  submissions: number;
  duplicateSubmissions: number;
  submissionsWithoutCrmMatch: number;
}

// Gold-layer source acceptance checks (AC IDs): observed vs expected
// result per acceptance criterion, with a PASS/FAIL-style status.
export interface AcceptanceCheckRow {
  checkId: string;
  criterion: string;
  observedResult: string;
  expectedResult: string;
  status: string;
}

export interface GovernanceResponse {
  coverage: CoverageRow[];
  finance: FinanceReconRow[];
  resolutionSummary: ResolutionSummaryRow[];
  funnelQuality: FunnelQualityMonthRow[];
  acceptanceChecks: AcceptanceCheckRow[];
  exceptionCount: number;
}
