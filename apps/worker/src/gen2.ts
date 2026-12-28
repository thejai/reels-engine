/**
 * Generator 2.0, worker side. Two short jobs around one human choice:
 *   1. question -> Claude solves and writes the concept (a second solve runs beside it) -> a preview of every pattern -> status "storyboard"
 *   2. the user picks a pattern -> status "approved" -> ElevenLabs voice + render -> mp4 + Instagram caption
 * Drawing and voice live in packages/generator2 (Python + headless Chrome).
 */
import { addVoiceChars, JEE_MAX_WORDS, RATES, checkAnswer, repairConcept, reviewConcept, solveBlind, toEnglish, writeConcept, writeEnglish, type Gen2Check, type Gen2Concept, type Gen2English, type Gen2Guide, type Gen2Question, type Keys } from "@reels/ai";
import { db, schema as t } from "@reels/db";
import { ensureBrowser } from "@remotion/renderer";
import { eq, sql } from "drizzle-orm";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { askedLine, countAsked, type Asked } from "./asked";
import { autoPattern, restedPatterns, skipReel } from "./autopilot";
import { budget, RENDER, voiceUsd } from "./budget";
import { whatWorked } from "./insights";
import { jeeSettings, type JeeCtx } from "./jee";
import { accountVoices, BUNTY, nextVoice, type Voice } from "./voices";
// @ts-expect-error plain JavaScript, shared with the 3D generator
import { speakable as speakableJs } from "../../../packages/video/scripts/speak.mjs";

const speakable = speakableJs as (text: string) => string;

const HOME = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "packages", "generator2");
const PYTHON = join(HOME, ".venv", "bin", "python");
export const CONFIG = JSON.parse(readFileSync(join(HOME, "generator.json"), "utf8")) as { id: string; name: string; patterns: { id: string; name: string; voices: string }[]; voices: Voice[] };

export type Gen2Brief = { kind: "gen2"; question: Gen2Question; pattern?: string | null; /** "en": the whole reel in English */ lang?: string | null; jeeQuestionId?: string | null; seriesId?: string | null; day?: number | null; /** made by the autopilot: it chooses the pattern itself */ auto?: boolean; /** script and voice as in the 3D reels, drawn by Generator 2.0 */ classic?: boolean };
export type Gen2Script = { generator: string; reel: Gen2Concept["reel"]; visuals: string; check: Gen2Check; /** how often this type came in JEE Main; the reel opens with it */ asked?: Asked | null; english?: Gen2English; /** written in English from the start */ onlyEnglish?: boolean; /** script and voice as in the 3D reels */ classic?: boolean; voice?: { id: string; name?: string; at: string } };
export const isGen2 = (brief: unknown): brief is Gen2Brief => (brief as { kind?: string } | null)?.kind === "gen2";

/** Up to ₹90 a reel Sonnet writes it: with Opus, writing alone costs more than that allows. Above, the model chosen in Settings. */
export const reelKeys = (keys: Keys, inr: number): Keys => {
  const model = process.env.JEE_REEL_MODEL ?? (inr < 90 ? "claude-sonnet-5-6" : null);
  return model && keys.anthropic ? { ...keys, anthropic: { ...keys.anthropic, model } } : keys;
};

/** Characters the voice will read in this pattern: day and count openings, extra scenes and the closing line included. */
export function spokenChars(reel: Gen2Concept["reel"], pattern: string): number {
  const over = ((reel.patterns?.[pattern] as { scenes?: Record<string, { lines?: { say: string }[] }> } | undefined)?.scenes ?? {}) as Record<string, { lines?: { say: string }[] }>;
  const lines = [...reel.scenes.flatMap((s, i) => over[i]?.lines ?? s.lines), ...(pattern === "mistake" ? (reel.mistake?.lines ?? []) : pattern === "formula" ? (reel.lab?.lines ?? []) : []), reel.cta, ...(reel.cta.more ?? [])];
  return 170 + lines.reduce((n, l) => n + l.say.length + 1, 0);
}

/** Every spoken line of a reel changed by `f`; captions stay. */
export function sayAll<T>(reel: T, f: (text: string) => string): T {
  const walk = (x: unknown): unknown =>
    Array.isArray(x) ? x.map(walk) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === "say" && typeof v === "string" ? f(v) : walk(v)])) : x;
  return walk(reel) as T;
}

/** Patterns that suit the old script: Chat and Story tell it in their own words, Formula Lab needs extra lines for its slider. */
const LOOKS = CONFIG.patterns.map((p) => p.id).filter((p) => !["chat", "story", "formula"].includes(p));

const guide = (): Gen2Guide => {
  const ex = join(HOME, "examples", "bernoulli-valve");
  return {
    rules: readFileSync(join(HOME, "RULES.md"), "utf8"),
    api: readFileSync(join(HOME, "engine", "visuals.js"), "utf8"),
    example: `reel:\n${JSON.stringify(JSON.parse(readFileSync(join(ex, "reel.json"), "utf8")))}\n\nvisuals:\n${readFileSync(join(ex, "visuals.js"), "utf8")}`,
  };
};

let browser: string | null = null;
async function browserPath() {
  if (browser) return browser;
  const set = process.env.GEN2_BROWSER || process.env.REMOTION_BROWSER_EXECUTABLE;
  if (set) return (browser = set);
  const b = await ensureBrowser();
  if (!("path" in b)) throw new Error("no Chrome found for Generator 2.0");
  return (browser = b.path);
}

/** Run generator.py without blocking the worker; it prints "PROGRESS 0.42" while rendering. */
async function generator(args: string[], timeoutS: number, onProgress?: (p: number) => void, elevenKey?: string, voiceModel?: string): Promise<{ ok: boolean; err: string }> {
  if (!existsSync(PYTHON)) throw new Error("Generator 2.0 is not set up on this worker: run packages/generator2/setup.sh");
  // the child draws AI-written animation code: it gets a clean environment, without database or API keys
  const env: Record<string, string> = { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "/tmp", LANG: "C.UTF-8", PYTHONUNBUFFERED: "1", GEN2_BROWSER: await browserPath() };
  // generator.py hands the key to the voice step only, never to the browser
  if (elevenKey) env.ELEVENLABS_API_KEY = elevenKey;
  if (voiceModel) env.ELEVENLABS_MODEL = voiceModel;
  if (elevenKey && process.env.ELEVENLABS_BASE_URL) env.ELEVENLABS_BASE_URL = process.env.ELEVENLABS_BASE_URL;
  if (process.env.GEN2_TABS) env.GEN2_TABS = process.env.GEN2_TABS;
  let out = "";
  const done = await new Promise<{ ok: boolean; err: string }>((resolve, reject) => {
    const c = spawn(PYTHON, [join(HOME, "generator.py"), ...args], { cwd: HOME, env: env as NodeJS.ProcessEnv, detached: true });
    let err = "";
    // a drawing with an endless loop must not hang the worker: stop the whole process group
    const timer = setTimeout(() => {
      err += `\nstopped after ${timeoutS} s: the animation is too slow or never ends`;
      try {
        process.kill(-c.pid!, "SIGKILL");
      } catch {
        /* already gone */
      }
    }, timeoutS * 1000);
    c.stdout.on("data", (d: Buffer) => {
      out += d.toString();
      const p = [...d.toString().matchAll(/PROGRESS ([\d.]+)/g)].at(-1);
      if (p) onProgress?.(Number(p[1]));
    });
    c.stderr.on("data", (d: Buffer) => (err = (err + d.toString()).slice(-4000)));
    c.on("error", (e) => (clearTimeout(timer), reject(e)));
    c.on("close", (code) => (clearTimeout(timer), resolve({ ok: code === 0, err: err.trim() })));
  });
  // paid for even when the render fails afterwards
  for (const m of out.matchAll(/ELEVENLABS_CHARS (\d+)/g)) addVoiceChars(Number(m[1]));
  return done;
}

export async function voicesUsed() {
  const rows = await db.select({ id: sql<string>`script->'voice'->>'id'`, at: sql<string>`max(script->'voice'->>'at')` }).from(t.videos).where(sql`script->'voice'->>'id' is not null`).groupBy(sql`script->'voice'->>'id'`);
  return new Map(rows.map((r) => [r.id, r.at]));
}

const bioOf = (cta: Gen2Concept["reel"]["cta"]) => cta.more?.find((l) => l.show === "bio")?.offer;
const igText = ({ post, cta }: Gen2Concept["reel"], s: { ctaKeyword: string; handle: string }, asked: string) =>
  [post.hook, asked, post.value, post.question, post.follow, [s.ctaKeyword ? `💬 Comment "${s.ctaKeyword}" for the full mock paper${bioOf(cta) ? "s" : " · 🔗 link in bio"}` : "", bioOf(cta) ? `🔗 ${bioOf(cta)}: link in bio` : "", s.handle].filter(Boolean).join("\n"), post.hashtags].filter(Boolean).join("\n\n");

export async function runGen2(ctx: JeeCtx, videoId: string) {
  const video = (await db.query.videos.findFirst({ where: eq(t.videos.id, videoId) }))!;
  const brief = video.brief as unknown as Gen2Brief;
  const reelId = video.reelId ?? `gen2-${videoId.slice(0, 8)}`;
  const dir = join(tmpdir(), "gen2", reelId);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  let last = "";
  const stage = (s: string, p: number) => {
    if (!s.startsWith("Rendering ")) ctx.log(`${videoId.slice(0, 8)} +${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
    last = s;
    return ctx.set(videoId, { stage: s, progress: p }).then(undefined, () => undefined);
  };
  // long AI calls: keep the heartbeat fresh, or another replica takes the job after 10 minutes
  const beat = setInterval(() => void ctx.set(videoId, { stage: last }).then(undefined, () => undefined), 60_000);
  try {
    await ctx.set(videoId, { reelId });
    const s = await jeeSettings();
    const money = await budget(videoId);
    const [sr] = brief.seriesId && brief.day ? await db.select().from(t.jeeSeries).where(eq(t.jeeSeries.id, brief.seriesId)) : [];
    const idea = (sr?.idea ?? {}) as { title?: string; dayCounter?: boolean; hashtags?: string[]; dayLine?: string; angle?: string };
    const card = sr && idea.dayLine && idea.dayCounter !== false ? { day: brief.day!, line: idea.dayLine } : undefined;
    const firstLine = card ? `Day ${card.day} of ${card.line.replace(/\*/g, "")} 🔥\n\n` : "";
    const classic = !!brief.classic && brief.lang !== "en";
    const put = (c: Gen2Concept & { asked?: Asked | null }) => {
      // the 3D generator's pronunciation, speed, short breaths and five-second countdown
      const reel = classic ? { ...sayAll(c.reel, speakable), classic: { speed: 1.12, timer: 5 } } : c.reel;
      writeFileSync(join(dir, "reel.json"), JSON.stringify({ ...reel, asked: c.asked, series: card, cta: { ...reel.cta, handle: s.handle, keyword: s.ctaKeyword } }));
      writeFileSync(join(dir, "visuals.js"), c.visuals);
    };
    let script = (video.script as unknown as Gen2Script | null)?.reel ? (video.script as unknown as Gen2Script) : null;

    if (!script) {
      const keys = reelKeys(await ctx.loadKeys(), money.inr);
      const onlyEnglish = !!brief.auto && brief.lang === "en";
      // a bank question whose key was confirmed by an independent solve does not need another one
      const [bank] = brief.auto && brief.jeeQuestionId ? await db.select({ verified: t.jeeQuestions.verified, concept: t.jeeQuestions.concept, rating: t.jeeQuestions.rating }).from(t.jeeQuestions).where(eq(t.jeeQuestions.id, brief.jeeQuestionId)) : [];
      const known = bank?.verified && brief.question.answer ? brief.question.answer : undefined;
      // kept for what is still to come: voice, drawing, and the count and second solve that run beside the writing
      let later = voiceUsd(money.inr < 60 ? 1200 : 1650) + RENDER.gen2 + 0.018 + (known ? 0 : 0.04);
      const forClaude = () => money.left() - later;
      const g: Gen2Guide = { ...guide(), money: forClaude, known, english: onlyEnglish, maxSay: money.inr < 60 ? 850 : undefined, patterns: brief.auto ? await restedPatterns(classic ? LOOKS : CONFIG.patterns.map((p) => p.id)) : undefined };
      if (classic) {
        const worked = await whatWorked().catch(() => "");
        const n = (bank?.rating ?? {}) as { concept?: string; why?: string; visualIdea?: string; topperSeconds?: number };
        g.classic = { words: card ? JEE_MAX_WORDS - 12 : JEE_MAX_WORDS, notes: [bank ? `concept: ${bank.concept ?? n.concept ?? ""}; trap: ${n.why ?? ""}; visual idea: ${n.visualIdea ?? ""}; topper time: ${n.topperSeconds ?? 10} s` : "", worked].filter(Boolean).join("\n") || undefined };
      }
      const q: Gen2Question = {
        ...brief.question,
        cta: { text: sr?.cta || s.cta, keyword: s.ctaKeyword },
        series: sr && idea.dayCounter !== false ? { title: idea.title || sr.name, day: brief.day!, total: sr.totalDays, hashtags: idea.hashtags ?? [], line: idea.dayLine, angle: idea.angle } : undefined,
      };
      await stage("Solving the question and writing the concept", 0.08);
      const [first, blind] = await Promise.all([
        writeConcept(q, g, keys),
        known ? null : solveBlind(q, keys).catch((e) => (ctx.log("gen2 blind solve", e instanceof Error ? e.message : e), null)),
      ]);
      let concept = first;
      // runs beside the checks and the drawing; without it the reel simply starts as usual
      const counting = countAsked(q, `${first.reel.analysis.topic}: ${first.reel.analysis.key_idea}`, brief.jeeQuestionId, keys).catch((e) => (ctx.log("gen2 asked count", e instanceof Error ? e.message : e), null));
      await stage("Checking the answer", 0.45);
      later = voiceUsd(money.inr < 60 ? 1200 : 1650) + RENDER.gen2 + 0.018;
      let check = await checkAnswer(q, concept.reel.question.answer, blind, keys, forClaude);
      if (known && check.ok) check = { ...check, note: "The official key, an independent solve and this reel agree." };
      if (!check.ok && check.other && forClaude() > 0.12) {
        // two answers: solve once more knowing about the doubt, then check again
        await stage("Answers differ, solving again", 0.5);
        concept = await writeConcept(q, g, keys, `Two earlier attempts at this question gave different answers (${check.answer} and ${check.other}). Solve it very carefully from first principles before you write.`);
        check = await checkAnswer(q, concept.reel.question.answer, blind, keys, forClaude);
      }
      // the exact length is known now
      later = voiceUsd(Math.max(...(g.patterns ? [concept.reel.recommend.pattern] : CONFIG.patterns.map((p) => p.id)).map((p) => spokenChars(concept.reel, p)))) + RENDER.gen2 + 0.018;
      const draw = async () => {
        put(concept);
        return generator(["patterns", dir, ...(g.patterns ? ["--only", concept.reel.recommend.pattern] : [])], 480);
      };
      await stage("Drawing the patterns", 0.62);
      let r = await draw();
      for (let i = 0; !r.ok && i < 3; i++) {
        ctx.log(`${videoId.slice(0, 8)} preview problems: ${r.err.slice(0, 500)}`);
        await stage(`Fixing the animation (${i + 1})`, 0.7);
        concept = await repairConcept(q, concept, r.err, g, keys);
        r = await draw();
      }
      if (!r.ok) throw new Error(`the animation could not be drawn: ${r.err.slice(-700)}`);
      await stage("Looking at the result", 0.84);
      // looking at it is the one step that can be left out: only when it fits, and never for a doubtful answer
      // the voice of the 3D reels is the better ElevenLabs model: it comes before the second look
      const better3d = classic ? voiceUsd(spokenChars(concept.reel, concept.reel.recommend.pattern), false) - voiceUsd(spokenChars(concept.reel, concept.reel.recommend.pattern)) : 0;
      const review = check.ok && forClaude() - better3d > (brief.auto ? 0.045 : 0.085);
      if (!review) ctx.log(`${videoId.slice(0, 8)} not reviewed: ${check.ok ? `₹${money.inr} limit` : "answer in doubt"}`);
      const better = !review ? null : await reviewConcept(q, concept, ["patterns.jpg", "patterns-2.jpg"].map((f) => join(dir, "out", f)).filter(existsSync).map((f) => readFileSync(f)), g, keys).catch((e) => (ctx.log("gen2 review", e instanceof Error ? e.message : e), null));
      if (better) {
        const before = concept;
        concept = better;
        await stage("Improving the visuals", 0.92);
        if (!(await draw()).ok) {
          // the improvement does not draw: keep the version that did
          concept = before;
          await draw();
        }
      }
      // a repair or review may have touched the answer
      if (concept.reel.question.answer !== check.answer) check = await checkAnswer(q, concept.reel.question.answer, blind, keys, forClaude);
      for (const p of CONFIG.patterns) {
        const file = join(dir, "out", `preview-${p.id}.jpg`);
        if (!existsSync(file)) continue; // this pattern does not suit the question
        const data = readFileSync(file);
        await db.insert(t.jeePreviews).values({ videoId, pattern: p.id, data }).onConflictDoUpdate({ target: [t.jeePreviews.videoId, t.jeePreviews.pattern], set: { data, updatedAt: new Date() } });
      }
      await stage("Counting how often it was asked", 0.97);
      script = { generator: CONFIG.id, ...concept, check, asked: await counting, ...(classic ? { classic } : {}), ...(onlyEnglish ? { onlyEnglish, english: { texts: {}, labels: {} } } : {}) };
      const igCaption = firstLine + igText(concept.reel, s, askedLine(script.asked, onlyEnglish));
      await ctx.set(videoId, { script: script as unknown as Record<string, unknown>, scriptBy: `${CONFIG.name} · anthropic/${keys.anthropic?.model || "claude-opus-5-5"}`, caption: `${card ? `${sr!.name} · Day ${card.day}: ` : ""}${concept.reel.analysis.topic}`, igCaption, commentKeyword: s.ctaKeyword });
    }

    // the page may have been cancelled, or a pattern chosen, while we worked
    const now = (await db.query.videos.findFirst({ where: eq(t.videos.id, videoId) }))!;
    if (now.renderStatus === "failed") return; // cancelled by the user
    let pattern = CONFIG.patterns.find((p) => p.id === (now.brief as unknown as Gen2Brief).pattern);
    if (!pattern && (now.brief as unknown as Gen2Brief).auto) {
      if (script.check.ok) {
        const drawn = (await db.select({ p: t.jeePreviews.pattern }).from(t.jeePreviews).where(eq(t.jeePreviews.videoId, videoId))).map((x) => x.p);
        const id = await autoPattern(drawn, script.reel.recommend.pattern);
        pattern = CONFIG.patterns.find((p) => p.id === id);
        if (pattern) await db.update(t.videos).set({ brief: sql`${t.videos.brief} || ${JSON.stringify({ pattern: pattern.id })}::jsonb` }).where(eq(t.videos.id, videoId));
      } else await skipReel(videoId, `The answer is in doubt: ${script.check.note}`);
    }
    if (!pattern) {
      await ctx.set(videoId, { renderStatus: "storyboard", stage: "Choose a pattern", progress: 1 });
      ctx.log(`${videoId.slice(0, 8)} patterns ready`);
      return;
    }

    put(script);
    const english = (now.brief as unknown as Gen2Brief).lang === "en" || !!script.onlyEnglish;
    const flags = english ? ["--english"] : [];
    if (english) {
      const keys = reelKeys(await ctx.loadKeys(), money.inr);
      const forClaude = () => money.left() - RENDER.gen2 - voiceUsd(1250);
      await stage("Writing the English version", 0.02);
      let en = script.english ?? (await writeEnglish(script, keys, undefined, forClaude));
      // English words are longer or shorter: draw this pattern once to be sure that everything still fits
      const draw = () => {
        const reel = toEnglish(script!.reel, en);
        writeFileSync(join(dir, "reel.en.json"), JSON.stringify({ ...reel, asked: script!.asked, series: card, cta: { ...reel.cta, handle: s.handle, keyword: s.ctaKeyword } }));
        return generator(["patterns", dir, "--english", "--only", pattern.id], 240);
      };
      let r = await draw();
      for (let i = 0; !r.ok && i < 2; i++) {
        ctx.log(`${videoId.slice(0, 8)} English version: ${r.err.slice(0, 300)}`);
        await stage(`Fitting the English text (${i + 1})`, 0.04);
        en = await writeEnglish(script, keys, { en, drawing: r.err }, forClaude);
        r = await draw();
      }
      if (!r.ok) throw new Error(`the English version could not be drawn: ${r.err.slice(-700)}`);
      script.english = en;
    }
    // the Instagram caption follows the language, unless someone has edited it
    if (script.english && !script.onlyEnglish) {
      const hi = firstLine + igText(script.reel, s, askedLine(script.asked, false));
      const enText = firstLine + igText(toEnglish(script.reel, script.english), s, askedLine(script.asked, true));
      if (now.igCaption === (english ? hi : enText)) await ctx.set(videoId, { igCaption: english ? enText : hi });
    }
    const eleven = (await ctx.loadKeys()).elevenlabs?.key;
    if (!eleven) throw new Error("Connect ElevenLabs in Settings to record the voice, then press Try again.");
    const speech = english && script.english ? toEnglish(script.reel, script.english) : script.reel;
    const voiceModel = money.voice(spokenChars(speech, pattern.id), RENDER.gen2);
    ctx.log(`${videoId.slice(0, 8)} ₹${(money.left() * RATES.usdInr).toFixed(1)} of ₹${money.inr} left, voice ${voiceModel}`);
    const [all, used] = await Promise.all([accountVoices(eleven, CONFIG.voices), voicesUsed()]);
    const gone: string[] = [];
    let r: { ok: boolean; err: string };
    for (;;) {
      // one fixed voice for the old script: the JEE settings' own, else Bunty
      const fixed = script.classic && !english ? [s.voiceId, BUNTY].find((id) => id && !gone.includes(id)) : undefined;
      const voice = fixed ? (all.find((v) => v.id === fixed) ?? { id: fixed, name: "JEE voice" }) : nextVoice(all, pattern.voices, english, used, gone);
      if (!voice) throw new Error("No ElevenLabs voice could be used. Add a Hindi or English voice to the ElevenLabs account.");
      const student = pattern.id === "chat" ? nextVoice(all, "male", english, used, [...gone, voice.id]) : undefined;
      // written down before the work starts, so a second reel started meanwhile takes another voice
      script.voice = { id: voice.id, name: voice.name, at: new Date().toISOString() };
      await ctx.set(videoId, { renderStatus: "voicing", script: script as unknown as Record<string, unknown> });
      await stage(`Recording the voice (${pattern.name}, ${voice.name})`, 0.05);
      let rendering = false;
      r = await generator(["make", dir, pattern.id, "--voice", voice.id, ...(student ? ["--student", student.id] : []), ...flags], 1800, (p) => {
        if (!rendering) void ctx.set(videoId, { renderStatus: "rendering" }).then(undefined, () => undefined);
        rendering = true;
        void stage(`Rendering ${pattern.name} ${Math.round(p * 100)}%`, 0.15 + p * 0.8);
      }, eleven, voiceModel);
      // a voice can be removed from the account or need a higher plan: take the next one
      const missing = !r.ok && r.err.match(/VOICE (\w+) cannot be used/)?.[1];
      if (!missing) break;
      ctx.log(`${videoId.slice(0, 8)} ${r.err.slice(-300)}`);
      gone.push(missing);
    }
    if (!r.ok) throw new Error(`render failed: ${r.err.slice(-900)}`);
    const mp4 = join(dir, "out", `${reelId}-${pattern.id}.mp4`);
    const jpg = join(dir, "thumb.jpg");
    const durationS = Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp4], { encoding: "utf8" }).stdout) || null;
    spawnSync("ffmpeg", ["-y", "-v", "error", "-ss", String((durationS ?? 40) * 0.2), "-i", mp4, "-frames:v", "1", "-vf", "scale=360:-1", "-q:v", "4", jpg]);
    const data = readFileSync(mp4);
    const thumb = existsSync(jpg) ? readFileSync(jpg) : null;
    await db.insert(t.videoFiles).values({ videoId, size: data.length, data, thumb }).onConflictDoUpdate({ target: t.videoFiles.videoId, set: { size: data.length, data, thumb } });
    await ctx.set(videoId, { renderStatus: "done", stage: "Ready", progress: 1, durationS, localPath: `${reelId}.mp4`, error: null });
    ctx.log(`${videoId.slice(0, 8)} done in ${((Date.now() - t0) / 1000).toFixed(0)}s (${pattern.name}, ${(data.length / 1e6).toFixed(1)} MB)`);
  } finally {
    clearInterval(beat);
    rmSync(dir, { recursive: true, force: true });
  }
}
