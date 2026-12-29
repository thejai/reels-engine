"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const MAIN = [
  ["/create", "Create", "✦"],
  ["/library", "Library", "▦"],
  ["/jee", "JEE Mains", "∑"],
  ["/analytics", "Analytics", "↗"],
  ["/settings", "Settings", "⚙"],
] as const;
const INSIGHTS = [
  ["/overview", "Overview"],
  ["/working", "What's working"],
  ["/funnel", "Funnel"],
  ["/calendar", "Calendar"],
] as const;

type SeriesNav = { id: string; name: string; color: string; active: boolean; day: number; totalDays: number; todayState: "none" | "making" | "ready" | "posted" | "failed" | "choose" };

const STATE: Record<SeriesNav["todayState"], [string, string]> = {
  none: ["○", "today's reel not made yet"],
  making: ["◔", "today's reel is being made"],
  ready: ["●", "today's reel is ready to post"],
  posted: ["✓", "today's reel is posted"],
  failed: ["!", "today's reel failed"],
  choose: ["◑", "choose a pattern for today's reel"],
};

export function Sidebar({ jeeSeries = [] }: { jeeSeries?: SeriesNav[] }) {
  const path = usePathname();
  const item = (href: string, label: string, icon?: string) => {
    const on = path.startsWith(href);
    return (
      <Link key={href} href={href} className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${on ? "bg-white/[0.08] font-semibold text-white" : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"}`}>
        {icon && <span className={`flex h-7 w-7 items-center justify-center rounded-lg text-sm ${on ? "bg-gradient-to-br from-violet-500 to-orange-500 text-white" : "bg-white/[0.05]"}`}>{icon}</span>}
        {label}
      </Link>
    );
  };
  const sub = (href: string, label: string, on: boolean) => (
    <Link key={href} href={href} className={`block rounded-lg px-2 py-1.5 ${on ? "bg-white/[0.08] text-white" : "text-zinc-400 hover:text-zinc-100"}`}>
      {label}
    </Link>
  );
  return (
    <nav className="flex h-full flex-col gap-1">
      {MAIN.map(([h, l, i]) => (
        <div key={h}>
          {item(h, l, i)}
          {h === "/jee" && path.startsWith("/jee") && (
            <div className="mb-2 ml-5 mt-1 space-y-0.5 border-l border-white/10 pl-3 text-[13px]">
              <Link href="/jee/new" className={`flex items-center justify-between rounded-lg px-2 py-1.5 ${path === "/jee/new" ? "bg-white/[0.08] text-white" : "text-zinc-200 hover:text-white"}`}>
                Generator 2.0
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">Recommended</span>
              </Link>
              {sub("/jee/autopilot", "Daily autopilot", path === "/jee/autopilot")}
              {sub("/jee", "Today", path === "/jee")}
              <div className="px-2 pb-0.5 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-600">Series</div>
              {jeeSeries.map((s) => (
                <Link key={s.id} href={`/jee/series/${s.id}`} title={STATE[s.todayState][1]} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${path === `/jee/series/${s.id}` ? "bg-white/[0.08] text-white" : "text-zinc-400 hover:text-zinc-100"} ${s.active ? "" : "opacity-50"}`}>
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} />
                  <span className="min-w-0 flex-1 truncate">{s.name}</span>
                  <span className="text-[10px] text-zinc-500">
                    {s.day}/{s.totalDays}
                  </span>
                  <span className={`w-3 text-center text-[11px] ${s.todayState === "posted" ? "text-emerald-400" : s.todayState === "ready" ? "text-amber-300" : s.todayState === "failed" ? "text-red-400" : "text-zinc-600"}`}>{STATE[s.todayState][0]}</span>
                </Link>
              ))}
              {sub("/jee/series/new", "+ New series", path === "/jee/series/new")}
              <div className="pt-2" />
              {sub("/jee/questions", "Questions", path.startsWith("/jee/questions"))}
              {sub("/jee/reels", "Reels gallery", path.startsWith("/jee/reels"))}
              {sub("/jee/settings", "Settings", path.startsWith("/jee/settings"))}
            </div>
          )}
        </div>
      ))}
      <div className="mt-8 px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-600">Insights</div>
      {INSIGHTS.map(([h, l]) => item(h, l))}
    </nav>
  );
}
