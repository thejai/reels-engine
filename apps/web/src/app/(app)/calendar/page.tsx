import { FORMATS } from "@reels/ai/formats";
import { db, schema as t } from "@reels/db";
import { and, asc, eq, gte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { NoAccount } from "@/components/Insights";
import { analyticsAccount, DAY, istDay, reels, titleOf } from "@/lib/analytics";
import { requireUser } from "@/lib/auth";
import { fmtDay, fmtNum } from "@/lib/format";
import { coming } from "@/lib/insights";

export const dynamic = "force-dynamic";

const clock = (d: Date) => d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
const STATE = { review: "Waiting for your approval", approved: "Approved", publishing: "Being posted", failed: "Could not be posted" } as const;
const TONE = { review: "border-amber-400/60", approved: "border-emerald-400/60", publishing: "border-violet-400/60", failed: "border-red-400/60" } as const;

async function setDayFormat(fd: FormData) {
  "use server";
  await requireUser();
  const v = String(fd.get("format"));
  await db.update(t.contentPlan).set({ format: v === "default" ? null : (v as never) }).where(eq(t.contentPlan.id, String(fd.get("id"))));
  revalidatePath("/calendar");
}

export default async function Calendar({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { account } = await analyticsAccount();
  if (!account) return <NoAccount title="Calendar" />;
  const week = Math.max(-52, Math.min(8, Math.trunc(Number((await searchParams).week)) || 0));
  const today = istDay(Date.now());
  // three weeks from Monday: last week, this week, next week
  const monday = Date.parse(today) - ((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7) * DAY;
  const days = Array.from({ length: 21 }, (_, i) => new Date(monday + ((week - 1) * 7 + i) * DAY).toISOString().slice(0, 10));
  const [posted, next, series, plan] = await Promise.all([
    reels(account.id),
    coming(),
    db.select({ id: t.jeeSeries.id, name: t.jeeSeries.name, color: t.jeeSeries.color }).from(t.jeeSeries),
    // topics planned by hand for the other video formats
    db.select().from(t.contentPlan).where(and(eq(t.contentPlan.accountId, account.id), gte(t.contentPlan.scheduledFor, today))).orderBy(asc(t.contentPlan.scheduledFor)),
  ]);
  const color = (id: string | null) => series.find((s) => s.id === id)?.color ?? "#71717a";
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="h1">Calendar</h1>
          <p className="muted mt-1">What was posted, and what goes out next. A reel is only posted after you approve it; without that it moves on.</p>
        </div>
        <nav className="flex gap-2" aria-label="Weeks">
          <Link className="btn-ghost" href={`/calendar?week=${week - 1}`}>← Earlier</Link>
          {week !== 0 && <Link className="btn-ghost" href="/calendar">Today</Link>}
          <Link className="btn-ghost" href={`/calendar?week=${week + 1}`}>Later →</Link>
        </nav>
      </div>
      <div className="overflow-x-auto">
        <div className="grid min-w-[980px] grid-cols-7 gap-2">
          {days.map((d) => {
            const done = posted.filter((r) => istDay(r.at) === d).sort((a, b) => +a.at - +b.at), todo = next.filter((r) => r.day === d);
            return (
              <div key={d} className={`min-h-36 space-y-2 rounded-2xl border p-2.5 ${d === today ? "border-violet-400/60 bg-violet-500/10" : "border-white/[0.07] bg-white/[0.02]"}`}>
                <div className={`text-xs ${d === today ? "font-semibold text-white" : "text-zinc-400"}`}>{fmtDay(d)}{d === today && " · Today"}</div>
                {done.map((r) => (
                  <Link key={r.id} href={`/analytics?range=all&reel=${r.id}#growth`} className="block rounded-lg bg-white/[0.05] p-2 text-xs hover:bg-white/[0.09]">
                    <div className="flex items-center gap-1.5 text-zinc-400"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color(r.seriesId) }} />Posted {clock(r.at)}</div>
                    <div className="mt-1 line-clamp-2">{titleOf(r.caption)}</div>
                    {r.m.views !== undefined && <div className="mt-1 text-zinc-400">{fmtNum(r.m.views)} views</div>}
                  </Link>
                ))}
                {todo.map((r) => (
                  <Link key={r.videoId} href="/jee/autopilot" className={`block rounded-lg border-l-2 bg-white/[0.03] p-2 text-xs hover:bg-white/[0.07] ${TONE[r.status]}`}>
                    <div className="flex items-center gap-1.5 text-zinc-400"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color(r.seriesId) }} />{r.at ? clock(r.at) : "Best time"}</div>
                    <div className="mt-1 line-clamp-2">{r.title}</div>
                    <div className="mt-1 text-zinc-400">{r.made || r.status !== "review" ? STATE[r.status] : "Being made"}</div>
                  </Link>
                ))}
              </div>
            );
          })}
        </div>
      </div>
      {next.some((r) => !r.day) && <p className="muted">{next.filter((r) => !r.day).length} reels have no posting time. Set one on the <Link href="/jee/autopilot" className="underline">Daily autopilot</Link> page.</p>}
      {plan.length > 0 && (
        <section className="panel">
          <h2 className="mb-3 font-semibold">Planned topics for other formats</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {plan.map((p) => (
              <div key={p.id} className="card space-y-2 !p-3">
                <div className="text-xs text-zinc-400">{fmtDay(p.scheduledFor)} · {p.status}</div>
                <div className="text-sm font-semibold">{p.topic}</div>
                <form action={setDayFormat} className="flex gap-2">
                  <input type="hidden" name="id" value={p.id} />
                  <select name="format" aria-label="Format" defaultValue={p.format ?? "default"} className="input !py-1 text-xs">
                    <option value="default">Account default</option>
                    {FORMATS.map((f) => <option key={f.id} value={f.id}>{f.name}{f.status !== "ready" ? " (soon)" : ""}</option>)}
                  </select>
                  <button className="text-xs text-violet-300">Save</button>
                </form>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
