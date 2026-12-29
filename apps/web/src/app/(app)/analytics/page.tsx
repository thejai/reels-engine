import { db, schema as t } from "@reels/db";
import { asc } from "drizzle-orm";
import Link from "next/link";
import { analyticsAccount, DAY, daysOf, engagement, filterReels, followerDays, istDay, METRICS, RANGES, reelGrowth, reels, sortReels, titleOf, total, type Metric, type Query } from "@/lib/analytics";
import { fmtNum } from "@/lib/format";
import { istDateTime } from "@/lib/jee";
import { LiveRefresh } from "../library/LiveRefresh";
import { refreshNumbers } from "./actions";
import { DayBars, GrowthLine } from "./Charts";

export const dynamic = "force-dynamic";

const num = (x: number | null | undefined) => (x == null ? "–" : fmtNum(x));
const full = (x: number | null | undefined) => (x == null ? "–" : x.toLocaleString("en-IN"));
const pct = (x: number | null) => (x === null ? "–" : `${x.toFixed(1)}%`);

function Tile({ label, value, change, sub }: { label: string; value: string; change?: number | null; sub?: string }) {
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

export default async function Analytics({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const f = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Query;
  const { all: accounts, posting, account, note, readAt, askedAt } = await analyticsAccount(f.account);
  if (!account)
    return (
      <div className="card max-w-lg space-y-3">
        <h1 className="h1">Analytics</h1>
        <p className="muted">Connect your Instagram account to see views, likes, comments, shares and followers here.</p>
        <Link className="btn w-fit" href="/accounts">Connect Instagram</Link>
      </div>
    );

  const [every, days, series] = await Promise.all([reels(account.id), followerDays(account.id), db.select({ id: t.jeeSeries.id, name: t.jeeSeries.name }).from(t.jeeSeries).orderBy(asc(t.jeeSeries.createdAt))]);
  const { now: shown, before, from } = filterReels(every, f);
  const list = sortReels(shown, f);
  const metric: Metric = METRICS.find(([k]) => k === f.metric)?.[0] ?? "views";
  const metricName = METRICS.find(([k]) => k === metric)![1];
  const range = daysOf(f.range);
  const live = account.id === posting?.id;

  // a link to this page with some filters changed
  const to = (change: Partial<Query>, path = "/analytics") => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, ...change })) if (v) p.set(k, v);
    return `${path}${p.size ? `?${p}` : ""}`;
  };
  const change = (a: number | null, b: number | null) => (a === null || !b ? null : ((a - b) / b) * 100);
  const vs = (k: Metric) => (before?.length ? change(total(shown, k), total(before, k)) : null);

  // followers: from the last count before the period, else the first one there is
  const inRange = from ? days.filter((d) => d.day >= istDay(from)) : days;
  const start = (from ? days.filter((d) => d.day < istDay(from)).at(-1) : undefined) ?? inRange[0];
  const last = days.at(-1);
  const gained = start && last && start !== last ? last.followers - start.followers : null;
  const line = (start && !inRange.includes(start) ? [start, ...inRange] : inRange).map((d) => ({ at: Date.parse(`${d.day}T00:00:00Z`), value: d.followers }));

  // every day of the period, also those without a reel
  const first = from ?? (shown.length ? +shown.at(-1)!.at : Date.now());
  const bars: { day: string; value: number | null; reels: number }[] = [];
  for (let d = Date.parse(istDay(first)); d <= Date.parse(istDay(Date.now())); d += DAY) {
    const key = new Date(d).toISOString().slice(0, 10), rs = shown.filter((r) => istDay(r.at) === key);
    bars.push({ day: key, value: total(rs, metric), reels: rs.length });
  }
  const groups = [...series.map((s) => ({ name: s.name, rs: shown.filter((r) => r.seriesId === s.id) })), { name: "Other reels", rs: shown.filter((r) => !series.some((s) => s.id === r.seriesId)) }].filter((g) => g.rs.length);
  const open = f.reel ? every.find((r) => r.id === f.reel) : undefined;
  const growth = open ? (await reelGrowth(open.id)).flatMap((x) => (x.m[metric] === undefined ? [] : [{ at: x.at, value: x.m[metric]! }])) : [];
  const waiting = !!askedAt && Date.now() - +askedAt < 5 * 60_000;
  const nameOf = (id: string | null) => series.find((s) => s.id === id)?.name;

  const Sort = ({ k, label }: { k: string; label: string }) => {
    const on = (f.sort || "date") === k, up = f.dir === "asc";
    return (
      <th scope="col" aria-sort={on ? (up ? "ascending" : "descending") : "none"} className={`whitespace-nowrap px-2 py-2 font-medium ${k === "date" ? "" : "text-right"}`}>
        <Link scroll={false} href={to({ sort: k, dir: on && !up ? "asc" : undefined })} className={on ? "text-white" : "hover:text-zinc-200"}>
          {label} {on ? (up ? "↑" : "↓") : ""}
        </Link>
      </th>
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <LiveRefresh active={waiting} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="h1">Analytics</h1>
          <p className="muted mt-1">
            @{account.username} · {live ? (readAt ? `numbers read from Instagram ${istDateTime(readAt)}` : "numbers have not been read from Instagram yet") : "not the account the bot posts to, so its numbers are not updated"}
          </p>
        </div>
        <div className="flex gap-2">
          <a className="btn-ghost" href={to({ reel: undefined, metric: undefined }, "/api/analytics")}>Download CSV</a>
          {live && (
            <form action={refreshNumbers}>
              <button className="btn" disabled={waiting}>{waiting ? "Reading Instagram…" : "Refresh now"}</button>
            </form>
          )}
        </div>
      </div>

      {!posting && (
        <div role="alert" className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-sm text-amber-100">
          Instagram is not connected for posting, so no new numbers come in. <Link href="/accounts" className="underline">Connect the account</Link>
        </div>
      )}
      {live && note && <div role="alert" className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-sm text-amber-100">{note}</div>}

      <div className="flex flex-wrap items-center gap-2">
        {RANGES.map(([id, label]) => {
          const on = (f.range && RANGES.some(([x]) => x === f.range) ? f.range : "30") === id;
          return (
            <Link key={id} scroll={false} href={to({ range: id })} aria-current={on ? "true" : undefined} className={`chip ${on ? "chip-on" : ""}`}>{label}</Link>
          );
        })}
        <form action="/analytics" className="flex flex-wrap gap-2">
          {(["range", "sort", "dir", "metric"] as const).map((k) => f[k] && <input key={k} type="hidden" name={k} value={f[k]} />)}
          {accounts.length > 1 ? (
            <select name="account" defaultValue={account.id} aria-label="Account" className="input !w-auto">
              {accounts.map((a) => <option key={a.id} value={a.id}>@{a.username}</option>)}
            </select>
          ) : null}
          <select name="series" key={f.series ?? ""} defaultValue={f.series ?? ""} aria-label="Series" className="input !w-auto">
            <option value="">All reels</option>
            {series.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            <option value="single">Not in a series</option>
          </select>
          <input name="q" defaultValue={f.q ?? ""} placeholder="Search captions" aria-label="Search captions" className="input !w-48" />
          <button className="btn-ghost">Apply</button>
        </form>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="Followers" value={full(last?.followers ?? account.followersCount)} sub={gained === null ? "change shows after a day" : `${gained >= 0 ? "+" : "−"}${full(Math.abs(gained))} since ${istDateTime(new Date(`${start!.day}T00:00:00+05:30`)).split(",")[0]}`} />
        {METRICS.map(([k, label]) => (
          <Tile key={k} label={label} value={num(total(shown, k))} change={vs(k)} sub={vs(k) === null ? "" : `vs ${range} days before`} />
        ))}
        <Tile label="Engagement" value={pct(engagement(shown))} sub="of people reached" />
      </div>
      <p className="text-xs text-zinc-500">
        {shown.length} reel{shown.length === 1 ? "" : "s"} posted in this period, with everything they have collected until now. New reels are still growing, so the newest period can look smaller than it will be.
      </p>

      <section className="panel">
        <h2 className="font-semibold">Followers</h2>
        {line.length > 1 ? <GrowthLine data={line} name="Followers" /> : <p className="muted mt-3">The bot counts followers every day from now on. The chart starts once there are two days. Instagram does not give older counts.</p>}
      </section>

      <section className="panel">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">{metricName} by posting day</h2>
          <div className="flex flex-wrap gap-1.5">
            {METRICS.map(([k, label]) => (
              <Link key={k} scroll={false} href={to({ metric: k })} aria-current={k === metric ? "true" : undefined} className={`chip !px-2.5 !py-1 text-xs ${k === metric ? "chip-on" : ""}`}>{label}</Link>
            ))}
          </div>
        </div>
        {bars.some((b) => b.value !== null) ? <DayBars data={bars} name={metricName} /> : <p className="muted">No {metricName.toLowerCase()} for this period yet.</p>}
      </section>

      {open && (
        <section className="panel" id="growth">
          <div className="mb-3 flex items-start justify-between gap-4">
            <h2 className="font-semibold">{metricName} of “{titleOf(open.caption)}” over time</h2>
            <Link scroll={false} href={to({ reel: undefined })} className="shrink-0 text-xs text-zinc-400 hover:text-white">Close</Link>
          </div>
          {growth.length > 1 ? <GrowthLine data={growth} name={metricName} hours /> : <p className="muted">This reel has been read {growth.length ? "only once" : "not yet"}; the line starts at the second reading.</p>}
        </section>
      )}

      {groups.length > 1 && (
        <section className="panel overflow-x-auto">
          <h2 className="mb-3 font-semibold">Series compared, average per reel</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-zinc-400">
              <tr>
                <th scope="col" className="px-2 py-2 font-medium">Series</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Reels</th>
                {METRICS.map(([k, label]) => <th scope="col" key={k} className="px-2 py-2 text-right font-medium">{label}</th>)}
                <th scope="col" className="px-2 py-2 text-right font-medium">Engagement</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.name} className="border-t border-white/[0.06] tabular-nums">
                  <th scope="row" className="px-2 py-2 text-left font-medium">{g.name}</th>
                  <td className="px-2 text-right">{g.rs.length}</td>
                  {METRICS.map(([k]) => {
                    const sum = total(g.rs, k);
                    return <td key={k} className="px-2 text-right">{sum === null ? "–" : full(Math.round(sum / g.rs.filter((r) => r.m[k] !== undefined).length))}</td>;
                  })}
                  <td className="px-2 text-right">{pct(engagement(g.rs))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="panel overflow-x-auto">
        <h2 className="mb-3 font-semibold">All reels ({list.length})</h2>
        {list.length === 0 ? (
          <p className="muted">{every.length ? "No reel matches these filters." : "No reels yet. They appear here after the first post, or when the bot has read your Instagram account."}</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-zinc-400">
              <tr>
                <th scope="col" className="px-2 py-2 font-medium">Reel</th>
                <Sort k="date" label="Posted" />
                {METRICS.map(([k, label]) => <Sort key={k} k={k} label={label} />)}
                <Sort k="engagement" label="Engagement" />
              </tr>
            </thead>
            <tbody>
              {list.slice(0, 200).map((r) => (
                <tr key={r.id} className={`border-t border-white/[0.06] align-top tabular-nums ${r.id === open?.id ? "bg-white/[0.04]" : ""}`}>
                  <td className="max-w-72 px-2 py-2.5">
                    <div className="line-clamp-2">{titleOf(r.caption)}</div>
                    <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-zinc-500">
                      {nameOf(r.seriesId) && <span>{nameOf(r.seriesId)}</span>}
                      <Link href={`${to({ reel: r.id })}#growth`} className="text-violet-300 hover:text-white">Growth</Link>
                      {r.permalink && <a href={r.permalink} target="_blank" rel="noreferrer" className="text-violet-300 hover:text-white">Instagram</a>}
                      {r.videoId && <Link href={`/library/${r.videoId}`} className="text-violet-300 hover:text-white">Open reel</Link>}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-zinc-400">{istDateTime(r.at)}</td>
                  {METRICS.map(([k]) => <td key={k} className="px-2 py-2.5 text-right">{full(r.m[k])}</td>)}
                  <td className="px-2 py-2.5 text-right">{pct(engagement([r]))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {list.length > 200 && <p className="mt-3 text-xs text-zinc-500">The first 200 are shown. The CSV has all {list.length}.</p>}
      </section>
    </div>
  );
}
