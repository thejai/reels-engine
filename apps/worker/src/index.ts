/**
 * Worker: claims queued reels (videos.render_status = 'pending'), then
 * script (auto-routed model) -> ElevenLabs voice -> Remotion render, reporting progress to the DB.
 * Rendered MP4s are stored in video_files so the web service can stream them.
 */
import { decryptToken } from "@reels/db/crypto";
import { db, pool, schema as t } from "@reels/db";
import { envKeys, formatById, generateScript, readProduct, type Keys, type ProviderChoice } from "@reels/ai";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { eq, sql } from "drizzle-orm";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { cpus } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const VIDEO = join(ROOT, "packages", "video");
const RENDERS = join(ROOT, "renders");
mkdirSync(RENDERS, { recursive: true });

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);
const set = (id: string, v: Partial<typeof t.videos.$inferInsert>) => db.update(t.videos).set(v).where(eq(t.videos.id, id));

async function loadKeys(): Promise<Keys> {
  const keys = envKeys();
  for (const c of await db.select().from(t.connectors).where(eq(t.connectors.enabled, true))) {
    try {
      keys[c.provider] = { key: decryptToken(c.keyEnc), model: c.model };
    } catch {
      log(`connector ${c.provider}: could not decrypt`);
    }
  }
  return keys;
}

async function claim() {
  const r = await pool.query(
    `update videos set render_status = 'voicing', stage = 'Starting', progress = 0.02, updated_at = now()
     where id = (select id from videos where render_status = 'pending' order by created_at for update skip locked limit 1)
     returning id`,
  );
  return (r.rows[0]?.id as string | undefined) ?? null;
}

async function run(videoId: string) {
  const video = await db.query.videos.findFirst({ where: eq(t.videos.id, videoId) });
  if (!video?.planId) throw new Error("video has no plan");
  const plan = await db.query.contentPlan.findFirst({ where: eq(t.contentPlan.id, video.planId) });
  if (!plan) throw new Error("plan missing");
  const strategy = await db.query.accountStrategy.findFirst({ where: eq(t.accountStrategy.accountId, plan.accountId) });
  const fmt = formatById(video.format)!;
  const reelId = video.reelId ?? `reel-${videoId.slice(0, 8)}`;
  const opts = (video.script ?? {}) as { provider?: ProviderChoice; model?: string };
  const keys = await loadKeys();

  // 1. script
  await set(videoId, { stage: "Reading product page", progress: 0.05, reelId });
  const product = plan.productUrl ? await readProduct(plan.productUrl).catch(() => undefined) : undefined;
  const script = await generateScript({
    format: video.format,
    provider: opts.provider ?? strategy?.scriptProvider ?? "auto",
    model: opts.model ?? strategy?.scriptModel,
    keys,
    idea: [plan.topic, plan.idea].filter(Boolean).join(" — "),
    product,
    keyword: video.commentKeyword ?? "FIZZ",
    onAttempt: (label) => void set(videoId, { stage: `Writing script (${label})`, progress: 0.1 }).then(undefined, () => undefined),
  });
  const voiceId = strategy?.voiceId && fmt.language === "hinglish" ? strategy.voiceId : fmt.defaultVoice;
  const full = { id: reelId, format: video.format, voiceId, language: fmt.language, ...script, shots: script.shots.map((s) => ({ ...s, badges: s.badges ?? undefined })) };
  const dir = join(VIDEO, "public", "reels", reelId);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "script.json"), JSON.stringify(full, null, 2));
  await set(videoId, { script: full, scriptBy: script.by, caption: script.title, stage: "Recording voiceover", progress: 0.25 });
  await db.update(t.contentPlan).set({ status: "scripted" }).where(eq(t.contentPlan.id, plan.id));

  // 2. voice
  const el = keys.elevenlabs?.key;
  const v = spawnSync("node", ["scripts/voice.mjs", reelId], {
    cwd: VIDEO,
    encoding: "utf8",
    env: { ...process.env, FORCE: "1", ...(el ? { ELEVENLABS_API_KEY: el } : process.env.ELEVENLABS_API_KEY || process.env.HTTPS_PROXY ? {} : { VOICE: "off" }) },
  });
  if (v.status !== 0) throw new Error(`voiceover failed: ${(v.stderr || v.stdout).slice(-500)}`);
  const timeline = JSON.parse(readFileSync(join(dir, "timeline.json"), "utf8")) as { totalFrames: number };

  const is3d = video.format === "3d-cartoon-story";
  // 3. render (bundle per job so the new audio is included)
  await set(videoId, { renderStatus: "rendering", stage: is3d ? "Preparing 3D renderer" : "Preparing renderer", progress: 0.32, durationS: timeline.totalFrames / 30 });
  log("bundling");
  const serveUrl = await bundle({ entryPoint: join(VIDEO, "src", "index.ts"), publicDir: join(VIDEO, "public") });
  const inputProps = { reelId, lowPower: true };
  log("selecting composition");
  const composition = await selectComposition({ serveUrl, id: "StoryReel", inputProps, browserExecutable: process.env.REMOTION_BROWSER_EXECUTABLE || null, chromiumOptions: { gl: "swangle" } });
  log(`rendering ${composition.durationInFrames} frames`);
  const out = join(RENDERS, `${reelId}.mp4`);
  let last = 0;
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    crf: 23,
    // 3D on CPU is the slow path: render at 720x1280 (Instagram plays it fine) to cut time ~2.3x
    scale: is3d ? 2 / 3 : 1,
    outputLocation: out,
    inputProps,
    browserExecutable: process.env.REMOTION_BROWSER_EXECUTABLE || null,
    chromiumOptions: { gl: "swangle" },
    concurrency: Math.max(1, Math.min(16, cpus().length - 2)),
    timeoutInMilliseconds: 120_000,
    onBrowserLog: () => undefined,
    onProgress: ({ progress, renderedFrames }) => {
      if (renderedFrames % 20 === 0) log(`frames ${renderedFrames}/${composition.durationInFrames}`);
      if (progress - last > 0.01) {
        last = progress;
        set(videoId, { stage: `Rendering frame ${renderedFrames}/${composition.durationInFrames}`, progress: 0.35 + progress * 0.6 }).then(undefined, () => undefined);
      }
    },
  });

  // 4. store
  const data = readFileSync(out);
  await db.insert(t.videoFiles).values({ videoId, size: data.length, data }).onConflictDoUpdate({ target: t.videoFiles.videoId, set: { size: data.length, data } });
  await set(videoId, { renderStatus: "done", stage: "Ready", progress: 1, localPath: `${reelId}.mp4`, error: null });
  await db.update(t.contentPlan).set({ status: "rendered" }).where(eq(t.contentPlan.id, plan.id));
  log(`done ${videoId} (${(data.length / 1e6).toFixed(1)} MB, script by ${script.by})`);
}

let busy = false;
async function tick() {
  if (busy) return;
  busy = true;
  try {
    let id: string | null;
    while ((id = await claim())) {
      log(`claimed ${id}`);
      try {
        await run(id);
      } catch (e) {
        log(`failed ${id}`, e);
        await set(id, { renderStatus: "failed", stage: "Failed", error: e instanceof Error ? e.message.slice(0, 1500) : String(e) });
      }
    }
  } catch (e) {
    log("poll error", e);
  } finally {
    busy = false;
  }
}

// reset jobs that were mid-flight when the worker restarted
await pool.query(`update videos set render_status = 'pending', stage = 'Queued (worker restarted)' where render_status in ('voicing', 'rendering')`);
setInterval(tick, 5000);
void tick();
const health = createServer((_, res) => res.end(JSON.stringify({ ok: true, busy })));
// Railway health checks use IPv6; fall back to IPv4 where IPv6 is unavailable
health.once("error", () => health.listen(Number(process.env.PORT ?? 8081), "0.0.0.0"));
health.listen(Number(process.env.PORT ?? 8081), "::");
log(`worker up, polling every 5s; ${cpus().length} cpus`);
void sql;
