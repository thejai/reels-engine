import { heldUp } from "@/lib/insights";
import { db, schema as t } from "@reels/db";
import { compare, istDate } from "@reels/db/besttime";
import { reelResults } from "@reels/db/results";
import { nextSlots } from "@reels/db/slots";
import { and, asc, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import Link from "next/link";
import { DeleteReels } from "@/components/jee/DeleteReels";
import { rupees } from "@/lib/cost";
import { istDateTime } from "@/lib/jee";
import { LiveRefresh } from "../../library/LiveRefresh";
import { retryGen2 } from "../new/actions";
import { approveReel, rejectReel, saveAutopilot, setAutopilot, unapproveReel } from "./actions";

export const dynamic = "force-dynamic";

const MAX_TIMES = 8;
type Week = { n: number; views: number | null; reach: number | null; likes: number | null };
const num = (x: number | null | undefined) => (x == null ? "–" : x.toLocaleString("en-IN"));

export default async function Autopilot() {
  const [saved] = await db.select().from(t.autopilot).where(eq(t.autopilot.id, 1));
  const s = saved ?? { enabled: false, makeAt: "06:00", perDay: 3, style: "classic" as const, maxCostInr: 30, englishPerDay: 1, postTimes: [] as string[], postMode: "auto" as const, daysAhead: 3, insightsNote: null, accountId: null, note: null };
  const auto = s.postMode !== "fixed";
  const [jee] = await db.select({ handle: t.jeeSettings.handle }).from(t.jeeSettings).where(eq(t.jeeSettings.id, 1));
  const handle = (jee?.handle ?? "@crackjeemains.in").replace(/^@/, "");
  const accounts = await db.select({ id: t.igAccounts.id, username: t.igAccounts.username, linked: isNotNull(t.igAccounts.accessTokenEnc), status: t.igAccounts.status, expires: t.igAccounts.tokenExpiresAt }).from(t.igAccounts).orderBy(asc(t.igAccounts.username));
  const linked = accounts.filter((a) => a.linked && a.status === "active");
  const account = s.accountId ? linked.find((a) => a.id === s.accountId) : linked.find((a) => a.username.toLowerCase() === handle.toLowerCase());
  const daysLeft = account?.expires ? Math.floor((account.expires.getTime() - Date.now()) / 86_400_000) : null;

  const rows = await db
    .select({ q: t.postQueue, v: { id: t.videos.id, caption: t.videos.caption, igCaption: t.videos.igCaption, renderStatus: t.videos.renderStatus, stage: t.videos.stage, progress: t.videos.progress, error: t.videos.error, localPath: t.videos.localPath, durationS: t.videos.durationS, costPaise: t.videos.costPaise, updatedAt: t.videos.updatedAt, brief: t.videos.brief } })
    .from(t.postQueue)
    .innerJoin(t.videos, eq(t.videos.id, t.postQueue.videoId))
    .where(inArray(t.postQueue.status, ["review", "approved", "publishing", "failed"]))
    .orderBy(asc(t.postQueue.approvedAt), asc(t.postQueue.createdAt));
  // the order they are posted in: oldest day first, within a day series 1, 2, 3; Day 2 never before Day 1
  const series = await db.select().from(t.jeeSeries).where(eq(t.jeeSeries.autopilot, true)).orderBy(asc(t.jeeSeries.createdAt));
  const episodes = series.length ? await db.select().from(t.jeeEpisodes).where(inArray(t.jeeEpisodes.seriesId, series.map((x) => x.id))) : [];
  const episodeOf = (id: string) => episodes.find((e) => e.videoId === id);
  const place = (r: (typeof rows)[number]) => {
    const at = r.q.batch ?? new Date((r.q.approvedAt ?? r.q.createdAt).getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
    const i = series.findIndex((x) => x.id === episodeOf(r.v.id)?.seriesId);
    return `${at} ${String(i < 0 ? 999 : i).padStart(3, "0")} ${(r.q.approvedAt ?? r.q.createdAt).toISOString()}`;
  };
  rows.sort((a, b) => place(a).localeCompare(place(b)));
  const posted = await db
    .select({ q: t.postQueue, caption: t.videos.caption })
    .from(t.postQueue)
    .innerJoin(t.videos, eq(t.videos.id, t.postQueue.videoId))
    .where(eq(t.postQueue.status, "posted"))
    .orderBy(desc(t.postQueue.postedAt))
    .limit(12);
  const skipped = await db
    .select({ id: t.videos.id, caption: t.videos.caption, why: t.postQueue.error })
    .from(t.postQueue)
    .innerJoin(t.videos, eq(t.videos.id, t.postQueue.videoId))
    .where(and(eq(t.postQueue.status, "skipped"), gte(t.postQueue.createdAt, sql`now() - interval '3 days'`)))
    .orderBy(desc(t.postQueue.createdAt));
  const usedSlots = await db.select({ slot: t.postQueue.slot }).from(t.postQueue).where(gte(t.postQueue.slot, sql`now() - interval '2 days'`));
  const [cost] = await db.select({ avg: sql<number | null>`avg(${t.videos.costPaise})::int` }).from(t.videos).where(sql`${t.videos.brief}->>'auto' = 'true' and ${t.videos.createdAt} > now() - interval '14 days' and ${t.videos.renderStatus} = 'done' and ${t.videos.costPaise} > 0`);

  const late = await heldUp();
  const live = series.filter((x) => x.active).length;
  const perDay = Math.max(live, s.perDay);
  const review = rows.filter((r) => r.q.status === "review" && r.v.renderStatus === "done");
  const making = rows.filter((r) => r.q.status === "review" && !["done", "failed"].includes(r.v.renderStatus));
  const broken = rows.filter((r) => r.q.status === "review" && r.v.renderStatus === "failed" && r.v.stage !== "Cancelled");
  const approved = rows.filter((r) => r.q.status === "approved");
  const sending = rows.filter((r) => r.q.status === "publishing");
  const failed = rows.filter((r) => r.q.status === "failed");
  // the best times chosen so far, today and tomorrow
  const times = auto ? await db.select().from(t.postPlan).where(gte(t.postPlan.date, istDate(Date.now()))).orderBy(asc(t.postPlan.at)) : [];
  const results = auto && account ? compare(await reelResults(account.id)) : [];
  const [reach] = auto && account ? (await db.execute(sql`
    with r as (select p.published_at as at, (select s.metrics from metric_snapshots s where s.post_id = p.id order by s.captured_at desc limit 1) as m from posts p where p.account_id = ${account.id} and p.ig_media_id not like 'seed%' and p.published_at > now() - interval '14 days')
    select at > now() - interval '7 days' as fresh, count(*)::int as n, avg((m->>'views')::float)::int as views, avg((m->>'reach')::float)::int as reach, avg((m->>'likes')::float)::int as likes from r where m is not null group by 1 order by 1 desc`)).rows.reduce<[{ now?: Week; before?: Week }]>((a, x) => ((a[0][x.fresh ? "now" : "before"] = x as Week), a), [{}]) : [null];
  const planOf = new Map<string, number>();
  const bestTime = (id: string) => {
    const sid = series.find((x) => x.active && x.id === episodeOf(id)?.seriesId)?.id;
    const mine = times.filter((x) => !x.done && x.at && (sid ? x.key === sid : x.key.startsWith("single-")));
    const i = planOf.get(sid ?? "single") ?? 0;
    planOf.set(sid ?? "single", i + 1);
    return mine[i]?.at ?? undefined;
  };
  const slots = nextSlots(s.postTimes, approved.length, usedSlots.map((x) => x.slot!));
  const going = new Set(sending.map((r) => r.v.id));
  let n = 0;
  const plan = approved.map((r) => {
    const e = episodeOf(r.v.id);
    const before = e && episodes.filter((b) => b.seriesId === e.seriesId && b.day < e.day && !b.postedAt && !going.has(b.videoId ?? "")).sort((a, b) => a.day - b.day)[0];
    if (before) return { slot: undefined, waitsFor: before.day };
    going.add(r.v.id);
    return { slot: auto ? bestTime(r.v.id) : slots[n++], waitsFor: null };
  });
  const when = (d: Date | undefined) => (!d ? "" : d.getTime() <= Date.now() ? "Posting in a moment" : istDateTime(d));

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <LiveRefresh active={making.length > 0 || sending.length > 0} />
      <div className="flex items-end justify-between gap-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Daily autopilot</h1>
          <p className="mt-2 max-w-2xl text-zinc-400">
            {perDay} new reel{perDay === 1 ? "" : "s"} every day from {s.makeAt}{live ? `: one for each of your ${live} series${perDay > live ? `, and ${perDay - live} single` : ""}` : ""}. You approve, and they go to Instagram at {auto ? "the best time for each reel" : "your fixed times"}. {s.daysAhead > 1 ? `Reels for ${s.daysAhead} days are kept ready. ` : ""} Nothing is posted without your approval.
          </p>
        </div>
        <form action={setAutopilot.bind(null, !s.enabled)}>
          <button className={s.enabled ? "btn-ghost px-5 py-2.5" : "btn px-5 py-2.5"}>{s.enabled ? "Turn off" : "Turn on"}</button>
        </form>
      </div>

      <div className="space-y-2 text-sm">
        <div className={`rounded-2xl border p-3 ${s.enabled ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-100" : "border-white/10 bg-white/[0.03] text-zinc-300"}`}>
          {s.enabled ? "Autopilot is on." : "Autopilot is off: no reels are made and nothing is posted."}
          {cost?.avg ? ` ${perDay} reel${perDay === 1 ? " costs" : "s cost"} about ${rupees(cost.avg * perDay)} a day (average of the last two weeks).` : ""} One reel never costs more than ₹{s.maxCostInr}.
        </div>
        {!account ? (
          <div role="alert" className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-3 text-amber-100">
            Instagram is not connected{linked.length ? ` for @${handle}` : ""}. Reels are still made, and approved ones wait. <Link href="/accounts" className="underline">Connect the account</Link>
            {linked.length ? " or choose another one below." : "."}
          </div>
        ) : daysLeft !== null && daysLeft < 7 ? (
          <div role="alert" className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-3 text-amber-100">
            The Instagram login of @{account.username} {daysLeft < 0 ? "has expired" : `expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`}. <Link href="/accounts" className="underline">Connect it again</Link>.
          </div>
        ) : null}
        {!auto && s.postTimes.length === 0 && (
          <div role="alert" className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-3 text-amber-100">No posting times are set, so nothing is posted. Add your times in the settings below.</div>
        )}
        {s.enabled && s.note && <div role="alert" className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-3 text-amber-100">{s.note}</div>}
      </div>

      {late.map((x) => (
        <div key={x.videoId} role="alert" className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-100">
          {x.name}: Day {x.day} was missed or is late because it is not approved. Approve it and it goes out at the next time; the days after it wait, so the series stays in order.
        </div>
      ))}

      {failed.length > 0 && (
        <section className="panel space-y-3">
          <h2 className="font-semibold text-red-300">Could not be posted ({failed.length})</h2>
          <p className="text-sm text-zinc-400">{s.enabled ? "Tried again by itself tomorrow. Later days of the same series wait for it." : "Tried again by itself when the autopilot is on."}</p>
          {failed.map(({ q, v }) => (
            <div key={q.id} className="flex items-center gap-4 rounded-2xl border border-red-400/30 p-3 text-sm">
              <div className="min-w-0 flex-1">
                <Link href={`/library/${v.id}`} className="font-semibold hover:underline">{v.caption}</Link>
                <div className="text-xs text-red-200/80">{q.error}</div>
              </div>
              <form action={approveReel.bind(null, v.id)}>
                <button className="btn text-xs">Post at the next time</button>
              </form>
              <form action={rejectReel.bind(null, v.id)}>
                <button className="btn-ghost text-xs">Drop</button>
              </form>
            </div>
          ))}
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold">Waiting for your approval ({review.length})</h2>
        {review.length === 0 ? (
          <div className="panel text-sm text-zinc-500">Nothing to approve right now.</div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {review.map(({ q, v }) => (
              <form key={q.id} action={approveReel.bind(null, v.id)} className="panel flex flex-col gap-3 !p-3">
                <video src={`/api/media/${v.localPath}?v=${v.id}&t=${v.updatedAt.getTime()}`} poster={`/api/thumb/${v.id}`} preload="none" controls playsInline className="aspect-[9/16] w-full rounded-xl bg-black" />
                <Link href={`/library/${v.id}`} className="line-clamp-2 text-sm font-semibold hover:underline">{v.caption}</Link>
                <div className="text-xs text-zinc-500">
                  {[v.durationS ? `${Math.round(v.durationS)} s` : "", (v.brief as { lang?: string }).lang === "en" ? "English" : "Hinglish", rupees(v.costPaise)].filter(Boolean).join(" · ")}
                </div>
                <label className="block flex-1">
                  <span className="label">Instagram caption</span>
                  <textarea name="caption" defaultValue={v.igCaption ?? ""} maxLength={2200} rows={7} className="input resize-y text-xs" />
                </label>
                <div className="flex gap-2">
                  <button className="btn flex-1 justify-center">Approve</button>
                  <button formAction={rejectReel.bind(null, v.id)} className="btn-ghost">Reject</button>
                  <DeleteReels ids={[v.id]} className="btn-ghost text-red-200" />
                </div>
              </form>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel space-y-2">
          <h2 className="font-semibold">Approved, waiting for their time ({approved.length + sending.length})</h2>
          {approved.length + sending.length === 0 && <div className="text-sm text-zinc-500">No approved reels yet.</div>}
          {sending.map(({ q, v }) => (
            <div key={q.id} className="flex items-center justify-between gap-3 text-sm">
              <Link href={`/library/${v.id}`} className="min-w-0 truncate hover:underline">{v.caption}</Link>
              <span className="shrink-0 text-xs text-violet-300" title={q.error ?? ""}>{q.error ? "Trying again…" : "Posting now…"}</span>
            </div>
          ))}
          {approved.map(({ q, v }, i) => (
            <div key={q.id} className="flex items-center justify-between gap-3 text-sm">
              <Link href={`/library/${v.id}`} className="min-w-0 flex-1 truncate hover:underline">{v.caption}</Link>
              <span className="shrink-0 text-xs text-zinc-300" title={q.error ?? ""}>{q.error ? "Missed before · " : ""}{!s.enabled ? "Autopilot is off" : !auto && !s.postTimes.length ? "No posting time set" : !account ? "Waiting for Instagram" : v.renderStatus !== "done" ? "Not ready" : plan[i]!.waitsFor ? `Waits for Day ${plan[i]!.waitsFor}` : plan[i]!.slot || !auto ? when(plan[i]!.slot) : "Best time is chosen a day before"}</span>
              <form action={unapproveReel.bind(null, v.id)}>
                <button className="text-xs text-zinc-400 hover:underline">Take back</button>
              </form>
            </div>
          ))}
        </section>

        <section className="panel space-y-2">
          <h2 className="font-semibold">Being made ({making.length})</h2>
          {making.length + broken.length === 0 && <div className="text-sm text-zinc-500">Nothing is being made.</div>}
          {making.map(({ q, v }) => (
            <div key={q.id} className="flex items-center justify-between gap-3 text-sm">
              <Link href={`/library/${v.id}`} className="min-w-0 truncate hover:underline">{v.caption}</Link>
              <span className={`shrink-0 text-xs ${v.renderStatus === "storyboard" ? "text-amber-200" : "text-zinc-400"}`}>{v.renderStatus === "storyboard" ? "Choose a pattern" : `${v.stage} · ${Math.round(v.progress * 100)}%`}</span>
            </div>
          ))}
          {broken.map(({ q, v }) => (
            <div key={q.id} className="flex items-center justify-between gap-3 text-sm">
              <Link href={`/library/${v.id}`} className="min-w-0 flex-1 truncate hover:underline">{v.caption}</Link>
              <span className="shrink-0 text-xs text-red-300" title={v.error ?? ""}>{v.stage}</span>
              <form action={retryGen2.bind(null, v.id)}>
                <button className="text-xs text-zinc-400 hover:underline">Try again</button>
              </form>
            </div>
          ))}
          {skipped.map((x) => (
            <div key={x.id} className="flex items-center justify-between gap-3 text-sm">
              <Link href={`/library/${x.id}`} className="min-w-0 truncate hover:underline">{x.caption}</Link>
              <span className="shrink-0 text-xs text-amber-200" title={x.why ?? ""}>Skipped: answer in doubt</span>
            </div>
          ))}
        </section>
      </div>

      {auto && (
        <section className="panel space-y-3 text-sm">
          <h2 className="font-semibold">Best posting times</h2>
          <p className="text-zinc-400">
            {results.length < 6 ? `Learning: ${results.length} of your reels have numbers so far. Until there are more, general evening-first times are used.` : `Learned from ${results.length} of your reels: views, reach and likes, compared with the reels around them.`}
          </p>
          {s.insightsNote && <div role="alert" className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-3 text-amber-100">{s.insightsNote}</div>}
          {times.filter((x) => x.at).length === 0 && <div className="text-zinc-500">{!s.enabled ? "Turn the autopilot on to get today's times." : !account ? "Connect Instagram to get today's times." : "Today's times appear in a moment."}</div>}
          {times.filter((x) => x.at).map((x) => (
            <div key={`${x.date} ${x.key}`} className="flex flex-wrap items-baseline justify-between gap-x-4">
              <span>
                {series.find((y) => y.id === x.key)?.name ?? "Single reel"} <span className="text-xs text-zinc-500">{x.why}</span>
              </span>
              <span className="text-xs text-zinc-300">{x.done ? "Posted · " : ""}{istDateTime(x.at!)}</span>
            </div>
          ))}
          {(reach?.now || reach?.before) && (
            <table className="w-full text-left text-xs">
              <thead className="text-zinc-500">
                <tr><th className="py-1 font-normal">Average per reel</th><th className="font-normal">Reels</th><th className="font-normal">Views</th><th className="font-normal">Reach</th><th className="font-normal">Likes</th></tr>
              </thead>
              <tbody>
                {([["Last 7 days", reach.now], ["7 days before", reach.before]] as const).map(([name, w]) => (
                  <tr key={name}><td className="py-1">{name}</td><td>{w?.n ?? 0}</td><td>{num(w?.views)}</td><td>{num(w?.reach)}</td><td>{num(w?.likes)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      <section className="panel">
        <h2 className="mb-4 font-semibold">Settings</h2>
        <form action={saveAutopilot} className="space-y-5 text-sm">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label>
              <span className="label">Reels a day, series included</span>
              <input name="perDay" type="number" min={1} max={12} defaultValue={s.perDay} className="input" />
            </label>
            <label>
              <span className="label">Single reels in English</span>
              <input name="englishPerDay" type="number" min={0} max={12} defaultValue={s.englishPerDay} className="input" />
            </label>
            <label>
              <span className="label">Start making them at (IST)</span>
              <input name="makeAt" type="time" defaultValue={s.makeAt} className="input" />
            </label>
            <label>
              <span className="label">Instagram account</span>
              <select name="accountId" defaultValue={s.accountId ?? ""} className="input">
                <option value="">@{handle}</option>
                {linked.filter((a) => a.username.toLowerCase() !== handle.toLowerCase()).map((a) => (
                  <option key={a.id} value={a.id}>@{a.username}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              <span className="label">Reel style</span>
              <select key={s.style} name="style" defaultValue={s.style} className="input">
                <option value="classic">2.0 animation, old model's script and voice</option>
                <option value="gen2">Only Generator 2.0</option>
                <option value="mix">Mix: Generator 2.0 and 3D take turns</option>
                <option value="3d">Mostly 3D (2.0 for English or unconfirmed answers)</option>
              </select>
            </label>
            <label>
              <span className="label">Most a reel may cost (₹)</span>
              <input name="maxCostInr" type="number" min={20} max={500} defaultValue={s.maxCostInr} className="input" />
              <span className="mt-1 block text-xs text-zinc-500">For every JEE reel: Claude, voice and rendering together. From ₹90 on, the Claude model chosen in Settings writes it.</span>
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              <span className="label">When to post</span>
              <select key={s.postMode} name="postMode" defaultValue={s.postMode} className="input">
                <option value="auto">Best time for each reel, chosen by the bot</option>
                <option value="fixed">My fixed times below</option>
              </select>
            </label>
            <label>
              <span className="label">Days of reels kept ready</span>
              <input name="daysAhead" type="number" min={1} max={7} defaultValue={s.daysAhead} className="input" />
              <span className="mt-1 block text-xs text-zinc-500">3 days with 3 series: 9 reels wait for you, topped up every day.</span>
            </label>
          </div>
          <fieldset>
            <legend className="label">Fixed posting times, every day (IST), used only with &quot;My fixed times&quot;. One reel goes out at each; leave a box empty to skip it.</legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Array.from({ length: MAX_TIMES }, (_, i) => (
                <input key={`${i}-${s.postTimes[i] ?? ""}`} name="time" type="time" aria-label={`Posting time ${i + 1}`} defaultValue={s.postTimes[i] ?? ""} className="input" />
              ))}
            </div>
          </fieldset>
          <button className="btn">Save</button>
        </form>
      </section>

      {posted.length > 0 && (
        <section className="panel space-y-2">
          <h2 className="font-semibold">Posted</h2>
          {posted.map(({ q, caption }) => (
            <div key={q.id} className="flex items-center justify-between gap-3 text-sm">
              <Link href={`/library/${q.videoId}`} className="min-w-0 truncate hover:underline">{caption}</Link>
              <span className="shrink-0 text-xs text-zinc-400">
                {q.postedAt ? istDateTime(q.postedAt) : ""}
                {q.permalink?.startsWith("https://") && (
                  <a href={q.permalink} target="_blank" rel="noreferrer" className="ml-3 text-violet-300 hover:underline">Open on Instagram</a>
                )}
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
