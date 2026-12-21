"use server";
import { db, schema as t } from "@reels/db";
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

async function settings() {
  const [s] = await db.select().from(t.jeeSettings).where(eq(t.jeeSettings.id, 1));
  if (s) return s;
  await db.insert(t.jeeSettings).values({ id: 1 }).onConflictDoNothing();
  return (await db.select().from(t.jeeSettings).where(eq(t.jeeSettings.id, 1)))[0]!;
}

export async function saveJeeSettings(fd: FormData) {
  await settings();
  await db
    .update(t.jeeSettings)
    .set({
      enabled: fd.get("enabled") === "on",
      ingestEnabled: fd.get("ingestEnabled") === "on",
      dailyAt: String(fd.get("dailyAt") ?? "06:00").slice(0, 5),
      cta: String(fd.get("cta") ?? "").trim(),
      ctaKeyword: String(fd.get("ctaKeyword") ?? "LINK").trim().toUpperCase() || "LINK",
      handle: ((h) => (h ? (h.startsWith("@") ? h : `@${h}`) : "@crackjeemains.in"))(String(fd.get("handle") ?? "").trim().replace(/\s+/g, "")),
      minDifficulty: Math.max(1, Math.min(10, Number(fd.get("minDifficulty") ?? 7))),
      updatedAt: new Date(),
    })
    .where(eq(t.jeeSettings.id, 1));
  revalidatePath("/jee");
}

/** Make a reel now: for a chosen question, or the best unused one. */
export async function generateJeeReel(questionId?: string) {
  const s = await settings();
  let q = questionId ? (await db.select().from(t.jeeQuestions).where(eq(t.jeeQuestions.id, questionId)))[0] : undefined;
  const friendly = sql`length(${t.jeeQuestions.text}) < 650 and length(coalesce(${t.jeeQuestions.options}::text, '')) < 260`;
  if (!q) {
    q =
      (await db.select().from(t.jeeQuestions).where(and(isNull(t.jeeQuestions.usedAt), gte(t.jeeQuestions.difficulty, s.minDifficulty), gte(t.jeeQuestions.visualScore, 6), eq(t.jeeQuestions.verified, true), friendly)).orderBy(desc(t.jeeQuestions.reelScore)).limit(1))[0] ??
      (await db.select().from(t.jeeQuestions).where(and(isNull(t.jeeQuestions.usedAt), gte(t.jeeQuestions.difficulty, 5), gte(t.jeeQuestions.visualScore, 6), friendly)).orderBy(desc(t.jeeQuestions.reelScore)).limit(1))[0];
  }
  if (!q) throw new Error("No rated questions yet. The question bank is still being built.");
  const [video] = await db
    .insert(t.videos)
    .values({ format: "jee", brief: { jeeQuestionId: q.id, kind: "jee" }, script: { provider: "anthropic" }, renderStatus: "pending", stage: "Queued", progress: 0.01, caption: `JEE Main: ${q.concept ?? q.chapter ?? q.subject}` })
    .returning();
  await db.update(t.jeeQuestions).set({ usedAt: new Date(), videoId: video!.id }).where(eq(t.jeeQuestions.id, q.id));
  redirect(`/library/${video!.id}`);
}

export async function retryFailedPapers() {
  await db.update(t.jeePapers).set({ status: "discovered", error: null, updatedAt: new Date() }).where(eq(t.jeePapers.status, "failed"));
  revalidatePath("/jee");
}

/** Stop a queued or running reel (the worker drops it on its next restart; it is never retried). */
export async function cancelVideo(id: string) {
  await db.update(t.videos).set({ renderStatus: "failed", stage: "Cancelled", error: "Cancelled by you", updatedAt: new Date() }).where(eq(t.videos.id, id));
  revalidatePath("/jee");
  revalidatePath(`/library/${id}`);
}
