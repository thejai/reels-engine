import { db, schema as t } from "@reels/db";
import Link from "next/link";
import { NoAccount, Ranges } from "@/components/Insights";
import { full, pct } from "@/components/Tile";
import { analyticsAccount, filterReels, reels, titleOf } from "@/lib/analytics";
import { ENOUGH, group, lengthOf, timeOfDay, versusUsual, type Group } from "@/lib/insights";

export const dynamic = "force-dynamic";

const SUBJECT: Record<string, string> = { physics: "Physics", chemistry: "Chemistry", maths: "Maths" };
const times = (x: number | null) => (x === null ? "–" : `${x.toFixed(1)}×`);

function Table({ title, rows }: { title: string; rows: Group[] }) {
  if (!rows.length) return null;
  return (
    <section className="panel overflow-x-auto">
      <h2 className="mb-3 font-semibold">{title}</h2>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-zinc-400">
          <tr>
            <th scope="col" className="px-2 py-2 font-medium">Type</th>
            {["Reels", "Against usual", "Views", "Reach", "Shares", "Engagement"].map((x) => <th key={x} scope="col" className="px-2 py-2 text-right font-medium">{x}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((g) => (
            <tr key={g.name} className={`border-t border-white/[0.06] tabular-nums ${g.n < ENOUGH ? "text-zinc-500" : ""}`}>
              <th scope="row" className="px-2 py-2 text-left font-medium">{g.name}{g.n < ENOUGH && <span className="ml-2 text-xs font-normal">too few to tell</span>}</th>
              <td className="px-2 text-right">{g.n}</td>
              <td className="px-2 text-right">{times(g.versus)}</td>
              <td className="px-2 text-right">{full(g.views)}</td>
              <td className="px-2 text-right">{full(g.reach)}</td>
              <td className="px-2 text-right">{full(g.shares)}</td>
              <td className="px-2 text-right">{pct(g.engagement)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default async function Working({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const { range } = await searchParams;
  const { account } = await analyticsAccount();
  if (!account) return <NoAccount title="What's working" />;
  const [all, value, series] = await Promise.all([reels(account.id), versusUsual(account.id), db.select({ id: t.jeeSeries.id, name: t.jeeSeries.name }).from(t.jeeSeries)]);
  const shown = filterReels(all, { range }).now;
  const by = (key: Parameters<typeof group>[2]) => group(shown, value, key);
  const tables: [string, Group[]][] = [
    ["Time of day", by((r) => timeOfDay(r.at))],
    ["Series", by((r) => series.find((s) => s.id === r.seriesId)?.name ?? "Other reels")],
    ["Subject", by((r) => (r.subject ? (SUBJECT[r.subject] ?? r.subject) : null))],
    ["Look", by((r) => (r.pattern ? r.pattern[0]!.toUpperCase() + r.pattern.slice(1) : null))],
    ["Length", by((r) => lengthOf(r.seconds))],
    ["Language", by((r) => (r.videoId ? (r.english ? "English" : "Hinglish") : null))],
  ];
  // only what clearly stands out, and only against another group with enough reels
  const wins = tables.flatMap(([title, rows]) => {
    const good = rows.filter((g) => g.n >= ENOUGH && g.versus !== null);
    return good.length > 1 && good[0]!.versus! >= 1.15 ? [{ title, g: good[0]! }] : [];
  });
  const ranked = shown.filter((r) => value.has(r.id)).sort((a, b) => value.get(b.id)! - value.get(a.id)!);
  const Openings = ({ title, rs }: { title: string; rs: typeof ranked }) => (
    <section className="panel">
      <h2 className="mb-3 font-semibold">{title}</h2>
      <ol className="space-y-2 text-sm">
        {rs.map((r) => (
          <li key={r.id} className="flex justify-between gap-4">
            <Link href={`/analytics?range=all&reel=${r.id}#growth`} className="min-w-0 hover:text-violet-300">{titleOf(r.caption)}</Link>
            <span className="shrink-0 tabular-nums text-zinc-400">{full(r.m.views)} views · {times(Math.exp(value.get(r.id)!))}</span>
          </li>
        ))}
      </ol>
    </section>
  );
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="h1">What&apos;s working</h1>
        <p className="muted mt-1">&ldquo;Against usual&rdquo; compares each reel with the ones posted around it: 1.5× is half as much again, 0.5× is half. The bot uses the same numbers to choose posting times and openings.</p>
      </div>
      <Ranges path="/working" range={range} />
      {!shown.length ? (
        <p className="panel muted">No reels in this period yet.</p>
      ) : (
        <>
          <section className="panel">
            <h2 className="mb-2 font-semibold">Do more of this</h2>
            {wins.length ? (
              <ul className="space-y-1 text-sm">
                {wins.map(({ title, g }) => <li key={title}><b>{g.name}</b> <span className="text-zinc-400">({title.toLowerCase()}): {times(g.versus)} the usual, from {g.n} reels</span></li>)}
              </ul>
            ) : (
              <p className="muted">{value.size < 8 ? `Nothing to tell yet: ${value.size} reel${value.size === 1 ? " has" : "s have"} numbers that can be compared. It takes about two weeks of daily posting.` : "No type of reel is clearly ahead of the others in this period."}</p>
            )}
          </section>
          {ranked.length >= 6 && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Openings title="Openings that did best" rs={ranked.slice(0, Math.min(5, ranked.length >> 1))} />
              <Openings title="Openings that did worst" rs={ranked.slice(-Math.min(5, ranked.length >> 1)).reverse()} />
            </div>
          )}
          {tables.map(([title, rows]) => <Table key={title} title={title} rows={rows} />)}
          <p className="text-xs text-zinc-500">Views, reach and shares are averages per reel. With few reels, chance plays a big part.</p>
        </>
      )}
    </div>
  );
}
