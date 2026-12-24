import { db, schema as t } from "@reels/db";
import { FORMATS } from "@reels/ai/formats";
import { and, asc, desc, eq, gte } from "drizzle-orm";
import Link from "next/link";
import { Spark, TrendChart } from "@/components/Charts";
import { currentAccount } from "@/lib/account";
import { fmtDate, fmtDay, fmtInr, fmtNum } from "@/lib/format";
import { accountSnapshots, postsWithMetrics } from "@/lib/queries";

const fmtName = (id: string | null) => FORMATS.find((f) => f.id === id)?.name ?? id ?? "—";
const preview = (id: string | null) => FORMATS.find((f) => f.id === id)?.preview ?? "/formats/3d-cartoon-story.jpg";

function Delta({ now, prev }: { now: number; prev: number }) {
  if (!prev) return null;
  const d = ((now - prev) / prev) * 100;
  return <span className={`text-xs font-semibold ${d >= 0 ? "text-green-400" : "text-red-400"}`}>{d >= 0 ? "▲" : "▼"} {Math.abs(d).toFixed(1)}%</span>;
}

export default async function Overview() {
  const { account } = await currentAccount();
  if (!account)
    return (
      <div className="card max-w-lg space-y-3">
        <div className="h1">Welcome 👋</div>
        <p className="muted">Connect your first Instagram account to start.</p>
        <Link className="btn w-fit" href="/accounts">Connect account</Link>
      </div>
    );
  const [snaps, posts] = await Promise.all([accountSnapshots(account.id), postsWithMetrics(account.id)]);
  const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  const upcoming = await db.select().from(t.contentPlan).where(and(eq(t.contentPlan.accountId, account.id), gte(t.contentPlan.scheduledFor, today))).orderBy(asc(t.contentPlan.scheduledFor)).limit(7);
  const latestVideo = (
    await db.select({ v: t.videos, p: t.contentPlan }).from(t.videos).innerJoin(t.contentPlan, eq(t.contentPlan.id, t.videos.planId)).where(eq(t.contentPlan.accountId, account.id)).orderBy(desc(t.videos.createdAt)).limit(1)
  )[0];

  const followers = snaps.map((s) => s.metrics.followers ?? 0);
  const reach = snaps.map((s) => s.metrics.reach ?? 0);
  const last7 = (a: number[]) => a.slice(-7).reduce((x, y) => x + y, 0);
  const prev7 = (a: number[]) => a.slice(-14, -7).reduce((x, y) => x + y, 0);
  const views = posts.reduce((s, p) => s + (p.m.views ?? 0), 0);
  const engaged = posts.reduce((s, p) => s + (p.m.likes ?? 0) + (p.m.comments ?? 0) + (p.m.shares ?? 0) + (p.m.saves ?? 0), 0);
  const reachSum = posts.reduce((s, p) => s + (p.m.reach ?? 0), 0);
  const revenue = posts.reduce((s, p) => s + p.revenuePaise, 0);
  const clicks = posts.reduce((s, p) => s + p.clicks, 0);
  const top = [...posts].sort((a, b) => (b.m.views ?? 0) - (a.m.views ?? 0)).slice(0, 4);

  // best format by avg views
  const byFmt = new Map<string, number[]>();
  for (const p of posts) byFmt.set(p.format ?? "?", [...(byFmt.get(p.format ?? "?") ?? []), p.m.views ?? 0]);
  const avg = [...byFmt.entries()].map(([f, v]) => ({ f, a: v.reduce((x, y) => x + y, 0) / v.length })).sort((a, b) => b.a - a.a);
  const best = avg[0];
  const rest = avg.slice(1).reduce((s, x) => s + x.a, 0) / Math.max(1, avg.length - 1);

  const kpis = [
    { k: "Followers", v: fmtNum(account.followersCount), spark: followers.slice(-14), d: <Delta now={followers.at(-1) ?? 0} prev={followers.at(-8) ?? 0} /> },
    { k: "Reach (7 days)", v: fmtNum(last7(reach)), spark: reach.slice(-14), d: <Delta now={last7(reach)} prev={prev7(reach)} />, color: "#facc15" },
    { k: "Engagement rate", v: `${((engaged / Math.max(reachSum, 1)) * 100).toFixed(1)}%`, spark: posts.map((p) => ((p.m.likes ?? 0) + (p.m.shares ?? 0)) / Math.max(p.m.reach ?? 1, 1)).reverse(), color: "#4ade80" },
    { k: "Revenue from reels", v: fmtInr(revenue), spark: posts.map((p) => p.revenuePaise).reverse(), color: "#a78bfa", sub: `${fmtNum(clicks)} link clicks` },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <div className="muted">{fmtDay(new Date())}</div>
          <h1 className="h1">@{account.username}</h1>
        </div>
        <Link href="/studio" className="btn">✦ Generate today&apos;s reel</Link>
      </div>

      <div className="grid grid-cols-4 gap-4">
        {kpis.map((x) => (
          <div key={x.k} className="card space-y-1">
            <div className="flex items-center justify-between"><span className="muted">{x.k}</span>{x.d}</div>
            <div className="text-3xl font-bold tracking-tight">{x.v}</div>
            {x.sub && <div className="text-xs text-zinc-500">{x.sub}</div>}
            <Spark data={x.spark} color={x.color} />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="card col-span-2">
          <div className="mb-2 flex items-center justify-between"><span className="font-semibold">Follower growth</span><span className="muted">30 days</span></div>
          <TrendChart data={snaps.map((s) => ({ day: fmtDate(s.capturedAt), followers: s.metrics.followers ?? 0 }))} dataKey="followers" height={260} />
        </div>
        <div className="space-y-4">
          <div className="card space-y-2">
            <div className="font-semibold">Today&apos;s reel</div>
            {latestVideo ? (
              <div className="flex gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preview(latestVideo.v.format)} alt="" className="h-28 w-16 rounded-lg object-cover" />
                <div className="min-w-0 space-y-1">
                  <div className="truncate text-sm font-semibold">{latestVideo.p.topic}</div>
                  <div className="text-xs text-zinc-400">{fmtName(latestVideo.v.format)}</div>
                  <div className={`text-xs ${latestVideo.v.renderStatus === "done" ? "text-green-400" : latestVideo.v.renderStatus === "failed" ? "text-red-400" : "text-orange-300"}`}>● {latestVideo.v.stage ?? latestVideo.v.renderStatus}</div>
                  <Link href="/studio" className="text-xs text-orange-400">Open Studio →</Link>
                </div>
              </div>
            ) : (
              <p className="muted">Nothing generated yet.</p>
            )}
          </div>
          {best && (
            <div className="card space-y-1 border-orange-500/30 bg-orange-500/5">
              <div className="text-xs uppercase tracking-wide text-orange-300">What&apos;s working</div>
              <div className="font-semibold">{fmtName(best.f)}</div>
              <div className="muted">{rest ? `${(best.a / rest).toFixed(1)}× the views of your other formats` : "your top format"}</div>
              <Link href="/working" className="text-xs text-orange-400">See breakdown →</Link>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="mb-3 flex items-center justify-between"><span className="font-semibold">Top reels</span><Link href="/gallery" className="text-xs text-orange-400">Gallery →</Link></div>
        <div className="grid grid-cols-4 gap-4">
          {top.map((p) => (
            <a key={p.id} href={p.permalink ?? "#"} target="_blank" className="group flex gap-3 rounded-xl p-2 hover:bg-zinc-800/60">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview(p.format)} alt="" className="h-28 w-16 rounded-lg object-cover" />
              <div className="min-w-0 space-y-1 text-xs">
                <div className="line-clamp-2 text-sm font-semibold">{p.caption}</div>
                <div className="text-zinc-400">▶ {fmtNum(p.m.views ?? 0)} · ↗ {fmtNum(p.m.shares ?? 0)}</div>
                <div className="text-zinc-400">⏱ {p.m.avg_watch_s ?? "—"}s avg watch</div>
                <div className="text-green-400">{fmtInr(p.revenuePaise)}</div>
              </div>
            </a>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="mb-3 flex items-center justify-between"><span className="font-semibold">Next 7 days</span><Link href="/calendar" className="text-xs text-orange-400">Calendar →</Link></div>
        <div className="grid grid-cols-7 gap-3">
          {upcoming.map((p) => (
            <div key={p.id} className="rounded-xl border border-zinc-800 p-3">
              <div className="text-xs text-zinc-500">{fmtDay(p.scheduledFor)}</div>
              <div className="mt-1 line-clamp-2 text-sm font-medium">{p.topic}</div>
              <div className="mt-1 text-[10px] uppercase text-zinc-500">{p.status}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
