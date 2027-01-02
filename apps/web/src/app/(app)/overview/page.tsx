import { db, schema as t } from "@reels/db";
import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { NoAccount } from "@/components/Insights";
import { change, full, num, pct, Tile } from "@/components/Tile";
import { analyticsAccount, engagement, filterReels, followerDays, istDay, reels, sortReels, titleOf, total } from "@/lib/analytics";
import { fmtDay } from "@/lib/format";
import { coming, ENOUGH, group, heldUp, timeOfDay, versusUsual } from "@/lib/insights";

export const dynamic = "force-dynamic";

const clock = (d: Date) => d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });

export default async function Overview() {
  const { account, posting, note } = await analyticsAccount();
  if (!account) return <NoAccount title="Overview" />;
  const [all, days, next, value, series, [auto]] = await Promise.all([
    reels(account.id),
    followerDays(account.id),
    coming(),
    versusUsual(account.id),
    db.select().from(t.jeeSeries).orderBy(asc(t.jeeSeries.createdAt)),
    db.select().from(t.autopilot).where(eq(t.autopilot.id, 1)),
  ]);
  const late = await heldUp();
  const { now: week, before, from } = filterReels(all, { range: "7" });
  const vs = (k: "views" | "reach") => (before?.length ? change(total(week, k), total(before, k)) : null);
  const last = days.at(-1), start = days.filter((d) => d.day < istDay(from!)).at(-1) ?? days[0];
  const gained = last && start && last !== start ? last.followers - start.followers : null;
  const top = sortReels(filterReels(all, { range: "30" }).now, { sort: "views" }).slice(0, 4);
  const today = istDay(Date.now());
  const out = all.filter((r) => istDay(r.at) === today).reverse(), due = next.filter((r) => r.day === today);
  const wait = next.filter((r) => r.status === "review" && r.made).length, broken = next.filter((r) => r.status === "failed").length;
  const best = [group(all, value, (r) => timeOfDay(r.at)), group(all, value, (r) => series.find((s) => s.id === r.seriesId)?.name ?? null)]
    .map((g) => g.filter((x) => x.n >= ENOUGH && x.versus !== null))
    .flatMap((g) => (g.length > 1 && g[0]!.versus! >= 1.15 ? [g[0]!] : []));
  const todo: [string, string, string][] = [
    ...(!posting ? [["Instagram is not connected for posting", "/accounts", "Connect"] as [string, string, string]] : []),
    ...(!auto?.enabled ? [["The autopilot is off, so no reels are made or posted", "/jee/autopilot", "Turn on"] as [string, string, string]] : []),
    ...late.map((x) => [`${x.name}: Day ${x.day} was missed or is late. Approve it and it goes out next; the days after it wait`, "/jee/autopilot", "Approve"] as [string, string, string]),
    ...(wait ? [[`${wait} reel${wait === 1 ? " waits" : "s wait"} for your approval`, "/jee/autopilot", "Approve"] as [string, string, string]] : []),
    ...(broken ? [[`${broken} reel${broken === 1 ? "" : "s"} could not be posted; tried again by itself tomorrow`, "/jee/autopilot", "Look"] as [string, string, string]] : []),
    ...(auto?.note ? [[auto.note, "/jee/autopilot", "Look"] as [string, string, string]] : []),
    ...(note ? [[note, "/accounts", "Fix"] as [string, string, string]] : []),
  ];
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="h1">@{account.username}</h1>
        <p className="muted mt-1">{fmtDay(new Date())}</p>
      </div>

      <section className="panel">
        <h2 className="mb-3 font-semibold">For you to do</h2>
        {todo.length ? (
          <ul className="space-y-2 text-sm">
            {todo.map(([text, href, label]) => (
              <li key={text} className="flex items-center justify-between gap-4 rounded-xl border border-amber-400/30 bg-amber-500/[0.07] px-3 py-2">
                <span>{text}</span>
                <Link href={href} className="shrink-0 font-semibold text-amber-200 hover:text-white">{label} →</Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Nothing. Everything is running.</p>
        )}
      </section>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="Followers" value={full(last?.followers ?? account.followersCount)} sub={gained === null ? "change shows after a day" : `${gained >= 0 ? "+" : "−"}${full(Math.abs(gained))} in 7 days`} />
        <Tile label="Views, last 7 days" value={num(total(week, "views"))} change={vs("views")} sub={vs("views") === null ? `${week.length} reels` : "vs 7 days before"} />
        <Tile label="Reach, last 7 days" value={num(total(week, "reach"))} change={vs("reach")} sub={vs("reach") === null ? "" : "vs 7 days before"} />
        <Tile label="Engagement, last 7 days" value={pct(engagement(week))} sub="of people reached" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel">
          <div className="mb-3 flex justify-between"><h2 className="font-semibold">Today</h2><Link href="/calendar" className="text-xs text-violet-300">Calendar →</Link></div>
          {out.length + due.length === 0 && <p className="muted">No reel is planned for today.</p>}
          <ul className="space-y-2 text-sm">
            {out.map((r) => <li key={r.id} className="flex justify-between gap-4"><span className="min-w-0 truncate">{titleOf(r.caption)}</span><span className="shrink-0 text-xs text-emerald-300">✓ Posted {clock(r.at)}</span></li>)}
            {due.map((r) => (
              <li key={r.videoId} className="flex justify-between gap-4">
                <span className="min-w-0 truncate">{r.title}</span>
                <span className={`shrink-0 text-xs ${r.status === "review" && r.made ? "text-amber-200" : "text-zinc-400"}`}>{r.at ? clock(r.at) : "Best time"} · {r.status === "approved" ? "approved" : r.status === "publishing" ? "being posted" : r.status === "failed" ? "failed" : r.made ? "approve it" : "being made"}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="panel">
          <div className="mb-3 flex justify-between"><h2 className="font-semibold">What&apos;s working</h2><Link href="/working" className="text-xs text-violet-300">All →</Link></div>
          {best.length ? (
            <ul className="space-y-2 text-sm">{best.map((g) => <li key={g.name}><b>{g.name}</b> <span className="text-zinc-400">{g.versus!.toFixed(1)}× the usual, from {g.n} reels</span></li>)}</ul>
          ) : (
            <p className="muted">{value.size < 8 ? "The bot is still collecting numbers. It takes about two weeks of daily posting." : "No time or series is clearly ahead right now."}</p>
          )}
        </section>
      </div>

      <section className="panel">
        <div className="mb-3 flex justify-between"><h2 className="font-semibold">Top reels, last 30 days</h2><Link href="/analytics?sort=views" className="text-xs text-violet-300">All numbers →</Link></div>
        {top.length === 0 && <p className="muted">No reels posted yet.</p>}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {top.map((r) => (
            <Link key={r.id} href={`/analytics?range=all&reel=${r.id}#growth`} className="flex gap-3 rounded-xl p-2 hover:bg-white/[0.05]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {r.videoId && <img src={`/api/thumb/${r.videoId}`} alt="" className="h-28 w-16 shrink-0 rounded-lg object-cover" />}
              <div className="min-w-0 space-y-1 text-xs text-zinc-400">
                <div className="line-clamp-3 text-sm font-semibold text-zinc-100">{titleOf(r.caption)}</div>
                <div>{num(r.m.views)} views</div>
                <div>{num(r.m.likes)} likes · {num(r.m.shares)} shares</div>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
