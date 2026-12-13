"use client";

import { useEffect, useMemo, useState } from "react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { FilterBar } from "@/components/analytics/filter-bar";
import type { FilterKey } from "@/lib/store";
import {
  LayoutDashboard, Megaphone, MonitorSmartphone, RadioTower, Users,
  Receipt, FlaskConical, ShieldCheck, Table2, Menu, ChevronRight, AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

import { OverviewTab } from "@/components/tabs/overview-tab";
import { CampaignsTab } from "@/components/tabs/campaigns-tab";
import { PaidMediaTab } from "@/components/tabs/paid-media-tab";
import { FunnelTab } from "@/components/tabs/funnel-tab";
import { DigitalTab } from "@/components/tabs/digital-tab";
import { CreativeTab } from "@/components/tabs/creative-tab";
import { CommerceTab } from "@/components/tabs/commerce-tab";
import { BankingTab } from "@/components/tabs/banking-tab";
import { OmnichannelTab } from "@/components/tabs/omnichannel-tab";
import { CustomersTab } from "@/components/tabs/customers-tab";
import { ContributionTab } from "@/components/tabs/contribution-tab";
import { FinanceTab } from "@/components/tabs/finance-tab";
import { TargetsTab } from "@/components/tabs/targets-tab";
import { ExperimentsTab } from "@/components/tabs/experiments-tab";
import { BrandTab } from "@/components/tabs/brand-tab";
import { GovernanceTab } from "@/components/tabs/governance-tab";
import { TablePreviewTab } from "@/components/tabs/table-preview-tab";

interface HealthResponse {
  status: "ok" | "error";
  catalog?: string;
  schema?: string;
  tableCount?: number;
  error?: string;
}

async function fetchDatabricksHealth(): Promise<HealthResponse> {
  const res = await fetch("/api");
  const data = (await res.json().catch(() => ({}))) as HealthResponse;
  if (!res.ok || data.status === "error") {
    throw new Error(data.error || `Databricks connection failed (${res.status})`);
  }
  return data;
}

interface TabDef {
  id: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  group: string;
  description: string;
  filters: FilterKey[];
}

const TABS: TabDef[] = [
  { id: "overview", label: "Executive Control Tower", shortLabel: "Executive", icon: LayoutDashboard, group: "Executive", description: "Vendor delivery and modeled CRM economics kept separate, plus funnel, attainment and data health", filters: ["date", "campaign", "platform"] },
  { id: "campaigns", label: "Campaigns & Paid Media", shortLabel: "Paid", icon: Megaphone, group: "Campaigns & Paid Media", description: "Campaign performance, cross-platform delivery and the creative operations queue", filters: ["date", "campaign", "platform", "product"] },
  { id: "funnel", label: "Funnel & Customers", shortLabel: "Customers", icon: Users, group: "Funnel & Customers", description: "Acquisition funnel, customer economics and banking operational outcomes — without mixing scopes", filters: ["date", "campaign", "platform", "market", "product", "segment"] },
  { id: "digital", label: "Digital & Commerce", shortLabel: "Commerce", icon: MonitorSmartphone, group: "Digital & Commerce", description: "Digital engagement and native/USD commerce trends; commerce is not attributed to campaigns or ROAS", filters: ["date", "campaign"] },
  { id: "omnichannel", label: "Omnichannel & Offline", shortLabel: "Omnichannel", icon: RadioTower, group: "Omnichannel & Offline", description: "Direct mail, billboards, DOOH, TV, call center, branch and referral performance (UC05)", filters: ["date", "campaign"] },
  { id: "finance", label: "Finance & Planning", shortLabel: "Finance", icon: Receipt, group: "Finance & Planning", description: "Spend reconciliation, target attainment and proposed override review; candidates are never silently applied", filters: ["date", "campaign", "platform", "market", "product"] },
  { id: "experiments", label: "Growth Lab", shortLabel: "Growth", icon: FlaskConical, group: "Growth Lab", description: "A/B experiment results and brand lift measurement (UC04, UC10)", filters: ["campaign"] },
  { id: "governance", label: "Data Quality", shortLabel: "Data Quality", icon: ShieldCheck, group: "Data Quality", description: "Campaign resolution, source coverage, acceptance checks and governed KPI definitions", filters: [] },
  { id: "tables", label: "Table Explorer", shortLabel: "Tables", icon: Table2, group: "Data Quality", description: "Click any governed table to inspect its first 20 raw records with column types", filters: [] },
];

const GROUPS = ["Executive", "Campaigns & Paid Media", "Funnel & Customers", "Digital & Commerce", "Omnichannel & Offline", "Finance & Planning", "Growth Lab", "Data Quality"];

function SectionHeading({ children }: { children: string }) {
  return <h2 className="mt-2 text-[15px] font-semibold tracking-tight text-[#12151B]">{children}</h2>;
}

function renderStyledTitle(label: string) {
  const words = label.split(" ");
  if (words.length < 2) return label;
  const last = words.pop();
  return (
    <>
      {words.join(" ")} <em className="tj-accent">{last}</em>
    </>
  );
}

function ShellContent() {
  const [activeId, setActiveId] = useState("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [previewTable, setPreviewTable] = useState<string | undefined>(undefined);
  const active = useMemo(() => TABS.find((t) => t.id === activeId) ?? TABS[0], [activeId]);

  useEffect(() => {
    const openPreview = (e: Event) => {
      const table = (e as CustomEvent<string>).detail;
      if (typeof table === "string" && table) {
        setPreviewTable(table);
        setActiveId("tables");
        setMobileNavOpen(false);
      }
    };
    window.addEventListener("open-table-preview", openPreview);
    return () => window.removeEventListener("open-table-preview", openPreview);
  }, []);

  const health = useQuery<HealthResponse>({
    queryKey: ["databricks-health"],
    queryFn: fetchDatabricksHealth,
    staleTime: 60_000,
    retry: false,
  });

  const navContent = (onNavigate?: () => void) => (
    <nav className="sidebar-scroll flex-1 space-y-4 overflow-y-auto px-3 py-4" aria-label="Report navigation">
      {GROUPS.map((group) => {
        const groupTabs = TABS.filter((t) => t.group === group);
        return (
          <div key={group}>
            {groupTabs.length > 1 ? (
              <p className="px-3 pb-1.5 text-[11.5px] font-semibold tracking-[0.08em] text-[#5F6168] uppercase">
                {group}
              </p>
            ) : null}
            <div className="space-y-0.5">
              {groupTabs.map((tab) => {
              const isActive = tab.id === activeId;
              return (
                <button
                  key={tab.id}
                  onClick={() => { setActiveId(tab.id); onNavigate?.(); }}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "group flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-left text-[14px] leading-[1.3] transition-colors",
                    isActive
                      ? "bg-[#F4ECFD] font-semibold text-[#814AC8] shadow-[inset_3px_0_0_#814AC8]"
                      : "font-normal text-[#12151B] hover:bg-[#F3F3F3]"
                  )}
                >
                  <tab.icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isActive ? "text-[#814AC8]" : "text-[#5F6168] group-hover:text-[#12151B]"
                    )}
                  />
              <span className="truncate">{tab.label}</span>
              {isActive ? <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 text-[#814AC8]/70" /> : null}
              </button>
            );
          })}
          </div>
        </div>
      );
      })}
    </nav>
  );

  const brand = (
    <div className="flex items-center gap-3 border-b border-[#D2D1D2] px-4 py-4">
      <img src="/logo.svg" alt="Meridian IQ logo" className="h-9 w-9 shrink-0 rounded-lg shadow-xs" />
      <div className="min-w-0">
        <p className="truncate font-serif text-[16px] font-bold tracking-[0.01em] text-[#12151B]">
          Meridian <em className="tj-accent">IQ</em>
        </p>
        <p className="truncate text-[11.5px] font-medium text-[#814AC8]">Marketing Analytics · Gold</p>
      </div>
    </div>
  );

  const connectedTarget = health.data
    ? `${health.data.catalog}.${health.data.schema}`
    : "media-poc.gold_business";

  return (
    <div className="flex min-h-screen flex-col bg-[#F3F3F3] text-[#12151B]">
      <div className="flex flex-1">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-screen w-[256px] shrink-0 flex-col border-r border-[#D2D1D2] bg-[#FFFFFF] lg:flex">
          {brand}
          {navContent()}
          <div className="border-t border-[#D2D1D2] px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                {health.isError ? (
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#B3261E]" />
                ) : health.isLoading ? (
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#E8C47A]" />
                ) : (
                  <>
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#2E7D5B] opacity-55" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#2E7D5B]" />
                  </>
                )}
              </span>
              <p className="truncate text-[12px] font-medium text-[#12151B]">
                {health.isError
                  ? "Warehouse disconnected"
                  : health.isLoading
                    ? "Connecting to Databricks…"
                    : `Connected: ${connectedTarget}`}
              </p>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#5F6168]">
              Bronze → Silver (DQX) → {connectedTarget}
            </p>
          </div>
        </aside>

        {/* Main column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Sticky header + filter bar */}
          <div className="sticky top-0 z-40">
            <header className="border-b border-[#D2D1D2] bg-[#F3F3F3]">
              <div className="mx-auto flex max-w-[1320px] items-center gap-3 px-4 py-3 md:px-8">
                <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
                  <SheetTrigger asChild>
                    <button
                      className="rounded-md border border-[#D2D1D2] bg-[#FFFFFF] p-2 text-[#12151B] hover:border-[#814AC8] lg:hidden"
                      aria-label="Open navigation"
                    >
                      <Menu className="h-4 w-4" />
                    </button>
                  </SheetTrigger>
                  <SheetContent side="left" className="w-[264px] border-r border-[#D2D1D2] bg-[#FFFFFF] p-0">
                    <SheetTitle className="sr-only">Navigation</SheetTitle>
                    <div className="flex h-full flex-col">
                      {brand}
                      {navContent(() => setMobileNavOpen(false))}
                    </div>
                  </SheetContent>
                </Sheet>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5">
                    <h1 className="truncate text-[1.5rem] leading-[1.2] font-semibold tracking-[-0.01em] text-[#12151B] md:text-[1.75rem]">
                      {renderStyledTitle(active.label)}
                    </h1>
                    <Badge variant="outline" className="hidden shrink-0 border-[#D2D1D2] bg-[#FFFFFF] text-[11px] font-medium text-[#5F6168] sm:inline-flex">
                      {TABS.findIndex((t) => t.id === active.id) + 1} / {TABS.length}
                    </Badge>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-[13px] text-[#5F6168] md:line-clamp-2">{active.description}</p>
                </div>

                <div className="hidden shrink-0 items-center gap-2 xl:flex">
                  <Badge
                    className={cn(
                      "border-0 text-[12px] font-medium",
                      health.isError
                        ? "bg-[#FDECEA] text-[#B3261E]"
                        : "bg-[#D9BBFF] text-[#12151B]"
                    )}
                  >
                    {health.isError ? "Databricks SQL: Disconnected" : `Databricks SQL · ${connectedTarget}`}
                  </Badge>
                </div>
              </div>
            </header>

            {active.filters.length > 0 ? <FilterBar allowedFilters={active.filters} /> : null}
          </div>

          <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 md:px-8 md:py-7">
            {health.isError ? (
              <div className="mb-5 flex items-start gap-3 rounded-[10px] border border-[#B3261E]/30 bg-[#FDECEA] px-4 py-3 text-sm text-[#B3261E]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold">Unable to connect to Databricks SQL Warehouse</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#12151B]">
                    {health.error instanceof Error ? health.error.message : "Check DATABRICKS_HOST, DATABRICKS_WAREHOUSE_ID, and credentials."}
                  </p>
                </div>
              </div>
            ) : null}

            <div key={activeId} className="animate-in fade-in-50 slide-in-from-bottom-1 duration-300">
              {activeId === "overview" ? <OverviewTab /> : null}
              {activeId === "campaigns" ? (
                <>
                  <SectionHeading>Campaign performance</SectionHeading>
                  <CampaignsTab />
                  <SectionHeading>Paid media</SectionHeading>
                  <PaidMediaTab />
                  <SectionHeading>Creative operations</SectionHeading>
                  <CreativeTab />
                </>
              ) : null}
              {activeId === "funnel" ? (
                <>
                  <SectionHeading>Acquisition funnel</SectionHeading>
                  <FunnelTab />
                  <SectionHeading>Customer acquisition</SectionHeading>
                  <CustomersTab />
                  <SectionHeading>Banking operational outcomes</SectionHeading>
                  <BankingTab />
                </>
              ) : null}
              {activeId === "digital" ? (
                <>
                  <SectionHeading>Digital engagement</SectionHeading>
                  <DigitalTab />
                  <SectionHeading>Commerce</SectionHeading>
                  <CommerceTab />
                </>
              ) : null}
              {activeId === "omnichannel" ? <OmnichannelTab /> : null}
              {activeId === "finance" ? (
                <>
                  <SectionHeading>Finance reconciliation</SectionHeading>
                  <FinanceTab />
                  <SectionHeading>Revenue & contribution</SectionHeading>
                  <ContributionTab />
                  <SectionHeading>Targets & attainment</SectionHeading>
                  <TargetsTab />
                </>
              ) : null}
              {activeId === "experiments" ? (
                <>
                  <SectionHeading>Experiments</SectionHeading>
                  <ExperimentsTab />
                  <SectionHeading>Brand lift</SectionHeading>
                  <BrandTab />
                </>
              ) : null}
              {activeId === "governance" ? <GovernanceTab /> : null}
              {activeId === "tables" ? <TablePreviewTab initialTable={previewTable} /> : null}
            </div>
          </main>

          {/* Footer */}
          <footer className="mt-auto border-t border-[#D2D1D2] bg-[#D2D1D2] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-8">
            <div className="mx-auto flex max-w-[1320px] flex-col items-start justify-between gap-2 text-[12px] text-[#12151B] sm:flex-row sm:items-center">
              <p>
                Meridian IQ · Enterprise Marketing Intelligence <span className="font-semibold">v1.0.0</span> · {connectedTarget}
              </p>
              <p className="flex items-center gap-1.5 text-[#12151B]">
                <span className={cn("inline-block h-2 w-2 rounded-full", health.isError ? "bg-[#B3261E]" : "bg-[#2E7D5B]")} />
                {health.isError ? "Databricks SQL Warehouse offline" : `Live Databricks SQL Warehouse · ${connectedTarget}`}
              </p>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const queryClient = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { refetchOnWindowFocus: false, retry: 1 },
        },
      }),
    []
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ShellContent />
    </QueryClientProvider>
  );
}
