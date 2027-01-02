"use server";
import { envKeys, readQuestionPhoto, type Gen2Question, type Keys } from "@reels/ai";
import { db, schema as t } from "@reels/db";
import { decryptToken } from "@reels/db/crypto";
import generator from "@reels/generator2/generator.json";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { dateOfDay, dayOf, freeDay, todayIst } from "@/lib/jee";

const UUID = /^[0-9a-f-]{36}$/;
const refresh = (id: string) => {
  revalidatePath(`/library/${id}`);
  revalidatePath("/jee", "layout");
};

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Give a reel the next free day of a series. Null when every day is taken. */
async function takeDay(tx: Tx, seriesId: string, videoId: string, questionId: string | null) {
  // the row lock keeps two reels added at the same moment from taking the same day
  const [sr] = await tx.select().from(t.jeeSeries).where(eq(t.jeeSeries.id, seriesId)).for("update");
  if (!sr) return null;
  const taken = new Set((await tx.select({ day: t.jeeEpisodes.day }).from(t.jeeEpisodes).where(eq(t.jeeEpisodes.seriesId, seriesId))).map((e) => e.day));
  // the worker claims days without that lock: a day it took meanwhile is skipped
  const from = sr.autopilot ? 1 : dayOf(sr.startDate);
  for (let day = freeDay(sr.totalDays, from, taken); day; day = freeDay(sr.totalDays, from, taken)) {
    const got = await tx.insert(t.jeeEpisodes).values({ seriesId, day, date: sr.autopilot ? todayIst() : dateOfDay(sr.startDate, day), questionId, videoId }).onConflictDoNothing().returning();
    if (got.length) return day;
    taken.add(day);
  }
  return null;
}

class SeriesFull extends Error {}
const FULL = "Every day of this series already has a reel. Add more days in the series settings, or choose another series.";

async function queue(question: Gen2Question, jeeQuestionId: string | null, seriesId?: string) {
  return db.transaction(async (tx) => {
    const id = await insertReel(tx, question, jeeQuestionId);
    if (!seriesId) return id;
    const day = await takeDay(tx, seriesId, id, jeeQuestionId);
    if (!day) throw new SeriesFull();
    await tx.update(t.videos).set({ brief: { kind: "gen2", question, jeeQuestionId, pattern: null, seriesId, day } }).where(eq(t.videos.id, id));
    return id;
  });
}

async function insertReel(tx: Tx, question: Gen2Question, jeeQuestionId: string | null) {
  const [video] = await tx
    .insert(t.videos)
    .values({ format: "jee", brief: { kind: "gen2", question, jeeQuestionId, pattern: null }, renderStatus: "pending", stage: "Queued", progress: 0.01, caption: question.text.replace(/\$/g, "").slice(0, 90) })
    .returning({ id: t.videos.id });
  return video!.id;
}

export type NewReel = { text: string; options: string[]; answer: string; subject: string; seriesId?: string };

/** A pasted question -> analysis and the patterns to choose from. Returns a message instead of throwing: Next hides server errors in production. */
export async function createGen2(input: NewReel): Promise<{ error: string }> {
  await requireUser();
  const text = input.text.trim();
  const options = input.options.map((o) => o.trim()).filter(Boolean);
  if (text.length < 10) return { error: "Write the full question first." };
  if (text.length > 4000) return { error: "This question is too long." };
  if (options.length && options.length !== 4) return { error: "Fill all 4 options, or leave all of them empty for a numerical question." };
  // "(2)" and "b" both mean option B
  const a = input.answer.replace(/[()]/g, "").trim();
  const answer = !options.length ? a : /^[1-4]$/.test(a) ? "ABCD"[Number(a) - 1]! : a.toUpperCase();
  if (options.length && answer && !/^[A-D]$/.test(answer)) return { error: "The answer should be A, B, C or D." };
  const subject = ["physics", "chemistry", "maths"].includes(input.subject) ? input.subject : undefined;
  let id: string;
  try {
    id = await queue({ text, options, answer, subject }, null, UUID.test(input.seriesId ?? "") ? input.seriesId : undefined);
  } catch (e) {
    if (e instanceof SeriesFull) return { error: FULL };
    throw e;
  }
  refresh(id);
  redirect(`/library/${id}`);
}

/** Put a reel that is not in a series yet on the next free day of one. */
export async function addToSeries(id: string, fd: FormData) {
  await requireUser();
  const seriesId = String(fd.get("seriesId") ?? "");
  if (!UUID.test(seriesId)) return;
  await db.transaction(async (tx) => {
    const [v] = await tx.select().from(t.videos).where(eq(t.videos.id, id)).for("update");
    if (!v || (await tx.select({ id: t.jeeEpisodes.id }).from(t.jeeEpisodes).where(eq(t.jeeEpisodes.videoId, id))).length) return;
    const brief = v.brief as { jeeQuestionId?: string | null; postedAt?: string | null };
    const day = await takeDay(tx, seriesId, id, brief.jeeQuestionId ?? null);
    if (!day) return;
    if (brief.postedAt) await tx.update(t.jeeEpisodes).set({ postedAt: new Date(brief.postedAt) }).where(eq(t.jeeEpisodes.videoId, id));
    // only these two keys: the worker may be writing other columns of this row
    await tx.update(t.videos).set({ brief: { ...brief, seriesId, day } }).where(eq(t.videos.id, id));
  });
  refresh(id);
}

/** Take the reel out of its series; its day is free again. The reel itself stays. */
export async function removeFromSeries(id: string) {
  await requireUser();
  await db.delete(t.jeeEpisodes).where(eq(t.jeeEpisodes.videoId, id));
  await db.update(t.videos).set({ brief: sql`${t.videos.brief} || '{"seriesId":null,"day":null}'::jsonb` }).where(eq(t.videos.id, id));
  refresh(id);
}

/** Same, for a question from the question bank. */
export async function gen2FromBank(questionId: string) {
  await requireUser();
  const [row] = await db.select({ q: t.jeeQuestions, p: t.jeePapers }).from(t.jeeQuestions).innerJoin(t.jeePapers, eq(t.jeeQuestions.paperId, t.jeePapers.id)).where(eq(t.jeeQuestions.id, questionId));
  if (!row) return;
  const { q, p } = row;
  const id = await queue({ text: q.text, options: q.options ?? [], answer: (q.options?.length ? q.answer?.toUpperCase() : q.answer) ?? "", subject: q.subject, figure: q.figure, source: `JEE Main ${p.year} · ${p.dateLabel}${p.shift ? ` · Shift ${p.shift}` : ""}` }, q.id);
  await db.update(t.jeeQuestions).set({ usedAt: new Date(), videoId: id }).where(eq(t.jeeQuestions.id, q.id));
  redirect(`/library/${id}`);
}

export async function readPhoto(dataUrl: string): Promise<{ text: string; options: string[]; answer: string } | { error: string }> {
  await requireUser();
  const m = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m) return { error: "Use a JPG, PNG or WebP photo." };
  const keys: Keys = envKeys();
  const [c] = await db.select().from(t.connectors).where(and(eq(t.connectors.enabled, true), eq(t.connectors.provider, "anthropic")));
  try {
    if (c) keys.anthropic = { key: decryptToken(c.keyEnc), model: c.model };
    return await readQuestionPhoto(m[2]!, m[1] as "image/jpeg", keys);
  } catch (e) {
    return { error: e instanceof Error ? e.message.slice(0, 200) : "Could not read this photo." };
  }
}

/** The user's choice: the worker renders this pattern, in Hinglish or all in English. */
export async function choosePattern(id: string, pattern: string, lang?: "en" | FormData) {
  await requireUser();
  if (!generator.patterns.some((p) => p.id === pattern)) return;
  // only patterns that were drawn for this question can be made
  if (!(await db.select({ p: t.jeePreviews.pattern }).from(t.jeePreviews).where(and(eq(t.jeePreviews.videoId, id), eq(t.jeePreviews.pattern, pattern)))).length) return;
  const v = await db.query.videos.findFirst({ where: eq(t.videos.id, id) });
  if (!v || v.renderStatus !== "storyboard" || !(v.script as { reel?: unknown } | null)?.reel) return;
  await db.update(t.videos).set({ brief: { ...(v.brief as Record<string, unknown>), pattern, lang: lang === "en" ? "en" : null }, renderStatus: "approved", stage: "Queued for render", progress: 0.02, error: null, updatedAt: new Date() }).where(and(eq(t.videos.id, id), eq(t.videos.renderStatus, "storyboard")));
  refresh(id);
}

/** Back to the patterns, keeping the solved concept. The next render replaces this video. */
export async function chooseAnother(id: string) {
  await requireUser();
  const v = await db.query.videos.findFirst({ where: eq(t.videos.id, id) });
  if (!v || !["done", "failed"].includes(v.renderStatus) || !(v.script as { reel?: unknown } | null)?.reel) return;
  // an approval is for the video that was seen: the new one needs its own
  const [post] = await db.select().from(t.postQueue).where(eq(t.postQueue.videoId, id));
  if (post?.status === "publishing") return;
  if (post?.status === "approved") await db.update(t.postQueue).set({ status: "review", approvedAt: null, updatedAt: new Date() }).where(and(eq(t.postQueue.id, post.id), eq(t.postQueue.status, "approved")));
  await db.update(t.videos).set({ brief: { ...(v.brief as Record<string, unknown>), pattern: null }, renderStatus: "storyboard", stage: "Choose a pattern", progress: 1, error: null, updatedAt: new Date() }).where(eq(t.videos.id, id));
  refresh(id);
}

/** Try again after a failure. A concept that was already written is kept. */
export async function retryGen2(id: string) {
  await requireUser();
  await db.update(t.videos).set({ renderStatus: "pending", stage: "Queued (try again)", progress: 0.01, error: null, updatedAt: new Date() }).where(and(eq(t.videos.id, id), eq(t.videos.renderStatus, "failed")));
  refresh(id);
}
