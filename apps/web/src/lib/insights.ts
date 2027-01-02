import { db, schema as t } from "@reels/db";
import { atIst, compare, istDate } from "@reels/db/besttime";
import { reelResults } from "@reels/db/results";
import { nextSlots } from "@reels/db/slots";
import { and, asc, eq, gte, inArray, sql } from "drizzle-orm";
import { DAY, engagement, istDay, total, type Reel } from "@/lib/analytics";

/** Fewer reels than this say nothing about a group. */
export const ENOUGH = 3;
export type Group = { name: string; n: number; views: number | null; reach: number | null; shares: number | null; engagement: number | null; /** 1 = like the reels around them, 1.5 = half as much again; null when unknown */ versus: number | null };

/** How much better or worse each reel did than the reels posted around it, so that a growing page does not make new reels look better. */
export async function versusUsual(accountId: string): Promise<Map<string, number>> {
  return new Map(compare(await reelResults(accountId)).map((r) => [r.postId, r.value]));
}

export function group(reels: Reel[], value: Map<string, number>, key: (r: Reel) => string | null): Group[] {
  const g = new Map<string, Reel[]>();
  for (const r of reels) {
    const k = key(r);
    if (k) g.set(k, [...(g.get(k) ?? []), r]);
  }
  const avg = (rs: Reel[], k: "views" | "reach" | "shares") => {
    const sum = total(rs, k);
    return sum === null ? null : Math.round(sum / rs.filter((r) => r.m[k] !== undefined).length);
  };
  return [...g]
    .map(([name, rs]) => {
      const v = rs.flatMap((r) => (value.has(r.id) ? [value.get(r.id)!] : []));
      return { name, n: rs.length, views: avg(rs, "views"), reach: avg(rs, "reach"), shares: avg(rs, "shares"), engagement: engagement(rs), versus: v.length ? Math.exp(v.reduce((a, b) => a + b, 0) / v.length) : null };
    })
    .sort((a, b) => Number(b.n >= ENOUGH) - Number(a.n >= ENOUGH) || (b.versus ?? 0) - (a.versus ?? 0) || (b.views ?? 0) - (a.views ?? 0));
}

const HOURS: [number, string][] = [[5, "Night, 10 pm to 5 am"], [11, "Morning, 5 to 11 am"], [15, "Midday, 11 am to 3 pm"], [18, "Afternoon, 3 to 6 pm"], [22, "Evening, 6 to 10 pm"], [24, "Night, 10 pm to 5 am"]];
export const timeOfDay = (d: Date) => {
  const h = new Date(+d + 5.5 * 3600_000).getUTCHours();
  return HOURS.find(([end]) => h < end)![1];
};
export const lengthOf = (s: number | null) => (s === null ? null : s < 40 ? "Under 40 seconds" : s < 60 ? "40 to 60 seconds" : "Over a minute");

/** Series whose next day still needs the user's yes while it is late, or while later days are approved already. */
export async function heldUp(now = Date.now()): Promise<{ name: string; day: number; videoId: string }[]> {
  const { rows } = await db.execute(sql`
    select s.name, e.day, v.id as video from jee_series s
    join lateral (select * from jee_episodes x where x.series_id = s.id and x.posted_at is null order by x.day limit 1) e on true
    join post_queue q on q.video_id = e.video_id and q.status = 'review' join videos v on v.id = e.video_id and v.render_status = 'done'
    where s.autopilot and s.active and (
      exists (select 1 from jee_episodes l join post_queue lq on lq.video_id = l.video_id where l.series_id = s.id and l.day > e.day and lq.status in ('approved', 'failed'))
      or (select max(p.posted_at) from jee_episodes p where p.series_id = s.id) < ${atIst(istDate(now - DAY), 0)}::timestamptz)
    order by s.created_at`);
  return rows.map((r) => ({ name: String(r.name), day: Number(r.day), videoId: String(r.video) }));
}

export type Coming = { videoId: string; title: string; seriesId: string | null; status: "review" | "approved" | "publishing" | "failed"; made: boolean; /** India day it is expected to go out */ day: string | null; at: Date | null };
/** Reels that are not posted yet, on the day each would go out: one a day for every series, never Day 2 before Day 1. */
export async function coming(now = Date.now()): Promise<Coming[]> {
  const [s] = await db.select().from(t.autopilot).where(eq(t.autopilot.id, 1));
  const series = await db.select().from(t.jeeSeries).where(and(eq(t.jeeSeries.autopilot, true), eq(t.jeeSeries.active, true))).orderBy(asc(t.jeeSeries.createdAt));
  const rows = await db
    .select({ status: t.postQueue.status, batch: t.postQueue.batch, created: t.postQueue.createdAt, approved: t.postQueue.approvedAt, slot: t.postQueue.slot, id: t.videos.id, caption: t.videos.caption, render: t.videos.renderStatus, sid: t.jeeEpisodes.seriesId, no: t.jeeEpisodes.day })
    .from(t.postQueue)
    .innerJoin(t.videos, eq(t.videos.id, t.postQueue.videoId))
    .leftJoin(t.jeeEpisodes, eq(t.jeeEpisodes.videoId, t.videos.id))
    .where(inArray(t.postQueue.status, ["review", "approved", "publishing", "failed"]));
  const rank = (id: string | null) => ((i) => (i < 0 ? 999 : i))(series.findIndex((x) => x.id === id));
  rows.sort((a, b) => (a.no ?? 1e6) - (b.no ?? 1e6) || rank(a.sid) - rank(b.sid) || +(a.approved ?? a.created) - +(b.approved ?? b.created));
  const base = (r: (typeof rows)[number]) => ({ videoId: r.id, title: r.caption ?? "Reel", seriesId: r.sid, status: r.status as Coming["status"], made: r.render === "done" });
  const today = istDate(now);
  if (s?.postMode === "fixed") {
    const slots = nextSlots(s.postTimes, rows.length);
    return rows.map((r, i) => ({ ...base(r), day: slots[i] ? istDay(slots[i]!) : null, at: slots[i] ?? null }));
  }
  const plan = await db.select().from(t.postPlan).where(gte(t.postPlan.date, today));
  const next = new Map<string, number>();
  return rows.map((r) => {
    if (r.status === "publishing") return { ...base(r), day: today, at: r.slot };
    const key = rank(r.sid) === 999 ? "single" : r.sid!;
    const mine = (day: string) => plan.filter((p) => p.date === day && (key === "single" ? p.key.startsWith("single-") : p.key === key));
    // today only while its time is still to come
    const start = next.get(key) ?? (mine(today).some((p) => !p.done && p.at) || (!mine(today).length && now < +atIst(today, 22 * 60)) ? 0 : 1);
    next.set(key, start + 1);
    const day = istDate(now + start * DAY);
    return { ...base(r), day, at: mine(day).find((p) => !p.done)?.at ?? null };
  });
}
