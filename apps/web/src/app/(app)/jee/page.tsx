import { db, schema as t } from "@reels/db";
import { eq, sql } from "drizzle-orm";
import Link from "next/link";
import { ReelCard } from "@/components/jee/ReelCard";
import { jeeReels, seriesNav, todayIst } from "@/lib/jee";
import { LiveRefresh } from "../library/LiveRefresh";
import { generateJeeReel, makeNextDay } from "./actions";

export const dynamic = "force-dynamic";

export default async function JeeToday() {
  const [s] = await db.select().from(t.jeeSettings).where(eq(t.jeeSettings.id, 1));
  const series = await seriesNav();
  const full = await db.select().from(t.jeeSeries);
  const reels = await jeeReels({ limit: 40 });
  const today = todayIst();
  const todays = reels.filter((r) => new Date(r.v.createdAt.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10) === today);
  const q = (
    await db
      .select({
        papers: sql<number>`(select count(*) from jee_papers)::int`,
        read: sql<number>`(select count(*) from jee_papers where status in ('extracted','rating','rated'))::int`,
        total: sql<number>`count(*)::int`,
        rated: sql<number>`count(*) filter (where difficulty > 0)::int`,
        hard: sql<number>`count(*) filter (where difficulty >= 8 and used_at is null)::int`,
        p: sql<number>`count(*) filter (where subject = 'physics')::int`,
        c: sql<number>`count(*) filter (where subject = 'chemistry')::int`,
        m: sql<number>`count(*) filter (where subject = 'maths')::int`,
      })
      .from(t.jeeQuestions)
  )[0]!;
  const busy = reels.some((r) => ["pending", "approved", "voicing", "rendering"].includes(r.v.renderStatus));
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <LiveRefresh active={busy} />
      <div className="flex items-end justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">JEE Mains · {s?.handle ?? "@crackjeemains.in"}</div>
          <h1 className="mt-1 text-4xl font-bold tracking-tight">
            Today&apos;s <span className="gradient-text">reels</span>
          </h1>
          <p className="mt-2 max-w-2xl text-zinc-400">Every active series gets a new reel each day. Approve it in the <Link href="/jee/autopilot" className="underline">daily autopilot</Link>, and it is posted at your times.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/jee/series/new" className="btn-ghost px-4 py-2.5">
            + New series
          </Link>
          <form action={generateJeeReel.bind(null, undefined)}>
            <button className="btn-ghost px-4 py-2.5">One-off 3D reel</button>
          </form>
          <Link href="/jee/new" className="btn px-5 py-2.5">✦ New reel: Generator 2.0</Link>
        </div>
      </div>

      <div className="grid grid-cols-5 gap-3">
        {[
          ["Papers read", `${q.read} / ${q.papers}`],
          ["Questions", q.total.toLocaleString("en-IN")],
          ["Physics · Chem · Maths", `${q.p} · ${q.c} · ${q.m}`],
          ["Rated", q.rated.toLocaleString("en-IN")],
          ["Hard (8+) unused", q.hard.toLocaleString("en-IN")],
        ].map(([k, v]) => (
          <div key={k} className="panel !p-4">
            <div className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">{k}</div>
            <div className="mt-1 text-2xl font-bold">{v}</div>
          </div>
        ))}
      </div>

      <section className="panel">
        <div className="mb-4 flex items-center justify-between">
          <div className="font-semibold">Series today</div>
          <div className="text-xs text-zinc-500">○ not made · ◔ making · ● ready to post · ✓ posted</div>
        </div>
        {series.length === 0 ? (
          <div className="py-8 text-center text-sm text-zinc-500">
            No series yet. <Link href="/jee/series/new" className="text-violet-300 underline">Create one</Link>, e.g. &quot;Crack JEE Mains in 30 days&quot;.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {series.map((sr) => {
              const f = full.find((x) => x.id === sr.id)!;
              return (
                <div key={sr.id} className="flex items-center gap-4 rounded-2xl border border-white/[0.07] p-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-lg font-black" style={{ background: `${sr.color}33`, color: sr.color }}>
                    {sr.todayState === "posted" ? "✓" : sr.day}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link href={`/jee/series/${sr.id}`} className="font-semibold hover:underline">
                      {sr.name}
                    </Link>
                    <div className="text-xs text-zinc-500">
                      Day {sr.day} of {sr.totalDays} · {f.subject === "all" ? "all subjects" : f.subject} · {f.autopilot ? "daily autopilot" : `${f.dailyAt} IST`} · {sr.made} made · {sr.posted} posted
                    </div>
                    <div className={`text-xs ${sr.todayState === "posted" ? "text-emerald-300" : sr.todayState === "ready" ? "text-amber-200" : sr.todayState === "failed" ? "text-red-300" : "text-zinc-400"}`}>
                      {sr.active ? { none: f.autopilot ? "Today's reel: made by the daily autopilot" : `Today's reel: comes at ${f.dailyAt}`, making: "Today's reel: being made…", ready: "Today's reel: ready, post it", posted: "Today's reel: posted ✓", failed: "Today's reel: failed, retry it", choose: "Today's reel: choose a pattern" }[sr.todayState] : "Paused"}
                    </div>
                  </div>
                  <form action={makeNextDay.bind(null, sr.id)}>
                    <button className="btn-ghost text-xs" title="Make the next day's reel right now">Make next day</button>
                  </form>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="mb-3 flex items-center justify-between">
          <div className="font-semibold">Made today ({todays.length})</div>
          <Link href="/jee/reels" className="text-xs text-violet-300 hover:underline">All reels →</Link>
        </div>
        {todays.length === 0 ? (
          <div className="text-sm text-zinc-500">Nothing yet today.</div>
        ) : (
          <div className="grid grid-cols-5 gap-3">{todays.map((r) => <ReelCard key={r.v.id} r={r} />)}</div>
        )}
      </section>
    </div>
  );
}
