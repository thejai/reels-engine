import { db, schema as t } from "@reels/db";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";

export const todayIst = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
export const istDate = (d: Date | string) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
export const istDateTime = (d: Date | string) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const dayOf = (startDate: string, date = todayIst()) => Math.round((Date.parse(date) - Date.parse(startDate)) / 86_400_000) + 1;

/** autopilot series count reels, not calendar days: a pause leaves no holes */
const lastDay = (days: number[]) => Math.max(1, ...days);

export type SeriesNav = { id: string; name: string; color: string; active: boolean; day: number; totalDays: number; made: number; posted: number; todayState: "none" | "making" | "ready" | "posted" | "failed" | "choose" };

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
    const day = s.autopilot ? lastDay(mine.map((x) => x.e.day)) : Math.min(s.totalDays, Math.max(1, dayOf(s.startDate, today)));
    const tod = mine.find((x) => x.e.date === today) ?? mine.find((x) => x.e.day === day);
    const todayState: SeriesNav["todayState"] = !tod || (!tod.e.videoId && tod.e.questionId && !tod.e.postedAt) ? "none" : tod.e.postedAt ? "posted" : tod.status === "done" ? "ready" : tod.status === "failed" ? "failed" : tod.status === "storyboard" ? "choose" : "making";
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

export type DayState = "posted" | "ready" | "making" | "choose" | "failed" | "planned" | "missed";
export type BoardDay = { day: number; date: string; state: DayState; videoId: string | null; title: string };
export type SeriesBoard = { id: string; name: string; color: string; active: boolean; autopilot: boolean; dailyAt: string; totalDays: number; today: number; days: BoardDay[]; created: number; waiting: number; toCreate: number; missed: number; nextFree: number | null };

export const dateOfDay = (startDate: string, day: number) => new Date(Date.parse(startDate) + (day - 1) * 86_400_000).toISOString().slice(0, 10);

/** The day a new reel takes: the first empty one from today on, else the earliest missed one. */
export function freeDay(totalDays: number, today: number, taken: Set<number>): number | null {
  const all = Array.from({ length: totalDays }, (_, i) => i + 1).filter((d) => !taken.has(d));
  return all.find((d) => d >= today) ?? all[0] ?? null;
}

/** Every day of the series: which reels are created, and which are still to be created. */
export async function seriesBoards(ids?: string[]): Promise<SeriesBoard[]> {
  const series = await db.select().from(t.jeeSeries).where(ids ? inArray(t.jeeSeries.id, ids) : undefined).orderBy(desc(t.jeeSeries.active), asc(t.jeeSeries.createdAt));
  if (!series.length) return [];
  const eps = await db
    .select({ e: t.jeeEpisodes, status: t.videos.renderStatus, caption: t.videos.caption })
    .from(t.jeeEpisodes)
    .leftJoin(t.videos, eq(t.videos.id, t.jeeEpisodes.videoId))
    .where(inArray(t.jeeEpisodes.seriesId, series.map((s) => s.id)));
  return series.map((s) => {
    const mine = new Map(eps.filter((x) => x.e.seriesId === s.id).map((x) => [x.e.day, x]));
    const today = s.autopilot ? lastDay([...mine.keys()]) : dayOf(s.startDate);
    const themes = (s.idea as { dayThemes?: string[] } | null)?.dayThemes ?? [];
    const days = Array.from({ length: s.totalDays }, (_, i): BoardDay => {
      const day = i + 1;
      const x = mine.get(day);
      const state: DayState = !x ? (day < today ? "missed" : "planned") : x.e.postedAt && !x.e.videoId ? "posted" : !x.e.videoId && x.e.questionId ? "missed" : x.status === "done" ? (x.e.postedAt ? "posted" : "ready") : x.status === "failed" ? "failed" : x.status === "storyboard" ? "choose" : "making";
      return { day, date: x?.e.date ?? dateOfDay(s.startDate, day), state, videoId: x?.e.videoId ?? null, title: x?.caption ?? themes[i] ?? "" };
    });
    const n = (...st: DayState[]) => days.filter((d) => st.includes(d.state)).length;
    return { id: s.id, name: s.name, color: s.color, active: s.active, autopilot: s.autopilot, dailyAt: s.dailyAt, totalDays: s.totalDays, today, days, created: n("posted", "ready"), waiting: n("making", "choose", "failed"), toCreate: n("planned"), missed: n("missed"), nextFree: freeDay(s.totalDays, today, new Set(mine.keys())) };
  });
}
