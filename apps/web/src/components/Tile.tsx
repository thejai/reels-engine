import { fmtNum } from "@/lib/format";

/** An unknown number is a dash, never 0. */
export const num = (x: number | null | undefined) => (x == null ? "–" : fmtNum(x));
export const full = (x: number | null | undefined) => (x == null ? "–" : x.toLocaleString("en-IN"));
export const pct = (x: number | null) => (x === null ? "–" : `${x.toFixed(1)}%`);
/** percent against the period before */
export const change = (a: number | null, b: number | null) => (a === null || !b ? null : ((a - b) / b) * 100);

export function Tile({ label, value, change, sub }: { label: string; value: string; change?: number | null; sub?: string }) {
  return (
    <div className="card">
      <div className="text-sm text-zinc-400">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
      <div className="mt-1 min-h-4 text-xs text-zinc-500">
        {change != null && <span className={change > 0 ? "text-emerald-400" : change < 0 ? "text-red-400" : ""}>{change > 0 ? "▲" : change < 0 ? "▼" : ""} {Math.abs(change).toFixed(0)}% </span>}
        {sub}
      </div>
    </div>
  );
}
