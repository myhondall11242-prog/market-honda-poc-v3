"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

interface ChartCardProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  loading?: boolean;
  className?: string;
  contentClassName?: string;
  noPadding?: boolean;
}

export function ChartCard({ title, subtitle, actions, children, loading, className, contentClassName, noPadding }: ChartCardProps) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
        <div className="min-w-0">
          <CardTitle className="text-[15px] font-semibold text-[#12151B]">{title}</CardTitle>
          {subtitle ? <p className="mt-0.5 line-clamp-2 text-xs text-[#5F6168]">{subtitle}</p> : null}
        </div>
        {actions ? <div className="shrink-0">{actions}</div> : null}
      </CardHeader>
      <CardContent className={cn(noPadding ? "p-0" : "pt-2", contentClassName)}>
        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <Skeleton className="h-full w-full" />
          </div>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}

export function EmptyState({ message = "No data for the selected filters" }: { message?: string }) {
  return (
    <div className="flex h-64 flex-col items-center justify-center gap-2 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F3F3F3]">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-5 w-5 text-[#5F6168]">
          <path d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
        </svg>
      </div>
      <p className="text-sm text-[#5F6168]">{message}</p>
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = "Unable to load tab data",
  message = "The Databricks SQL Warehouse query failed. Verify warehouse connectivity and try again.",
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[12px] border border-[#B3261E]/25 bg-[#FFFFFF] px-6 py-12 text-center shadow-[0_1px_2px_rgba(18,21,27,0.04)]">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FDECEA] text-[#B3261E]">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-5 w-5" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m0 3.75h.008v.008H12v-.008ZM10.29 3.86l-7.5 13A1.75 1.75 0 0 0 4.305 19.5h15.39a1.75 1.75 0 0 0 1.515-2.64l-7.5-13a1.75 1.75 0 0 0-3.42 0Z" />
        </svg>
      </div>
      <h3 className="mt-3 text-sm font-semibold text-[#12151B]">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-[#5F6168]">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center rounded-[8px] bg-[#814AC8] px-3.5 py-1.5 text-xs font-medium text-[#FFFFFF] transition-colors hover:bg-[#6D38B0] focus:outline-none focus:ring-2 focus:ring-[#814AC8]/30"
        >
          Retry query
        </button>
      ) : null}
    </div>
  );
}
