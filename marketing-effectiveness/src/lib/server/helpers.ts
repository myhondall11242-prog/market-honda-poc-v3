// ============================================================
// Shared helpers: error-wrapped route handlers, safe math,
// rounding, date/month labels and grouping.
// ============================================================

import { NextResponse } from "next/server";

/** Wrap a Next.js route handler so Databricks/SQL failures return clean JSON 503 responses. */
export function withErrorHandler<T extends Request>(
  endpoint: string,
  handler: (req: T) => Promise<Response>
): (req: T) => Promise<Response> {
  return async (req: T) => {
    try {
      return await handler(req);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[api/${endpoint}]`, err);
      return NextResponse.json({ error: message, endpoint }, { status: 503 });
    }
  };
}

/** Round to `decimals` places; returns 0 for NaN/Infinity. */
export function round(n: number, decimals = 2): number {
  if (!Number.isFinite(n)) return 0;
  const f = Math.pow(10, decimals);
  return Math.round((n + Number.EPSILON) * f) / f;
}

export const round2 = (n: number): number => round(n, 2);
export const round4 = (n: number): number => round(n, 4);

/** Division that returns 0 when the denominator is 0 (or non-finite inputs). */
export function safeDiv(numerator: number, denominator: number): number {
  if (!denominator || !Number.isFinite(numerator) || !Number.isFinite(denominator)) return 0;
  const r = numerator / denominator;
  return Number.isFinite(r) ? r : 0;
}

/** Group a list of rows by a string key, preserving insertion order. */
export function groupBy<T>(rows: T[], keyFn: (row: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const k = keyFn(row);
    const list = map.get(k);
    if (list) list.push(row);
    else map.set(k, [row]);
  }
  return map;
}

/** Sum a numeric field over rows. */
export function sumBy<T>(rows: T[], fn: (row: T) => number): number {
  let s = 0;
  for (const r of rows) s += fn(r);
  return s;
}

/** "YYYY-MM" month label from a Date or SQL date string, without timezone drift. */
export function monthLabel(v: unknown): string {
  if (v instanceof Date) return v.toISOString().slice(0, 7);
  const s = String(v ?? "");
  return s.length >= 7 ? s.slice(0, 7) : s;
}

/** "Apr 20 – May 10, 2026" window label from two SQL dates (UTC). */
export function windowLabel(start: unknown, end: unknown): string {
  const md = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const full = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const parse = (v: unknown): Date | null => {
    if (v instanceof Date) return v;
    const s = String(v ?? "").trim();
    if (!s) return null;
    const d = new Date(s.length === 10 ? `${s}T00:00:00.000Z` : s);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  const a = parse(start);
  const b = parse(end);
  if (!a || !b) return "";
  const sameYear = a.getUTCFullYear() === b.getUTCFullYear();
  return `${sameYear ? md.format(a) : full.format(a)} – ${full.format(b)}`;
}
