"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const ink = "#a1a1aa", grid = "#27272a", mark = "#8b5cf6";
const short = (v: number) => Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(v);
const axis = { stroke: ink, fontSize: 11, tickLine: false, axisLine: false } as const;
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });
const time = (n: number) => new Date(n).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function Tip({ active, payload, name, when, extra }: { active?: boolean; payload?: readonly { value?: unknown; payload?: Record<string, unknown> }[]; name: string; when: (p: Record<string, unknown>) => string; extra?: (p: Record<string, unknown>) => string }) {
  const p = payload?.[0];
  if (!active || !p?.payload || typeof p.value !== "number") return null;
  return (
    <div className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs">
      <div className="text-sm font-semibold text-white">{p.value.toLocaleString("en-IN")}</div>
      <div className="text-zinc-400">
        {name} · {when(p.payload)}
      </div>
      {extra && <div className="text-zinc-400">{extra(p.payload)}</div>}
    </div>
  );
}

export function DayBars({ data, name }: { data: { day: string; value: number | null; reels: number }[]; name: string }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }} accessibilityLayer>
        <CartesianGrid stroke={grid} vertical={false} />
        <XAxis dataKey="day" tickFormatter={day} minTickGap={28} {...axis} />
        <YAxis width={48} allowDecimals={false} tickFormatter={short} {...axis} />
        <Tooltip cursor={{ fill: "rgba(255,255,255,0.05)" }} content={(p) => <Tip {...p} name={name} when={(x) => day(x.day as string)} extra={(x) => `${x.reels} reel${x.reels === 1 ? "" : "s"} posted that day`} />} />
        <Bar dataKey="value" fill={mark} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** A line over real time, so that days without a reading are not squeezed together. */
export function GrowthLine({ data, name, hours = false }: { data: { at: number; value: number }[]; name: string; hours?: boolean }) {
  const id = `grow-${name.replace(/\W/g, "")}`, date = (n: number) => (hours ? time(n) : day(new Date(n).toISOString().slice(0, 10)));
  // a new reel: the hour matters, the date alone would repeat
  const brief = hours && data.length > 1 && data.at(-1)!.at - data[0]!.at < 4 * 86_400_000;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={data} margin={{ left: 0, right: 12, top: 8, bottom: 0 }} accessibilityLayer>
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={mark} stopOpacity={0.25} />
            <stop offset="100%" stopColor={mark} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={grid} vertical={false} />
        <XAxis dataKey="at" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={(n: number) => (hours ? new Date(n).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", ...(brief ? { hour: "numeric" } : {}) }) : date(n))} minTickGap={brief ? 60 : 40} {...axis} />
        <YAxis width={56} allowDecimals={false} domain={hours ? [0, "auto"] : ["auto", "auto"]} tickFormatter={hours ? short : (v: number) => v.toLocaleString("en-IN")} {...axis} />
        <Tooltip cursor={{ stroke: ink }} content={(p) => <Tip {...p} name={name} when={(x) => date(x.at as number)} />} />
        <Area type="linear" dataKey="value" stroke={mark} strokeWidth={2} fill={`url(#${id})`} dot={data.length < 15 ? { r: 4, fill: mark, strokeWidth: 0 } : false} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
