"use server";
import { ideateSeries, envKeys, type Keys, type SeriesIdea } from "@reels/ai";
import { db, schema as t } from "@reels/db";
import { decryptToken } from "@reels/db/crypto";
import { and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";

async function settings() {
  const [s] = await db.select().from(t.jeeSettings).where(eq(t.jeeSettings.id, 1));
  if (s) return s;
  await db.insert(t.jeeSettings).values({ id: 1 }).onConflictDoNothing();
  return (await db.select().from(t.jeeSettings).where(eq(t.jeeSettings.id, 1)))[0]!;
}

async function keys(): Promise<Keys> {
  const k = envKeys();
  for (const c of await db.select().from(t.connectors).where(eq(t.connectors.enabled, true))) {
    try {
      k[c.provider] = { key: decryptToken(c.keyEnc), model: c.model };
    } catch {
      /* skip */
    }
  }
  return k;
}

const todayIst = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const refresh = () => {
  revalidatePath("/jee", "layout");
};

export async function saveJeeSettings(fd: FormData) {
  await settings();
  await db
    .update(t.jeeSettings)
    .set({
      enabled: fd.get("enabled") === "on",
      ingestEnabled: fd.get("ingestEnabled") === "on",
      cta: String(fd.get("cta") ?? "").trim(),
      ctaKeyword: String(fd.get("ctaKeyword") ?? "LINK").trim().toUpperCase() || "LINK",
      handle: ((h) => (h ? (h.startsWith("@") ? h : `@${h}`) : "@crackjeemains.in"))(String(fd.get("handle") ?? "").trim().replace(/\s+/g, "")),
      minDifficulty: Math.max(1, Math.min(10, Number(fd.get("minDifficulty") ?? 8))),
      updatedAt: new Date(),
    })
    .where(eq(t.jeeSettings.id, 1));
  refresh();
}

/** One-off reel for a chosen question (or the hardest unused one). */
export async function generateJeeReel(questionId?: string) {
  const s = await settings();
  const friendly = sql`length(${t.jeeQuestions.text}) < 650 and length(coalesce(${t.jeeQuestions.options}::text, '')) < 260`;
  let q = questionId ? (await db.select().from(t.jeeQuestions).where(eq(t.jeeQuestions.id, questionId)))[0] : undefined;
  if (!q) {
    q = (
      await db
        .select()
        .from(t.jeeQuestions)
        .where(and(isNull(t.jeeQuestions.usedAt), gte(t.jeeQuestions.difficulty, Math.min(s.minDifficulty, 7)), gte(t.jeeQuestions.visualScore, 6), friendly))
        .orderBy(desc(t.jeeQuestions.difficulty), desc(t.jeeQuestions.visualScore))
        .limit(1)
    )[0];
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
  refresh();
}

/** Stop a queued or running reel. */
export async function cancelVideo(id: string) {
  await db.update(t.videos).set({ renderStatus: "failed", stage: "Cancelled", error: "Cancelled by you", updatedAt: new Date() }).where(eq(t.videos.id, id));
  refresh();
  revalidatePath(`/library/${id}`);
}

/** Run a failed JEE reel again (same question; a fresh script). */
export async function retryVideo(id: string) {
  // keep a script that was already written: the failure was later (voice / render)
  const v = await db.query.videos.findFirst({ where: eq(t.videos.id, id) });
  const keep = !!(v?.script as { shots?: unknown[] } | null)?.shots?.length;
  await db.update(t.videos).set({ renderStatus: "pending", stage: "Queued (retry)", progress: 0.01, error: null, ...(keep ? {} : { script: { provider: "anthropic" } }), updatedAt: new Date() }).where(eq(t.videos.id, id));
  refresh();
  revalidatePath(`/library/${id}`);
}

/** Delete reels with their videos. A question that was never posted can be used again. */
export async function deleteReels(ids: string[], back?: string) {
  await requireUser();
  const wanted = ids.filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 500);
  if (wanted.length)
    await db.transaction(async (tx) => {
      const rows = await tx.select({ id: t.videos.id, brief: t.videos.brief }).from(t.videos).where(inArray(t.videos.id, wanted)).for("update");
      const queued = rows.length ? await tx.select().from(t.postQueue).where(inArray(t.postQueue.videoId, rows.map((r) => r.id))).for("update") : [];
      // one that is on its way to Instagram right now stays until that is over
      const sending = new Set(queued.filter((q) => q.status === "publishing").map((q) => q.videoId));
      const gone = rows.filter((r) => !sending.has(r.id));
      if (!gone.length) return;
      const goneIds = gone.map((r) => r.id);
      const today = todayIst();

      const posted = new Set([...gone.filter((r) => (r.brief as { postedAt?: string } | null)?.postedAt).map((r) => r.id), ...queued.filter((q) => q.status === "posted").map((q) => q.videoId)]);
      const fresh = goneIds.filter((id) => !posted.has(id));
      if (fresh.length) await tx.update(t.jeeQuestions).set({ usedAt: null }).where(inArray(t.jeeQuestions.videoId, fresh));

      // the day in a series is free again; today's row stays, or the worker would make today's reel once more
      // and a posted day stays counted
      await tx.delete(t.jeeEpisodes).where(and(inArray(t.jeeEpisodes.videoId, goneIds), isNull(t.jeeEpisodes.postedAt), sql`(${t.jeeEpisodes.date} <> ${today} or ${t.jeeEpisodes.questionId} is null)`));
      // same for today's autopilot batch (failed and skipped ones were already replaced)
      const batch = queued.filter((q) => q.batch === today && goneIds.includes(q.videoId) && q.status !== "skipped" && !(gone.find((r) => r.id === q.videoId)?.brief as { seriesId?: string } | null)?.seriesId).length;
      if (batch) await tx.update(t.autopilot).set({ deletedOn: today, deletedCount: sql`case when ${t.autopilot.deletedOn} = ${today} then ${t.autopilot.deletedCount} else 0 end + ${batch}` });

      await tx.delete(t.videos).where(inArray(t.videos.id, goneIds));
    });
  refresh();
  revalidatePath("/library");
  if (back) redirect(back.startsWith("/") && !back.startsWith("//") ? back : "/library");
}

/** Posted on Instagram (manual): tick mark on the day and in the gallery. */
export async function setPosted(videoId: string, posted: boolean) {
  await requireUser();
  const v = await db.query.videos.findFirst({ where: eq(t.videos.id, videoId) });
  if (!v) return;
  const postedAt = posted ? new Date().toISOString() : null;
  await db.update(t.videos).set({ brief: { ...((v.brief as Record<string, unknown>) ?? {}), postedAt }, updatedAt: new Date() }).where(eq(t.videos.id, videoId));
  await db.update(t.jeeEpisodes).set({ postedAt: posted ? new Date() : null, updatedAt: new Date() }).where(eq(t.jeeEpisodes.videoId, videoId));
  // the autopilot must not post it a second time; a post it made itself stays recorded
  await db
    .update(t.postQueue)
    .set({ status: posted ? "posted" : "review", postedAt: posted ? new Date() : null, approvedAt: null, updatedAt: new Date() })
    .where(and(eq(t.postQueue.videoId, videoId), posted ? inArray(t.postQueue.status, ["review", "approved", "failed", "rejected", "skipped"]) : and(eq(t.postQueue.status, "posted"), isNull(t.postQueue.igMediaId))));
  refresh();
}

// ------------------------------------------------------------------ series
export async function ideateSeriesAction(brief: string): Promise<SeriesIdea> {
  if (brief.trim().length < 6) throw new Error("Write a short brief first.");
  return ideateSeries(brief.trim(), await keys());
}

export async function createSeries(fd: FormData) {
  const n = (k: string, d: number) => (Number.isFinite(Number(fd.get(k))) && String(fd.get(k) ?? "") !== "" ? Number(fd.get(k)) : d);
  const idea = {
    title: String(fd.get("title") ?? "").trim(),
    hook: String(fd.get("hook") ?? "").trim(),
    hooks: String(fd.get("hooks") ?? "").split("\n").map((x) => x.trim()).filter(Boolean),
    dayCounter: fd.get("dayCounter") === "on",
    angle: String(fd.get("angle") ?? "").trim(),
    captionStyle: String(fd.get("captionStyle") ?? "").trim(),
    hashtags: String(fd.get("hashtags") ?? "").split(/[\s,]+/).filter(Boolean),
    dayThemes: String(fd.get("dayThemes") ?? "").split("\n").map((x) => x.trim()).filter(Boolean),
  };
  const [sr] = await db
    .insert(t.jeeSeries)
    .values({
      name: String(fd.get("name") ?? "").trim() || idea.title || "New series",
      brief: String(fd.get("brief") ?? "").trim(),
      idea,
      subject: String(fd.get("subject") ?? "all"),
      minDifficulty: Math.max(5, Math.min(10, n("minDifficulty", 8))),
      totalDays: Math.max(1, Math.min(365, n("totalDays", 30))),
      startDate: String(fd.get("startDate") ?? "") || todayIst(),
      dailyAt: String(fd.get("dailyAt") ?? "06:00").slice(0, 5),
      cta: String(fd.get("cta") ?? "").trim() || null,
      color: String(fd.get("color") ?? "#8b5cf6"),
      active: true,
    })
    .returning();
  refresh();
  redirect(`/jee/series/${sr!.id}`);
}

export async function updateSeries(id: string, fd: FormData) {
  const [cur] = await db.select().from(t.jeeSeries).where(eq(t.jeeSeries.id, id));
  if (!cur) return;
  const kept = cur.idea as Record<string, unknown>;
  const dayLine = String(fd.get("dayLine") ?? "").trim().replace(/^day\s+\d*\s*of\s+/i, "").slice(0, 90);
  const idea = cur.autopilot ? { ...kept, dayLine: dayLine || kept.dayLine, angle: String(fd.get("angle") ?? kept.angle ?? ""), hashtags: String(fd.get("hashtags") ?? "").split(/[\s,]+/).filter(Boolean) } : {
    ...kept,
    title: String(fd.get("title") ?? ""),
    hook: String(fd.get("hook") ?? ""),
    hooks: String(fd.get("hooks") ?? "").split("\n").map((x) => x.trim()).filter(Boolean),
    dayCounter: fd.get("dayCounter") === "on",
    angle: String(fd.get("angle") ?? ""),
    hashtags: String(fd.get("hashtags") ?? "").split(/[\s,]+/).filter(Boolean),
  };
  await db
    .update(t.jeeSeries)
    .set({
      name: String(fd.get("name") ?? cur.name),
      idea,
      subject: String(fd.get("subject") ?? cur.subject),
      minDifficulty: Math.max(5, Math.min(10, Number(fd.get("minDifficulty") ?? cur.minDifficulty))),
      totalDays: Math.max(1, Math.min(365, Number(fd.get("totalDays") ?? cur.totalDays))),
      startDate: String(fd.get("startDate") ?? cur.startDate),
      dailyAt: String(fd.get("dailyAt") ?? cur.dailyAt).slice(0, 5),
      cta: String(fd.get("cta") ?? "").trim() || null,
      active: fd.get("active") === "on",
      updatedAt: new Date(),
    })
    .where(eq(t.jeeSeries.id, id));
  refresh();
}

export async function deleteSeries(id: string) {
  await db.delete(t.jeeSeries).where(eq(t.jeeSeries.id, id));
  refresh();
  redirect("/jee");
}

/** Make the next day of a series now (the worker picks the question and renders it). */
export async function makeNextDay(seriesId: string) {
  const [last] = await db.select({ day: t.jeeEpisodes.day }).from(t.jeeEpisodes).where(eq(t.jeeEpisodes.seriesId, seriesId)).orderBy(desc(t.jeeEpisodes.day)).limit(1);
  const [sr] = await db.select().from(t.jeeSeries).where(eq(t.jeeSeries.id, seriesId));
  if (!sr) return;
  const day = (last?.day ?? 0) + 1;
  if (day > sr.totalDays) return;
  await db.insert(t.jeeEpisodes).values({ seriesId, day, date: todayIst() }).onConflictDoNothing();
  refresh();
}
