"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtDelta } from "@/lib/format";
import type { LucideIcon } from "lucide-react";

interface KpiCardProps {
  label: string;
  value: string;
  delta?: number | null;
  /** when true, a negative delta is good (e.g. cost metrics) */
  invertDelta?: boolean;
  deltaLabel?: string;
  icon: LucideIcon;
  iconClassName?: string;
  description?: string;
  loading?: boolean;
  accent?: "teal" | "amber" | "rose" | "violet" | "cyan" | "slate";
}

const ACCENTS: Record<string, string> = {
  teal: "bg-[#F4ECFD] text-[#814AC8]",
  amber: "bg-[#FFE8BF] text-[#12151B]",
  rose: "bg-[#FDECEA] text-[#B3261E]",
  violet: "bg-[#D9BBFF]/60 text-[#814AC8]",
  cyan: "bg-[#DCE6FA] text-[#12151B]",
  slate: "bg-[#F3F3F3] text-[#5F6168]",
};

export function KpiCard({ label, value, delta, invertDelta, deltaLabel, icon: Icon, iconClassName, description, loading, accent = "teal" }: KpiCardProps) {
  if (loading) {
    return (
      <Card>
        <CardContent className="p-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="mt-3 h-8 w-32" />
          <Skeleton className="mt-2 h-3 w-20" />
        </CardContent>
      </Card>
    );
  }
  const hasDelta = delta != null && Number.isFinite(delta);
  const good = hasDelta ? (invertDelta ? delta < 0 : delta > 0) : null;
  return (
    <Card className="group transition-colors hover:border-[#814AC8] hover:shadow-[0_0_0_1px_#814AC8]">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[12.5px] leading-snug font-medium text-[#5F6168]">{label}</p>
            <p className="mt-1.5 truncate text-[1.75rem] leading-[1.15] font-semibold tracking-[-0.01em] text-[#12151B] tabular-nums">{value}</p>
          </div>
          <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", ACCENTS[accent], iconClassName)}>
            <Icon size={18} />
          </div>
        </div>
        <div className="mt-2 flex items-center gap-1.5">
          {hasDelta ? (
            <Badge
              variant="outline"
              className={cn(
                "gap-0.5 border-transparent px-2 text-[11px] font-medium",
                good ? "bg-[#E3F1EA] text-[#2E7D5B]" : "bg-[#FDECEA] text-[#B3261E]"
              )}
            >
              {delta! > 0.0005 ? <ArrowUpRight className="h-3 w-3" /> : delta! < -0.0005 ? <ArrowDownRight className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
              {fmtDelta(delta)}
            </Badge>
          ) : null}
          {deltaLabel ? <span className="min-w-0 text-[11.5px] leading-snug text-[#5F6168]">{deltaLabel}</span> : null}
          {!hasDelta && description ? <span className="truncate text-[11.5px] text-[#5F6168]">{description}</span> : null}
        </div>
      </CardContent>
    </Card>
  );
}
