"use server";
import { envKeys, readQuestionPhoto, type Gen2Question, type Keys } from "@reels/ai";
import { db, schema as t } from "@reels/db";
import { decryptToken } from "@reels/db/crypto";
import generator from "@reels/generator2/generator.json";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";

const refresh = (id: string) => {
  revalidatePath(`/library/${id}`);
  revalidatePath("/jee", "layout");
};

async function queue(question: Gen2Question, jeeQuestionId: string | null) {
  const [video] = await db
    .insert(t.videos)
    .values({ format: "jee", brief: { kind: "gen2", question, jeeQuestionId, pattern: null }, renderStatus: "pending", stage: "Queued", progress: 0.01, caption: question.text.replace(/\$/g, "").slice(0, 90) })
    .returning({ id: t.videos.id });
  return video!.id;
}

export type NewReel = { text: string; options: string[]; answer: string; subject: string };

/** A pasted question -> analysis and 5 patterns to choose from. Returns a message instead of throwing: Next hides server errors in production. */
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
  redirect(`/library/${await queue({ text, options, answer, subject }, null)}`);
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

/** The user's choice: the worker renders this pattern. */
export async function choosePattern(id: string, pattern: string) {
  await requireUser();
  if (!generator.patterns.some((p) => p.id === pattern)) return;
  const v = await db.query.videos.findFirst({ where: eq(t.videos.id, id) });
  if (!v || v.renderStatus !== "storyboard" || !(v.script as { reel?: unknown } | null)?.reel) return;
  await db.update(t.videos).set({ brief: { ...(v.brief as Record<string, unknown>), pattern }, renderStatus: "approved", stage: "Queued for render", progress: 0.02, error: null, updatedAt: new Date() }).where(and(eq(t.videos.id, id), eq(t.videos.renderStatus, "storyboard")));
  refresh(id);
}

/** Back to the 5 patterns, keeping the solved concept. The next render replaces this video. */
export async function chooseAnother(id: string) {
  await requireUser();
  const v = await db.query.videos.findFirst({ where: eq(t.videos.id, id) });
  if (!v || !["done", "failed"].includes(v.renderStatus) || !(v.script as { reel?: unknown } | null)?.reel) return;
  await db.update(t.videos).set({ brief: { ...(v.brief as Record<string, unknown>), pattern: null }, renderStatus: "storyboard", stage: "Choose a pattern", progress: 1, error: null, updatedAt: new Date() }).where(eq(t.videos.id, id));
  refresh(id);
}

/** Try again after a failure. A concept that was already written is kept. */
export async function retryGen2(id: string) {
  await requireUser();
  await db.update(t.videos).set({ renderStatus: "pending", stage: "Queued (try again)", progress: 0.01, error: null, updatedAt: new Date() }).where(and(eq(t.videos.id, id), eq(t.videos.renderStatus, "failed")));
  refresh(id);
}
