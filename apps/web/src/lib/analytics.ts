import { db, schema as t } from "@reels/db";
import { asc, eq, sql } from "drizzle-orm";

export const METRICS = [
  ["views", "Views"],
  ["reach", "Reach"],
  ["likes", "Likes"],
  ["comments", "Comments"],
  ["shares", "Shares"],
  ["saves", "Saves"],
] as const;
export type Metric = (typeof METRICS)[number][0];
export const RANGES = [
  ["7", "Last 7 days"],
  ["30", "Last 30 days"],
  ["90", "Last 90 days"],
  ["all", "All time"],
] as const;

export const DAY = 86_400_000;
/** YYYY-MM-DD in India */
export const istDay = (d: Date | number) => new Date(+d + 5.5 * 3600_000).toISOString().slice(0, 10);

export type Reel = { id: string; videoId: string | null; caption: string; permalink: string | null; at: Date; seriesId: string | null; m: Partial<Record<Metric, number>>; /** how it was made, for reels of this app */ pattern: string | null; subject: string | null; english: boolean; seconds: number | null };

/** The accounts and the one to show: the one asked for, else the one the autopilot posts to. */
export async function analyticsAccount(asked?: string) {
  const all = await db.select().from(t.igAccounts).orderBy(asc(t.igAccounts.username));
  const [auto] = await db.select().from(t.autopilot).where(eq(t.autopilot.id, 1));
  const [jee] = await db.select({ handle: t.jeeSettings.handle }).from(t.jeeSettings).where(eq(t.jeeSettings.id, 1));
  const linked = all.filter((a) => a.accessTokenEnc && a.status === "active");
  const handle = (jee?.handle ?? "").replace(/^@/, "").toLowerCase();
  // the only account whose numbers the worker reads
  const posting = (auto?.accountId ? linked.find((a) => a.id === auto.accountId) : linked.find((a) => a.username.toLowerCase() === handle)) ?? null;
  return { all, posting, account: all.find((a) => a.id === asked) ?? posting ?? linked[0] ?? all[0] ?? null, note: auto?.insightsNote ?? null, readAt: auto?.insightsReadAt ?? null, askedAt: auto?.insightsAskedAt ?? null };
}

/** Every reel of the account with the newest known value of each number. Demo data is left out. */
export async function reels(accountId: string): Promise<Reel[]> {
  const { rows } = await db.execute(sql`
    select p.id, p.video_id, p.caption, p.permalink, p.published_at, v.brief->>'seriesId' as series, v.brief->>'pattern' as pattern, v.brief->>'lang' as lang, v.duration_s as seconds,
      coalesce((select q.subject::text from jee_questions q where q.id = case when v.brief->>'jeeQuestionId' ~ '^[0-9a-f-]{36}$' then (v.brief->>'jeeQuestionId')::uuid end), v.brief->'question'->>'subject') as subject,
      (select jsonb_object_agg(e.key, e.value order by s.captured_at) from metric_snapshots s, jsonb_each(s.metrics) e where s.post_id = p.id) as m
    from posts p left join videos v on v.id = p.video_id
    where p.account_id = ${accountId} and p.media_type = 'REELS' and p.ig_media_id not like 'seed%'
    order by p.published_at desc limit 1000`);
  return (rows as Record<string, unknown>[]).map((r) => ({ id: r.id as string, videoId: r.video_id as string | null, caption: (r.caption as string) ?? "", permalink: r.permalink as string | null, at: new Date(r.published_at as string), seriesId: r.series as string | null, m: (r.m ?? {}) as Reel["m"], pattern: r.pattern as string | null, subject: r.subject as string | null, english: r.lang === "en", seconds: r.seconds === null ? null : Number(r.seconds) }));
}

/** The last follower count of each day, oldest first. */
export async function followerDays(accountId: string): Promise<{ day: string; followers: number }[]> {
  const { rows } = await db.execute(sql`
    select distinct on (1) to_char(captured_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as day, (metrics->>'followers')::int as followers
    from metric_snapshots where account_id = ${accountId} and post_id is null and metrics ? 'followers' order by 1, captured_at desc`);
  return rows as { day: string; followers: number }[];
}

/** How the numbers of one reel grew. */
export async function reelGrowth(postId: string) {
  const rows = await db.select({ at: t.metricSnapshots.capturedAt, m: t.metricSnapshots.metrics }).from(t.metricSnapshots).where(eq(t.metricSnapshots.postId, postId)).orderBy(asc(t.metricSnapshots.capturedAt));
  return rows.map((r) => ({ at: +r.at, m: r.m as Reel["m"] }));
}

/** null when Instagram gave this number for none of them, so that "unknown" is never shown as 0 */
export const total = (rs: Reel[], k: Metric) => {
  const known = rs.filter((r) => r.m[k] !== undefined);
  return known.length ? known.reduce((n, r) => n + r.m[k]!, 0) : null;
};
/** Likes, comments, shares and saves for every 100 people reached. */
export const engagement = (rs: Reel[]) => {
  const known = rs.filter((r) => r.m.reach);
  const reach = known.reduce((n, r) => n + r.m.reach!, 0);
  return reach ? (known.reduce((n, r) => n + (r.m.likes ?? 0) + (r.m.comments ?? 0) + (r.m.shares ?? 0) + (r.m.saves ?? 0), 0) / reach) * 100 : null;
};

export type Query = { range?: string; series?: string; q?: string; sort?: string; dir?: string; metric?: string; account?: string; reel?: string };
export const daysOf = (range?: string) => (range === "all" ? null : range === "7" || range === "90" ? Number(range) : 30);
/** The filters of the page; the previous period is the same number of days just before. */
export function filterReels(all: Reel[], f: Query, now = Date.now()) {
  const text = (f.q ?? "").trim().toLowerCase();
  const match = all.filter((r) => (!f.series || (f.series === "single" ? !r.seriesId : r.seriesId === f.series)) && (!text || r.caption.toLowerCase().includes(text)));
  const days = daysOf(f.range);
  if (!days) return { now: match, before: null, from: null };
  // whole days in India, today included
  const from = Date.parse(`${istDay(now - (days - 1) * DAY)}T00:00:00+05:30`);
  return { now: match.filter((r) => +r.at >= from), before: match.filter((r) => +r.at < from && +r.at >= from - days * DAY), from };
}
export function sortReels(rs: Reel[], f: Query) {
  const k = METRICS.find(([x]) => x === f.sort)?.[0], up = f.dir === "asc" ? 1 : -1;
  const of = (r: Reel) => (k ? r.m[k] : f.sort === "engagement" ? (engagement([r]) ?? undefined) : +r.at);
  return [...rs].sort((a, b) => {
    const x = of(a), y = of(b);
    // unknown numbers always come last
    return x === undefined ? (y === undefined ? 0 : 1) : y === undefined ? -1 : (x - y) * up || +b.at - +a.at;
  });
}
/** The first line that says something: not the "Day 3 of ..." opening. */
export const titleOf = (caption: string) => {
  const lines = caption.split("\n").map((x) => x.trim()).filter(Boolean);
  return lines.find((x) => !/^Day \d+ of/i.test(x)) ?? lines[0] ?? "Reel without a caption";
};
