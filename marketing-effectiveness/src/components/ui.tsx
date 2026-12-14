"use client";

// ============================================================
// Shared presentational components + formatters used by all tabs.
// ============================================================
import { useEffect, useState, type ReactNode } from "react";

// ---------- formatters ----------

const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const int0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export const fmtUsd = (n: number): string => usd0.format(n);
export const fmtUsd2 = (n: number): string => usd2.format(n);
export const fmtInt = (n: number): string => int0.format(n);
export const fmtPct = (fraction: number, digits = 1): string => `${(fraction * 100).toFixed(digits)}%`;
export const fmtPp = (pctPoints: number, digits = 1): string => `${pctPoints.toFixed(digits)} pp`;
export const fmtX = (n: number, digits = 2): string => `${n.toFixed(digits)}×`;

// ---------- data-fetch hook ----------

export function useApiData<T>(url: string): { data: T | null; error: string | null; loading: boolean } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(url)
      .then(async (res) => {
        const body = (await res.json().catch(() => ({}))) as T & { error?: string };
        if (!res.ok || body && typeof body === "object" && "error" in body && (body as { error?: string }).error) {
          throw new Error((body as { error?: string }).error || `Request failed (${res.status})`);
        }
        return body as T;
      })
      .then((body) => {
        if (!cancelled) {
          setData(body);
          setLoading(false);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setError(err.message);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  return { data, error, loading };
}

// ---------- states ----------

export function Loading({ label = "Loading" }): ReactNode {
  return (
    <div className="loading">
      <span className="spin" aria-hidden /> {label}…
    </div>
  );
}

export function ErrorBox({ message }: { message: string }): ReactNode {
  return (
    <div className="error-box">
      <strong>Could not load this view</strong>
      {message}
    </div>
  );
}

export function EmptyNote({ children }: { children: ReactNode }): ReactNode {
  return <div className="empty-note">{children}</div>;
}

// ---------- primitives ----------

export function Badge({ tone = "neutral", children }: { tone?: "ok" | "warn" | "bad" | "demo" | "neutral"; children: ReactNode }): ReactNode {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Card({
  title,
  sub,
  note,
  className = "",
  children,
}: {
  title?: string;
  sub?: string;
  note?: string;
  className?: string;
  children: ReactNode;
}): ReactNode {
  return (
    <div className={`card ${className}`}>
      {title || sub ? (
        <div className="card-head">
          {title ? <h3 className="card-title">{title}</h3> : null}
          {sub ? <p className="card-sub">{sub}</p> : null}
        </div>
      ) : null}
      {children}
      {note ? <p className="card-note">{note}</p> : null}
    </div>
  );
}

export function Kpi({ label, value, sub }: { label: string; value: ReactNode; sub?: string }): ReactNode {
  return (
    <div className="kpi">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {sub ? <div className="kpi-sub">{sub}</div> : null}
    </div>
  );
}

export interface BarItem {
  label: string;
  value: number;
  display?: string;
  tone?: "accent" | "alt" | "warn";
}

export function BarList({ items, format }: { items: BarItem[]; format?: (n: number) => string }): ReactNode {
  const max = Math.max(...items.map((i) => Math.abs(i.value)), 1);
  const fmt = format ?? ((n: number) => fmtInt(n));
  return (
    <div className="barlist">
      {items.map((item) => (
        <div className="bar-row" key={item.label}>
          <span className="bar-label" title={item.label}>{item.label}</span>
          <span className="bar-track">
            <span
              className={`bar-fill ${item.tone === "alt" ? "alt" : item.tone === "warn" ? "warn" : ""}`}
              style={{ width: `${Math.max((Math.abs(item.value) / max) * 100, item.value === 0 ? 0 : 2)}%` }}
            />
          </span>
          <span className="bar-value">{item.display ?? fmt(item.value)}</span>
        </div>
      ))}
    </div>
  );
}

export interface Column<T> {
  key: string;
  label: string;
  num?: boolean;
  render: (row: T) => ReactNode;
}

export function DataTable<T>({ columns, rows, rowKey }: { columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string }): ReactNode {
  if (rows.length === 0) return <EmptyNote>No rows returned.</EmptyNote>;
  return (
    <div className="table-wrap">
      <table className="tbl">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={c.num ? "num" : ""}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((c) => (
                <td key={c.key} className={c.num ? "num" : ""}>
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SectionHead({ title, sub }: { title: string; sub?: string }): ReactNode {
  return (
    <>
      <h3 className="section-h">{title}</h3>
      {sub ? <p className="section-sub">{sub}</p> : null}
    </>
  );
}
