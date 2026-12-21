import { db, schema as t } from "@reels/db";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";

export const todayIst = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
export const istDate = (d: Date | string) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
export const istDateTime = (d: Date | string) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const dayOf = (startDate: string, date = todayIst()) => Math.round((Date.parse(date) - Date.parse(startDate)) / 86_400_000) + 1;

export type SeriesNav = { id: string; name: string; color: string; active: boolean; day: number; totalDays: number; made: number; posted: number; todayState: "none" | "making" | "ready" | "posted" | "failed" };

/** Series with today's state, for the sidebar and the Today board. */
export async function seriesNav(): Promise<SeriesNav[]> {
  const series = await db.select().from(t.jeeSeries).orderBy(desc(t.jeeSeries.active), asc(t.jeeSeries.createdAt));
  if (!series.length) return [];
  const eps = await db
    .select({ e: t.jeeEpisodes, status: t.videos.renderStatus })
    .from(t.jeeEpisodes)
    .leftJoin(t.videos, eq(t.videos.id, t.jeeEpisodes.videoId))
    .where(inArray(t.jeeEpisodes.seriesId, series.map((s) => s.id)));
  const today = todayIst();
  return series.map((s) => {
    const mine = eps.filter((x) => x.e.seriesId === s.id);
    const day = Math.min(s.totalDays, Math.max(1, dayOf(s.startDate, today)));
    const tod = mine.find((x) => x.e.date === today) ?? mine.find((x) => x.e.day === day);
    const todayState: SeriesNav["todayState"] = !tod ? "none" : tod.e.postedAt ? "posted" : tod.status === "done" ? "ready" : tod.status === "failed" ? "failed" : "making";
    return { id: s.id, name: s.name, color: s.color, active: s.active, day, totalDays: s.totalDays, made: mine.filter((x) => x.status === "done").length, posted: mine.filter((x) => x.e.postedAt).length, todayState };
  });
}

export type ReelRow = {
  v: typeof t.videos.$inferSelect;
  seriesName: string | null;
  seriesColor: string | null;
  day: number | null;
  subject: string | null;
  chapter: string | null;
  difficulty: number | null;
  posted: boolean;
};

/** JEE reels with their series/day/subject, newest first. */
export async function jeeReels(filter: { seriesId?: string; subject?: string; limit?: number } = {}): Promise<ReelRow[]> {
  const rows = await db
    .select({ v: t.videos, sName: t.jeeSeries.name, sColor: t.jeeSeries.color, day: t.jeeEpisodes.day, postedAt: t.jeeEpisodes.postedAt, subject: t.jeeQuestions.subject, chapter: t.jeeQuestions.chapter, difficulty: t.jeeQuestions.difficulty })
    .from(t.videos)
    .leftJoin(t.jeeEpisodes, eq(t.jeeEpisodes.videoId, t.videos.id))
    .leftJoin(t.jeeSeries, eq(t.jeeSeries.id, t.jeeEpisodes.seriesId))
    .leftJoin(t.jeeQuestions, sql`${t.jeeQuestions.id}::text = ${t.videos.brief}->>'jeeQuestionId'`)
    .where(and(eq(t.videos.format, "jee"), filter.seriesId ? eq(t.jeeEpisodes.seriesId, filter.seriesId) : undefined, filter.subject ? eq(t.jeeQuestions.subject, filter.subject as "physics") : undefined))
    .orderBy(desc(t.videos.createdAt))
    .limit(filter.limit ?? 120);
  return rows.map((r) => ({
    v: r.v,
    seriesName: r.sName,
    seriesColor: r.sColor,
    day: r.day,
    subject: r.subject,
    chapter: r.chapter,
    difficulty: r.difficulty,
    posted: !!r.postedAt || !!(r.v.brief as { postedAt?: string } | null)?.postedAt,
  }));
}
