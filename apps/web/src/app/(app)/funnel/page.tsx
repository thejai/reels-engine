import { db, schema as t } from "@reels/db";
import { eq, sql } from "drizzle-orm";
import { NoAccount, Ranges } from "@/components/Insights";
import { full, pct } from "@/components/Tile";
import { analyticsAccount, DAY, daysOf, filterReels, istDay, reels, total } from "@/lib/analytics";
import { fmtInr } from "@/lib/format";
import { postsWithMetrics } from "@/lib/queries";
import { DayBars } from "../analytics/Charts";
import { saveBioLink } from "./actions";

export const dynamic = "force-dynamic";

export default async function Funnel({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const { range } = await searchParams;
  const { account } = await analyticsAccount();
  if (!account) return <NoAccount title="Funnel" />;
  const { now: shown, from } = filterReels(await reels(account.id), { range });
  const link = await db.query.shortLinks.findFirst({ where: eq(t.shortLinks.code, "mock") });
  // link previews and search robots open links too: they are not people
  const { rows } = link
    ? await db.execute(sql`select to_char(ts at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as day, count(*)::int as n from clicks where short_link_id = ${link.id} and coalesce(ua, '') !~* 'bot|crawl|spider|preview|facebookexternalhit|curl|wget' group by 1`)
    : { rows: [] };
  const perDay = new Map((rows as { day: string; n: number }[]).map((r) => [r.day, r.n]));
  const start = from ? istDay(from) : ([...perDay.keys()].sort()[0] ?? istDay(Date.now()));
  const days: { day: string; value: number; reels: number }[] = [];
  for (let d = Date.parse(start); d <= Date.parse(istDay(Date.now())); d += DAY) {
    const day = new Date(d).toISOString().slice(0, 10);
    days.push({ day, value: perDay.get(day) ?? 0, reels: shown.filter((r) => istDay(r.at) === day).length });
  }
  const clicks = link ? days.reduce((n, d) => n + d.value, 0) : null;
  const reach = total(shown, "reach");
  const steps: [string, string, number | null][] = [
    ["Reached", "people who saw a reel, counted once for each reel", reach],
    ["Liked", "", total(shown, "likes")],
    ["Saved or shared", "", ((a, b) => (a === null && b === null ? null : (a ?? 0) + (b ?? 0)))(total(shown, "saves"), total(shown, "shares"))],
    ["Commented", "every comment, not only the keyword", total(shown, "comments")],
    ["Clicked the bio link", link ? "" : "set the link below to count clicks", clicks],
  ];
  const most = Math.max(1, ...steps.map(([, , v]) => v ?? 0));
  const sales = (await postsWithMetrics(account.id)).reduce((n, p) => n + p.revenuePaise, 0);
  const own = `${process.env.PUBLIC_BASE_URL ?? ""}/r/mock`;
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="h1">Funnel</h1>
        <p className="muted mt-1">From seeing a reel to opening your mock paper.</p>
      </div>
      <Ranges path="/funnel" range={range} />
      <section className="panel space-y-4">
        {steps.map(([name, hint, v]) => (
          <div key={name}>
            <div className="flex items-baseline justify-between gap-4 text-sm">
              <span>{name} {hint && <span className="text-xs text-zinc-500">{hint}</span>}</span>
              <span className="tabular-nums"><b>{full(v)}</b>{name !== "Reached" && v !== null && reach ? <span className="ml-2 inline-block w-14 text-right text-xs text-zinc-400">{(v / reach) * 100 < 0.1 && v > 0 ? "<0.1%" : pct((v / reach) * 100)}</span> : <span className="ml-2 inline-block w-14" />}</span>
            </div>
            <div className="mt-1.5 h-2 rounded-full bg-white/[0.06]">{!!v && <div className="h-2 min-w-1 rounded-full bg-violet-500" style={{ width: `${(v / most) * 100}%` }} />}</div>
          </div>
        ))}
        <p className="text-xs text-zinc-500">Percentages are of the people reached. The first four rows count reels posted in this period; clicks count every click in this period, whichever reel it came from.{sales > 0 && ` Sales tracked so far: ${fmtInr(sales)}.`}</p>
      </section>
      <section className="panel space-y-4">
        <h2 className="font-semibold">Bio link for the mock paper</h2>
        <form action={saveBioLink} className="flex flex-wrap items-end gap-3">
          <label className="min-w-72 flex-1">
            <span className="label">Where the link goes</span>
            <input name="url" required key={link?.destinationUrl} defaultValue={link?.destinationUrl ?? ""} placeholder="https://… your mock paper page" className="input" />
          </label>
          <button className="btn">Save</button>
        </form>
        {link ? (
          <>
            <p className="text-sm">Put this link in your Instagram bio: <code className="select-all rounded bg-black/40 px-2 py-1 text-violet-200">{own}</code></p>
            <DayBars data={days} name="Clicks" />
          </>
        ) : (
          <p className="muted">Save the address of your mock paper. You get a link of this app for your bio that counts every click and sends people on to it.</p>
        )}
      </section>
    </div>
  );
}
