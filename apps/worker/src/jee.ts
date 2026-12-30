/**
 * JEE Mains module, worker side:
 *  - ingest loop: discover every JEE Main paper -> read each page with Claude vision -> store questions
 *  - rate loop: solve every question independently, rate difficulty + visual potential
 *  - daily loop: at the set time (IST), pick the best unused question and queue a 3D reel
 *  - runJee: direct the 3D reel, voice it, render it
 */
import { shortCaption, shortenWaiting } from "./igcaption";
import { db, schema as t } from "@reels/db";
import { directJeeReel, discoverJeePapers, downloadPdf, extractQuestionsFromPages, findPaperPdf, rateQuestions, reelScore, sameAnswer, type ExtractedQuestion, type Keys } from "@reels/ai";
import { and, asc, desc, eq, gte, inArray, isNull, notInArray, sql } from "drizzle-orm";
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeLoop, postLoop, queueAuto } from "./autopilot";
import { insightsAsked, insightsLoop } from "./insights";
import { budget, RENDER, voiceUsd } from "./budget";
import { CONFIG, reelKeys, voicesUsed } from "./gen2";
import { accountVoices, BUNTY, nextVoice } from "./voices";

export type JeeCtx = {
  log: (...a: unknown[]) => void;
  loadKeys: () => Promise<Keys>;
  VIDEO: string;
  set: (id: string, v: Partial<typeof t.videos.$inferInsert>) => Promise<unknown>;
  renderJee: (videoId: string, reelId: string, stage: (s: string, p: number) => Promise<unknown>) => Promise<void>;
};


export async function jeeSettings() {
  const [s] = await db.select().from(t.jeeSettings).where(eq(t.jeeSettings.id, 1));
  if (s) return s;
  const [n] = await db.insert(t.jeeSettings).values({ id: 1 }).onConflictDoNothing().returning();
  return n ?? (await db.select().from(t.jeeSettings).where(eq(t.jeeSettings.id, 1)))[0]!;
}

const istNow = () => {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000);
  return { date: d.toISOString().slice(0, 10), hhmm: d.toISOString().slice(11, 16) };
};

// ------------------------------------------------------------------ ingest
let lastDiscovery = 0;
let extracting = false;
let rating = false;

async function discover(ctx: JeeCtx) {
  const found = await discoverJeePapers();
  if (!found.length) return;
  await db
    .insert(t.jeePapers)
    .values(found.map((p) => ({ slug: p.slug, year: p.year, dateLabel: p.dateLabel, shift: p.shift, sourceUrl: p.pageUrl })))
    .onConflictDoNothing();
  ctx.log(`jee: discovered ${found.length} papers`);
}

async function extractPaper(ctx: JeeCtx, paper: typeof t.jeePapers.$inferSelect, keys: Keys) {
  const work = join(tmpdir(), "jee", paper.slug);
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  try {
    const pdfUrl = await findPaperPdf(paper.sourceUrl);
    if (!pdfUrl) throw new Error("no PDF linked on the paper page");
    writeFileSync(join(work, "paper.pdf"), await downloadPdf(pdfUrl));
    const r = spawnSync("pdftoppm", ["-r", "110", "-png", join(work, "paper.pdf"), join(work, "p")], { encoding: "utf8" });
    if (r.status !== 0) throw new Error(`pdftoppm: ${r.stderr}`);
    const pages = readdirSync(work).filter((f) => /^p-\d+\.png$/.test(f)).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
    await db.update(t.jeePapers).set({ pages: pages.length, updatedAt: new Date() }).where(eq(t.jeePapers.id, paper.id));
    const label = `JEE Main ${paper.year} ${paper.dateLabel}${paper.shift ? ` Shift ${paper.shift}` : ""}`;
    // chunks of 2 pages + 1 look-ahead page, 3 chunks at a time
    const chunks: number[] = [];
    for (let i = 0; i < pages.length; i += 2) chunks.push(i);
    const results: ExtractedQuestion[][] = new Array(chunks.length);
    let next = 0;
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        while (next < chunks.length) {
          const k = next++;
          const i = chunks[k]!;
          const imgs = pages.slice(i, i + 3).map((f) => readFileSync(join(work, f)));
          const own = Math.min(2, imgs.length);
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              results[k] = await extractQuestionsFromPages(imgs, own, { paper: label, firstPage: i + 1, lastSubject: null }, keys);
              break;
            } catch (e) {
              if (attempt === 2) throw e;
              await new Promise((res) => setTimeout(res, 4000 * (attempt + 1)));
            }
          }
        }
      }),
    );
    // number per subject in reading order; drop duplicates from chunk overlaps
    const seen = new Set<string>();
    const count: Record<string, number> = { physics: 0, chemistry: 0, maths: 0 };
    const rows: (typeof t.jeeQuestions.$inferInsert)[] = [];
    for (const list of results) {
      for (const q of list ?? []) {
        const k = q.text.replace(/\s+/g, " ").slice(0, 90);
        if (seen.has(k)) continue;
        seen.add(k);
        count[q.subject] = (count[q.subject] ?? 0) + 1;
        rows.push({ paperId: paper.id, number: count[q.subject]!, subject: q.subject, kind: q.kind, text: q.text, options: q.options, answer: q.answer || null, figure: q.figure || null, page: q.page });
      }
    }
    if (!rows.length) throw new Error("no questions found in the PDF");
    for (let i = 0; i < rows.length; i += 50) await db.insert(t.jeeQuestions).values(rows.slice(i, i + 50)).onConflictDoNothing();
    await db.update(t.jeePapers).set({ status: "extracted", questionCount: rows.length, error: paper.error === "reread" ? "reread" : null, updatedAt: new Date() }).where(eq(t.jeePapers.id, paper.id));
    ctx.log(`jee: ${label}: ${rows.length} questions (${count.physics} P, ${count.chemistry} C, ${count.maths} M)`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

async function extractLoop(ctx: JeeCtx) {
  if (extracting) return;
  extracting = true;
  try {
    const s = await jeeSettings();
    if (!s.ingestEnabled) return;
    if (Date.now() - lastDiscovery > 24 * 3600 * 1000) {
      lastDiscovery = Date.now();
      await discover(ctx).catch((e) => ctx.log("jee discover failed", e));
    }
    // papers left "extracting" by a restart go back in the queue
    await db.update(t.jeePapers).set({ status: "discovered" }).where(and(eq(t.jeePapers.status, "extracting"), sql`updated_at < now() - interval '30 minutes'`));
    // two papers at a time
    const papers = await db.select().from(t.jeePapers).where(eq(t.jeePapers.status, "discovered")).orderBy(desc(t.jeePapers.year), asc(t.jeePapers.slug)).limit(2);
    if (!papers.length) return;
    const keys = await ctx.loadKeys();
    if (!keys.anthropic) return;
    await Promise.all(
      papers.map(async (paper) => {
        await db.update(t.jeePapers).set({ status: "extracting", updatedAt: new Date() }).where(eq(t.jeePapers.id, paper.id));
        try {
          await extractPaper(ctx, paper, keys);
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          ctx.log(`jee: ${paper.slug} failed: ${msg}`);
          await db.update(t.jeePapers).set({ status: "failed", error: `${paper.error === "reread" ? "reread: " : ""}${msg}`.slice(0, 800), updatedAt: new Date() }).where(eq(t.jeePapers.id, paper.id));
        }
      }),
    );
  } finally {
    extracting = false;
  }
}

async function rateLoop(ctx: JeeCtx) {
  if (rating) return;
  rating = true;
  try {
    const s = await jeeSettings();
    if (!s.ingestEnabled) return;
    const keys = await ctx.loadKeys();
    if (!keys.anthropic) return;
    // newest papers first, so reels can start as soon as possible
    const batch = await db
      .select({ q: t.jeeQuestions, year: t.jeePapers.year })
      .from(t.jeeQuestions)
      .innerJoin(t.jeePapers, eq(t.jeeQuestions.paperId, t.jeePapers.id))
      .where(isNull(t.jeeQuestions.difficulty))
      .orderBy(desc(t.jeePapers.year), asc(t.jeeQuestions.paperId), asc(t.jeeQuestions.subject), asc(t.jeeQuestions.number))
      .limit(24);
    if (!batch.length) return;
    const groups = [batch.slice(0, 8), batch.slice(8, 16), batch.slice(16, 24)].filter((g) => g.length);
    await Promise.all(
      groups.map(async (g) => {
        let ratings: Awaited<ReturnType<typeof rateQuestions>> = [];
        try {
          ratings = await rateQuestions(g.map(({ q }) => ({ id: q.id, subject: q.subject, text: q.text, options: q.options, figure: q.figure })), keys);
        } catch (e) {
          ctx.log("jee rate failed", e instanceof Error ? e.message.slice(0, 200) : e);
          return;
        }
        for (const { q } of g) {
          const r = ratings.find((x) => x.id === q.id);
          if (!r) {
            // could not rate: park it (difficulty 0) instead of retrying forever
            await db.update(t.jeeQuestions).set({ difficulty: 0, visualScore: 0, reelScore: 0, rating: { failed: true } }).where(eq(t.jeeQuestions.id, q.id));
            continue;
          }
          const verified = q.answer ? sameAnswer(r.ourAnswer, q.answer) : null;
          await db
            .update(t.jeeQuestions)
            .set({
              chapter: r.chapter,
              concept: r.concept,
              difficulty: r.difficulty,
              visualScore: r.visualScore,
              verified,
              answer: q.answer || r.ourAnswer,
              reelScore: reelScore(r.difficulty, r.visualScore, verified === true),
              rating: { why: r.why, visualIdea: r.visualIdea, topperSeconds: r.topperSeconds, ourAnswer: r.ourAnswer },
              updatedAt: new Date(),
            })
            .where(eq(t.jeeQuestions.id, q.id));
        }
      }),
    );
    // papers whose questions are all rated
    await db.execute(sql`update jee_papers p set status = 'rated', updated_at = now()
      where p.status = 'extracted' and not exists (select 1 from jee_questions q where q.paper_id = p.id and q.difficulty is null)`);
  } finally {
    rating = false;
  }
}

// ------------------------------------------------------------------ daily pick
/** reel-friendly: the question and its options fit on a phone card (no paragraph-long options) */
export const REEL_FRIENDLY = sql`length(${t.jeeQuestions.text}) < 650 and length(coalesce(${t.jeeQuestions.options}::text, '')) < 260`;

/**
 * The hardest unused question that still makes a good reel. Difficulty first (harder is better),
 * then how well it can be shown in 3D. Verified answers are preferred; the floor relaxes only if
 * nothing at that level is left for the subject.
 */
export async function pickQuestion(minDifficulty: number, subject = "all", notChapters: string[] = []) {
  const subj = subject !== "all" ? eq(t.jeeQuestions.subject, subject as "physics" | "chemistry" | "maths") : undefined;
  const order = [desc(t.jeeQuestions.difficulty), desc(t.jeeQuestions.visualScore), desc(t.jeeQuestions.reelScore)];
  for (const [floor, verifiedOnly] of [[minDifficulty, true], [minDifficulty, false], [Math.max(6, minDifficulty - 1), true], [5, false]] as const) {
    const [q] = await db
      .select()
      .from(t.jeeQuestions)
      .where(and(isNull(t.jeeQuestions.usedAt), gte(t.jeeQuestions.difficulty, floor), gte(t.jeeQuestions.visualScore, 6), REEL_FRIENDLY, subj, notChapters.length ? sql`(${t.jeeQuestions.chapter} is null or ${notInArray(t.jeeQuestions.chapter, notChapters)})` : undefined, verifiedOnly ? eq(t.jeeQuestions.verified, true) : undefined))
      .orderBy(...order)
      .limit(1);
    if (q) return q;
  }
  return null;
}

/** Queue a JEE reel (a series day, or a one-off). */
export async function queueJeeReel(opts: { questionId?: string; seriesId?: string; day?: number } = {}) {
  const s = await jeeSettings();
  const series = opts.seriesId ? (await db.select().from(t.jeeSeries).where(eq(t.jeeSeries.id, opts.seriesId)))[0] : undefined;
  const q = opts.questionId ? (await db.select().from(t.jeeQuestions).where(eq(t.jeeQuestions.id, opts.questionId)))[0] : await pickQuestion(series?.minDifficulty ?? s.minDifficulty, series?.subject ?? "all");
  if (!q) return null;
  const label = series ? `${series.name} · Day ${opts.day}` : `JEE Main: ${q.concept ?? q.chapter ?? q.subject}`;
  const [video] = await db
    .insert(t.videos)
    .values({ format: "jee", brief: { jeeQuestionId: q.id, kind: "jee", seriesId: series?.id ?? null, day: opts.day ?? null }, script: { provider: "anthropic" }, renderStatus: "pending", stage: "Queued", progress: 0.01, caption: label })
    .returning();
  await db.update(t.jeeQuestions).set({ usedAt: new Date(), videoId: video!.id }).where(eq(t.jeeQuestions.id, q.id));
  if (series && opts.day) {
    const date = istNow().date;
    await db
      .insert(t.jeeEpisodes)
      .values({ seriesId: series.id, day: opts.day, date, questionId: q.id, videoId: video!.id })
      .onConflictDoUpdate({ target: [t.jeeEpisodes.seriesId, t.jeeEpisodes.day], set: { questionId: q.id, videoId: video!.id, date, updatedAt: new Date() } });
  }
  return video!.id;
}

/** IST days since a yyyy-mm-dd date (0 on the start date). */
const daysSince = (start: string, today: string) => Math.round((Date.parse(today) - Date.parse(start)) / 86_400_000);

/** Each active series makes its reel for today at its own time (3-4 series = 3-4 reels a day). */
async function dailyLoop(ctx: JeeCtx) {
  const s = await jeeSettings();
  if (!s.enabled) return;
  const now = istNow();
  const series = await db.select().from(t.jeeSeries).where(and(eq(t.jeeSeries.active, true), eq(t.jeeSeries.autopilot, false)));
  for (const sr of series) {
    if (now.hhmm < sr.dailyAt) continue;
    const day = daysSince(sr.startDate, now.date) + 1;
    if (day < 1 || day > sr.totalDays) continue;
    const [ep] = await db.select().from(t.jeeEpisodes).where(and(eq(t.jeeEpisodes.seriesId, sr.id), eq(t.jeeEpisodes.day, day)));
    if (ep) continue;
    // claim the day first so a restart cannot queue it twice
    const claimed = await db.insert(t.jeeEpisodes).values({ seriesId: sr.id, day, date: now.date }).onConflictDoNothing().returning();
    if (!claimed.length) continue;
    const id = await queueJeeReel({ seriesId: sr.id, day });
    ctx.log(id ? `jee: ${sr.name} day ${day} queued ${id}` : `jee: ${sr.name} day ${day}: no question left at difficulty ${sr.minDifficulty}`);
  }
}

/** Days requested from the dashboard ("Make next day now") get their question and reel here. */
async function episodeLoop(ctx: JeeCtx) {
  const open = await db
    .select()
    .from(t.jeeEpisodes)
    // a day with a question but no reel is one whose reel was deleted: leave it alone
    .where(sql`${t.jeeEpisodes.videoId} is null and ${t.jeeEpisodes.questionId} is null and ((${t.jeeEpisodes.updatedAt} = ${t.jeeEpisodes.createdAt} and ${t.jeeEpisodes.createdAt} < now() - interval '15 seconds') or ${t.jeeEpisodes.updatedAt} < now() - interval '1 hour')`)
    .limit(5);
  for (const ep of open) {
    const [sr] = await db.select().from(t.jeeSeries).where(eq(t.jeeSeries.id, ep.seriesId));
    const id = sr?.autopilot ? await queueAuto(sr, ep.day) : await queueJeeReel({ seriesId: ep.seriesId, day: ep.day });
    if (!id) {
      await db.update(t.jeeEpisodes).set({ updatedAt: new Date() }).where(eq(t.jeeEpisodes.id, ep.id));
      ctx.log(`jee: series day ${ep.day}: no question available yet`);
    } else ctx.log(`jee: series day ${ep.day} queued ${id}`);
  }
}

/** Papers read before the parser fixes came out thin (a handful of questions): read them again, once. */
async function requeueThinPapers(ctx: JeeCtx) {
  const thin = await db.select().from(t.jeePapers).where(sql`(status in ('extracted','rated') and question_count < 25 and coalesce(error,'') <> 'reread') or (status = 'failed' and (coalesce(error,'') not like 'reread%' or error like '%tool_choice%'))`);
  for (const p of thin) {
    await db.delete(t.jeeQuestions).where(eq(t.jeeQuestions.paperId, p.id));
    await db.update(t.jeePapers).set({ status: "discovered", questionCount: 0, error: "reread", updatedAt: new Date() }).where(eq(t.jeePapers.id, p.id));
  }
  if (thin.length) ctx.log(`jee: re-reading ${thin.length} papers`);
}

export function startJee(ctx: JeeCtx) {
  void requeueThinPapers(ctx).catch(() => undefined);
  const safe = (f: (c: JeeCtx) => Promise<void>) => () => void f(ctx).catch((e) => ctx.log("jee loop error", e instanceof Error ? e.message : e));
  setInterval(safe(extractLoop), 20_000);
  setInterval(safe(rateLoop), 15_000);
  setInterval(safe(dailyLoop), 60_000);
  setInterval(safe(episodeLoop), 20_000);
  // Generator 2.0 reels made daily, posted to Instagram once approved
  setInterval(safe(makeLoop), 30_000);
  // first the captions, then posting
  void shortenWaiting(ctx)
    .catch((e) => ctx.log("captions", e instanceof Error ? e.message : e))
    .finally(() => setInterval(safe(postLoop), 20_000));
  // views, reach and likes, to learn the best posting times
  setInterval(safe(insightsLoop), 15 * 60_000);
  setInterval(safe(insightsAsked), 15_000);
  setTimeout(safe(insightsLoop), 30_000);
  setTimeout(safe(extractLoop), 3_000);
  setTimeout(safe(dailyLoop), 10_000);
}

// ------------------------------------------------------------------ the reel
export async function runJee(ctx: JeeCtx, videoId: string) {
  const video = (await db.query.videos.findFirst({ where: eq(t.videos.id, videoId) }))!;
  const brief = (video.brief ?? {}) as { jeeQuestionId?: string; approved?: boolean; seriesId?: string | null; day?: number | null; /** queued by the autopilot */ auto?: boolean };
  const reelId = video.reelId ?? `jee-${videoId.slice(0, 8)}`;
  const dir = join(ctx.VIDEO, "public", "reels", reelId);
  mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  const stage = (s: string, p: number) => {
    ctx.log(`${videoId.slice(0, 8)} +${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
    return ctx.set(videoId, { stage: s, progress: p }).then(undefined, () => undefined);
  };
  await ctx.set(videoId, { reelId, stage: "Reading the question", progress: 0.04 });
  const [row] = await db
    .select({ q: t.jeeQuestions, p: t.jeePapers })
    .from(t.jeeQuestions)
    .innerJoin(t.jeePapers, eq(t.jeeQuestions.paperId, t.jeePapers.id))
    .where(eq(t.jeeQuestions.id, brief.jeeQuestionId ?? ""));
  if (!row) throw new Error("JEE question not found");
  const { q, p } = row;
  const s = await jeeSettings();
  const source = `JEE Main ${p.year} · ${p.dateLabel}${p.shift ? ` · Shift ${p.shift}` : ""}`;
  // a script already directed for this video (restart, re-render) is reused, not paid for again
  let script = (video.script as { shots?: unknown[] } | null)?.shots?.length ? (video.script as Record<string, unknown>) : null;
  if (!script) {
    await stage("Directing the 3D scene", 0.1);
    const money = await budget(videoId);
    const keys = reelKeys(await ctx.loadKeys(), money.inr);
    const rating = (q.rating ?? {}) as { concept?: string; why?: string; visualIdea?: string; topperSeconds?: number };
    const sr = brief.seriesId ? (await db.select().from(t.jeeSeries).where(eq(t.jeeSeries.id, brief.seriesId)))[0] : undefined;
    const idea = (sr?.idea ?? {}) as { title?: string; hook?: string; hooks?: string[]; angle?: string; dayThemes?: string[]; dayCounter?: boolean; dayLine?: string; hashtags?: string[] };
    const line = sr && brief.day && idea.dayCounter !== false ? idea.dayLine : undefined;
    const fill = (x: string) => x.replace(/\{day\}/g, String(brief.day ?? 1)).replace(/\{total\}/g, String(sr?.totalDays ?? ""));
    const cta = sr?.cta || s.cta;
    const plan = await directJeeReel({
      series:
        sr && brief.day
          ? {
              title: idea.title ?? sr.name,
              day: brief.day,
              total: sr.totalDays,
              // rotate through the series' hook lines so every day opens differently
              hook: ((h) => (h ? fill(h) : undefined))(idea.hooks?.length ? idea.hooks[(brief.day - 1) % idea.hooks.length] : idea.hook),
              angle: idea.angle,
              dayCounter: idea.dayCounter !== false,
              line,
            }
          : null,
      question: { source, year: p.year, subject: q.subject, text: q.text, options: q.options ?? [], answer: q.answer ?? "", figure: q.figure, kind: q.kind },
      rating: { ...rating, concept: q.concept ?? rating.concept },
      cta,
      keys,
      money: () => money.left() - RENDER["3d"] - voiceUsd(800),
    });
    // autopilot reels in a row do not sound the same
    const voice = brief.auto && keys.elevenlabs ? nextVoice(await accountVoices(keys.elevenlabs.key, CONFIG.voices), "any", false, await voicesUsed()) : undefined;
    const igCaption = shortCaption({ hook: plan.hook || plan.title, day: line ? { day: brief.day!, line } : undefined, subject: q.subject, topic: plan.title, chapter: q.chapter, pyq: true, keyword: s.ctaKeyword, bio: "Mock paper", tags: idea.hashtags });
    script = {
      id: reelId,
      format: "jee",
      aspect: "9:16",
      title: plan.title,
      voiceId: voice?.id ?? (s.voiceId || BUNTY),
      ...(voice ? { voice: { id: voice.id, name: voice.name, at: new Date().toISOString() } } : {}),
      language: s.language,
      voiceSettings: { stability: 0.45, style: 0.3, speed: 1.12 },
      theme: plan.theme,
      question: { source, subject: q.subject, text: q.text, options: q.options ?? [], answer: (q.answer ?? "").toLowerCase(), kind: q.kind },
      cta: { text: cta, keyword: s.ctaKeyword, handle: s.handle },
      world: plan.world,
      shots: plan.shots,
    };
    await ctx.set(videoId, { script, scriptBy: plan.by, caption: sr && brief.day ? `${sr.name} · Day ${brief.day}: ${plan.title}` : plan.title, commentKeyword: s.ctaKeyword, igCaption });
  }
  script.id = reelId;
  writeFileSync(join(dir, "script.json"), JSON.stringify(script, null, 2));
  await ctx.renderJee(videoId, reelId, stage);
}

void inArray;
