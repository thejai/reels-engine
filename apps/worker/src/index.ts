/**
 * Worker: claims queued reels (videos.render_status = 'pending'), then
 * script (auto-routed model) -> ElevenLabs voice -> Remotion render, reporting progress to the DB.
 * Rendered MP4s are stored in video_files so the web service can stream them.
 */
import { decryptToken } from "@reels/db/crypto";
import { db, pool, schema as t } from "@reels/db";
import {
  characterSheetPrompt,
  downloadProductImage,
  envKeys,
  formatById,
  generateImage,
  generateScript,
  generateVisualScript,
  hasImageModel,
  imagePrompt,
  readProduct,
  researchProduct,
  type Keys,
  type ProductBrief,
  type ProviderChoice,
  type RefImage,
  BriefSchema2,
  directToon,
  researchTopic,
  resolveStyle,
  type TopicBrief,
  planToToonScript,
  PLATFORM,
  addVoiceChars,
  costOf,
  newMeter,
  withMeter,
  type Meter,
} from "@reels/ai";
import { renderFrames } from "@remotion/renderer";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { eq, sql } from "drizzle-orm";
import { budget, cpuMinutes, RENDER, voiceUsd } from "./budget";
import { isGen2, runGen2 } from "./gen2";
import { runJee, startJee, type JeeCtx } from "./jee";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { cpus } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const VIDEO = join(ROOT, "packages", "video");
const RENDERS = join(ROOT, "renders");
mkdirSync(RENDERS, { recursive: true });

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);
const PORT = Number(process.env.PORT ?? 8081);
/** new voiceover files are served by this process, so the bundle never has to be rebuilt per reel */
const ASSET_BASE = `http://127.0.0.1:${PORT}/files`;
const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE || null;
const chromiumOptions = { gl: "swangle" as const };
let serveUrlPromise: Promise<string> | null = null;
const getServeUrl = () =>
  (serveUrlPromise ??= (process.env.REMOTION_BUNDLE ? Promise.resolve(process.env.REMOTION_BUNDLE) : bundle({ entryPoint: join(VIDEO, "src", "index.ts"), publicDir: join(VIDEO, "public") }).then((u) => {
    log("bundle ready");
    return u;
  })));
// updated_at doubles as a heartbeat: with several worker replicas, only jobs silent for 10+ minutes are treated as abandoned
const set = (id: string, v: Partial<typeof t.videos.$inferInsert>) => db.update(t.videos).set({ ...v, updatedAt: new Date() }).where(eq(t.videos.id, id));

/** Characters left on the ElevenLabs account (null if it cannot be checked). */
/** Last balance seen, and when: used when ElevenLabs will not answer the check (the key may lack "user_read"). */
let knownCredits: { left: number; at: number } | null = null;
async function voiceCreditsLeft(key: string | undefined): Promise<number | null> {
  try {
    const res = await fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": key ?? "proxy-injected" } });
    if (!res.ok) {
      if (knownCredits && Date.now() - knownCredits.at < 10 * 60_000) return knownCredits.left;
      // the key cannot read the balance: a 2-character test line tells us whether any credits are left
      const probe = await fetch("https://api.elevenlabs.io/v1/text-to-speech/FZkK3TvQ0pjyDmT8fzIW?output_format=mp3_22050_32", {
        method: "POST",
        headers: { "xi-api-key": key ?? "proxy-injected", "content-type": "application/json" },
        body: JSON.stringify({ text: "ok", model_id: "eleven_multilingual_v2" }),
      });
      const body = probe.ok ? "" : await probe.text();
      if (!probe.ok && !body.includes("quota_exceeded")) {
        log(`voice credit check: HTTP ${res.status}, probe HTTP ${probe.status}`);
        return null;
      }
      knownCredits = { left: probe.ok ? 1_000_000 : 0, at: Date.now() };
      return knownCredits.left;
    }
    const d = (await res.json()) as { character_count?: number; character_limit?: number };
    const left = (d.character_limit ?? 0) - (d.character_count ?? 0);
    knownCredits = { left, at: Date.now() };
    return left;
  } catch {
    return knownCredits && Date.now() - knownCredits.at < 15 * 60_000 ? knownCredits.left : null;
  }
}
const QUOTA = "QUOTA:";

/** voice.mjs, with the characters it sent to ElevenLabs added to the running job's cost */
function voiceRun(reelId: string, opts: { cwd: string; encoding: "utf8"; env: NodeJS.ProcessEnv }) {
  const r = spawnSync("node", ["scripts/voice.mjs", reelId], opts);
  for (const m of String(r.stdout ?? "").matchAll(/ELEVENLABS_CHARS (\d+)/g)) addVoiceChars(Number(m[1]));
  return r;
}

/** add this run's cost to the video (a retry costs money too) */
async function saveCost(videoId: string, m: Meter, ms: number) {
  m.renderCpuMinutes += cpuMinutes(ms);
  const c = costOf(m);
  const prev = await db.query.videos.findFirst({ where: eq(t.videos.id, videoId), columns: { costPaise: true, cost: true } });
  const old = (prev?.cost ?? null) as { claudeUsd?: number; voiceUsd?: number; computeUsd?: number; totalUsd?: number; runs?: number } | null;
  const cost = {
    claudeUsd: (old?.claudeUsd ?? 0) + c.claudeUsd,
    voiceUsd: (old?.voiceUsd ?? 0) + c.voiceUsd,
    computeUsd: (old?.computeUsd ?? 0) + c.computeUsd,
    totalUsd: (old?.totalUsd ?? 0) + c.totalUsd,
    usdInr: c.usdInr,
    runs: (old?.runs ?? 0) + 1,
    last: { claude: m.claude, voiceChars: m.voiceChars, cpuMinutes: Math.round(m.renderCpuMinutes * 10) / 10 },
  };
  await db.update(t.videos).set({ costPaise: (prev?.costPaise ?? 0) + c.paise, cost }).where(eq(t.videos.id, videoId));
  log(`${videoId.slice(0, 8)} cost this run: $${c.totalUsd.toFixed(3)} (claude $${c.claudeUsd.toFixed(3)}, voice $${c.voiceUsd.toFixed(3)}, render $${c.computeUsd.toFixed(3)})`);
}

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
     where id = (select id from videos where render_status in ('pending', 'approved') order by created_at for update skip locked limit 1)
     returning id`,
  );
  return (r.rows[0]?.id as string | undefined) ?? null;
}

async function run(videoId: string) {
  const video = await db.query.videos.findFirst({ where: eq(t.videos.id, videoId) });
  if (!video) throw new Error("video not found");
  // Generator 2.0 writes and draws first; it needs the voice only once a pattern is chosen
  const drawing = isGen2(video.brief) && !video.brief.pattern;
  if (!drawing && (video.format === "toon" || video.format === "jee")) {
    // fail fast (before paying for a script) when the voice account is empty; these jobs restart by themselves later
    const left = await voiceCreditsLeft((await loadKeys()).elevenlabs?.key);
    if (left !== null && left < 900) throw new Error(`${QUOTA} ElevenLabs is out of credits (${Math.max(0, left)} characters left). Top up at elevenlabs.io; this reel will restart automatically.`);
  }
  if (isGen2(video.brief)) return runGen2(jeeCtx, videoId);
  if (video.format === "toon") return runToon(videoId);
  if (video.format === "jee") return runJee(jeeCtx, videoId);
  if (!video.planId) throw new Error("video has no plan");
  const legacyFormat = video.format; // narrowed: not "toon" (closures lose the narrowing)
  const plan = await db.query.contentPlan.findFirst({ where: eq(t.contentPlan.id, video.planId) });
  if (!plan) throw new Error("plan missing");
  const strategy = await db.query.accountStrategy.findFirst({ where: eq(t.accountStrategy.accountId, plan.accountId) });
  const fmt = formatById(video.format)!;
  const reelId = video.reelId ?? `reel-${videoId.slice(0, 8)}`;
  const opts = (video.script ?? {}) as { provider?: ProviderChoice; model?: string };
  const keys = await loadKeys();

  const dir = join(VIDEO, "public", "reels", reelId);
  mkdirSync(dir, { recursive: true });
  const progress = (stage: string, p: number) => set(videoId, { stage, progress: p }).then(undefined, () => undefined);
  const provider = opts.provider ?? strategy?.scriptProvider ?? "auto";
  const model = opts.model ?? strategy?.scriptModel;
  let keyword = (video.commentKeyword ?? "").trim().toUpperCase();
  const idea = [plan.topic, plan.idea].filter(Boolean).join(" — ");
  const voiceId = strategy?.voiceId && fmt.language === "hinglish" ? strategy.voiceId : fmt.defaultVoice;

  // 1. understand the product: real photo + researched brief (cached per URL)
  await set(videoId, { stage: "Reading product page", progress: 0.04, reelId });
  let brief: ProductBrief | null = null;
  let productRef: RefImage | null = null;
  let productTitle = "";
  if (plan.productUrl) {
    const cached = await db.query.products.findFirst({ where: eq(t.products.url, plan.productUrl) });
    if (cached) {
      productTitle = cached.title;
      brief = cached.brief as ProductBrief;
      if (cached.imageData) productRef = { data: cached.imageData, mime: cached.imageMime ?? "image/png", url: cached.imageUrl ?? undefined };
    } else {
      const facts = await readProduct(plan.productUrl);
      productTitle = facts.title;
      productRef = await downloadProductImage(facts);
      if (productRef) productRef.url = facts.images[0];
      await progress("Researching the product", 0.08);
      brief = await researchProduct(facts, keys, idea);
      await db
        .insert(t.products)
        .values({ url: plan.productUrl, title: facts.title, brief, imageData: productRef?.data ?? null, imageMime: productRef?.mime ?? null, imageUrl: productRef?.url ?? null })
        .onConflictDoNothing();
    }
    // products cached before image URLs were stored: look the photo URL up once
    if (productRef && !productRef.url) {
      const facts = await readProduct(plan.productUrl).catch(() => null);
      productRef.url = facts?.images[0];
      if (productRef.url) await db.update(t.products).set({ imageUrl: productRef.url }).where(eq(t.products.url, plan.productUrl));
    }
    if (productRef) writeFileSync(join(dir, "product.png"), productRef.data);
  }
  brief ??= {
    productName: "",
    category: "",
    whatItIs: "",
    problemItSolves: idea,
    keyIngredientsOrFeatures: [],
    howToUse: "",
    audience: strategy?.audience ?? "Indian adults",
    audiencePains: [],
    mechanism: "",
    hookIdeas: [],
    packagingLook: "",
    allowedClaims: [],
    avoidClaims: ["cures", "treats", "replaces medicine"],
    disclaimer: "Supplement hai, dawai nahi. Koi bimari ho to doctor se poochein.",
  };

  // comment keyword: the one typed in Studio, else the product's first word (ISABGOL, BIOTIN…)
  // the product title (Shopify title has no brand prefix), skipping generic words
  const generic = new Set(["THE", "AND", "FOR", "WITH", "FOUR", "ATOMS", "PACK", "NEW"]);
  if (!keyword)
    keyword = ((productTitle || brief.productName).split(/[^A-Za-z]+/).map((w) => w.toUpperCase()).find((w) => w.length > 2 && !generic.has(w)) ?? "LINK");
  if (keyword !== video.commentKeyword) await set(videoId, { commentKeyword: keyword });

  let full: Record<string, unknown>;
  let scriptBy: string;
  if (hasImageModel(keys)) {
    // 2a. AI visuals: script with per-shot image prompts, then every image generated in parallel
    await progress("Writing script", 0.14);
    const vs = await generateVisualScript({ format: video.format, brief, idea, keyword, provider, model, keys, onAttempt: (l) => void progress(`Writing script (${l})`, 0.14) });
    scriptBy = vs.by;
    let characterRef: RefImage | null = null;
    if (vs.character && vs.shots.some((x) => x.visual.showsCharacter)) {
      await progress("Designing the character", 0.24);
      const c = await generateImage(keys, characterSheetPrompt(video.format, vs.character));
      characterRef = { data: c.data, mime: c.mime, url: c.url };
      writeFileSync(join(dir, "character.png"), c.data);
    }
    let done = 0;
    await progress(`Drawing images 0/${vs.shots.length}`, 0.28);
    const paths: string[] = new Array(vs.shots.length);
    let next = 0;
    await Promise.all(
      Array.from({ length: Math.min(6, vs.shots.length) }, async () => {
        while (next < vs.shots.length) {
          const i = next++;
          const shot = vs.shots[i]!;
          const refs: RefImage[] = [];
          if (shot.visual.showsCharacter && characterRef) refs.push(characterRef);
          if (shot.visual.showsProduct && productRef) refs.push(productRef);
          const img = await generateImage(keys, imagePrompt(legacyFormat, vs, shot, brief!), refs);
          const name = `img-${String(i + 1).padStart(2, "0")}.${img.mime.includes("jpeg") ? "jpg" : "png"}`;
          writeFileSync(join(dir, name), img.data);
          paths[i] = `reels/${reelId}/${name}`;
          done++;
          void progress(`Drawing images ${done}/${vs.shots.length}`, 0.28 + (done / vs.shots.length) * 0.14);
        }
      }),
    );
    full = {
      id: reelId,
      format: video.format,
      voiceId,
      language: fmt.language,
      title: vs.title,
      disclaimer: vs.disclaimer || brief.disclaimer,
      keyword,
      shots: vs.shots.map((x, i) => ({ vo: x.vo, caption: x.caption, badges: x.badges ?? undefined, sfx: x.sfx, scene: { kind: "image", src: paths[i], camera: x.visual.camera }, visual: x.visual })),
    };
  } else {
    // 2b. no image model: built-in scenes, but always with THIS product's photo
    await progress("Writing script", 0.14);
    const script = await generateScript({
      format: video.format,
      provider,
      model,
      keys,
      idea: `${idea}${brief.productName ? ` | PRODUCT: ${JSON.stringify(brief)}` : ""}`,
      productImage: productRef ? `reels/${reelId}/product.png` : undefined,
      keyword,
      onAttempt: (l) => void progress(`Writing script (${l})`, 0.14),
    });
    scriptBy = script.by;
    full = { id: reelId, format: video.format, voiceId, language: fmt.language, ...script, keyword, shots: script.shots.map((x) => ({ ...x, badges: x.badges ?? undefined })) };
  }
  writeFileSync(join(dir, "script.json"), JSON.stringify(full, null, 2));
  await set(videoId, { script: full, scriptBy, caption: String(full.title ?? ""), stage: "Recording voiceover", progress: 0.44 });
  await db.update(t.contentPlan).set({ status: "scripted" }).where(eq(t.contentPlan.id, plan.id));

  // 2. voice
  const el = keys.elevenlabs?.key;
  const v = voiceRun(reelId, {
    cwd: VIDEO,
    encoding: "utf8",
    env: { ...process.env, FORCE: "1", ...(el ? { ELEVENLABS_API_KEY: el } : process.env.ELEVENLABS_API_KEY || process.env.HTTPS_PROXY ? {} : { VOICE: "off" }) },
  });
  if (v.status !== 0) throw new Error(`voiceover failed: ${(v.stderr || v.stdout).slice(-500)}`);
  const timeline = JSON.parse(readFileSync(join(dir, "timeline.json"), "utf8")) as { totalFrames: number };

  // 3. render: 3D shots composite pre-rendered clips, so every format renders in about a minute
  await set(videoId, { renderStatus: "rendering", stage: "Rendering", progress: 0.5, durationS: timeline.totalFrames / 30 });
  const serveUrl = await getServeUrl();
  const inputProps = { reelId, timeline, useClips: true, assetBase: ASSET_BASE, lowPower: true };
  const composition = await selectComposition({ serveUrl, id: "StoryReel", inputProps, browserExecutable, chromiumOptions });
  log(`rendering ${composition.durationInFrames} frames (${video.format})`);
  const out = join(RENDERS, `${reelId}.mp4`);
  let last = 0;
  const t0 = Date.now();
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    crf: 23,
    x264Preset: "veryfast",
    outputLocation: out,
    inputProps,
    browserExecutable,
    chromiumOptions,
    // more tabs than ~8 thrashes Railway's shared vCPUs (measured: 16 tabs was half the speed)
    concurrency: Math.max(1, Math.min(Number(process.env.RENDER_CONCURRENCY ?? 10), cpus().length)),
    timeoutInMilliseconds: 240_000,
    onBrowserLog: () => undefined,
    onProgress: ({ progress, renderedFrames }) => {
      if (progress - last > 0.02) {
        last = progress;
        set(videoId, { stage: `Rendering ${Math.round(progress * 100)}% (frame ${renderedFrames}/${composition.durationInFrames})`, progress: 0.5 + progress * 0.48 }).then(undefined, () => undefined);
      }
    },
  });
  log(`rendered in ${((Date.now() - t0) / 1000).toFixed(0)}s`);

  // 4. store
  const data = readFileSync(out);
  await db.insert(t.videoFiles).values({ videoId, size: data.length, data }).onConflictDoUpdate({ target: t.videoFiles.videoId, set: { size: data.length, data } });
  await set(videoId, { renderStatus: "done", stage: "Ready", progress: 1, localPath: `${reelId}.mp4`, error: null });
  await db.update(t.contentPlan).set({ status: "rendered" }).where(eq(t.contentPlan.id, plan.id));
  log(`done ${videoId} (${(data.length / 1e6).toFixed(1)} MB, script by ${scriptBy})`);
}

/** Product photo + researched brief, cached per URL. */
async function productFor(url: string, keys: Keys, idea: string, dir: string, onStage: (s: string) => void) {
  const cached = await db.query.products.findFirst({ where: eq(t.products.url, url) });
  let brief: ProductBrief;
  let photo: RefImage | null = null;
  if (cached) {
    brief = cached.brief as ProductBrief;
    if (cached.imageData) photo = { data: cached.imageData, mime: cached.imageMime ?? "image/png", url: cached.imageUrl ?? undefined };
  } else {
    const facts = await readProduct(url);
    photo = await downloadProductImage(facts);
    onStage("Researching the product");
    brief = await researchProduct(facts, keys, idea);
    await db.insert(t.products).values({ url, title: facts.title, brief, imageData: photo?.data ?? null, imageMime: photo?.mime ?? null, imageUrl: facts.images[0] ?? null }).onConflictDoNothing();
  }
  if (photo) writeFileSync(join(dir, "product.png"), photo.data);
  return { brief, hasPhoto: !!photo };
}

/** Code-drawn cartoon video from a brief: research -> direct -> voice -> render (pixel art in two passes). */
async function runToon(videoId: string) {
  const video = (await db.query.videos.findFirst({ where: eq(t.videos.id, videoId) }))!;
  const brief = BriefSchema2.parse(video.brief ?? {});
  const reelId = video.reelId ?? `toon-${videoId.slice(0, 8)}`;
  const dir = join(VIDEO, "public", "reels", reelId);
  mkdirSync(dir, { recursive: true });
  const t0job = Date.now();
  const stage = (s: string, p: number) => {
    if (!/^(Rendering|Drawing) /.test(s)) log(`${videoId.slice(0, 8)} +${((Date.now() - t0job) / 1000).toFixed(1)}s ${s}`);
    return set(videoId, { stage: s, progress: p }).then(undefined, () => undefined);
  };
  const keys = await loadKeys();
  await set(videoId, { reelId, stage: "Reading the brief", progress: 0.04 });

  // phase 2: an approved storyboard skips research/directing and renders exactly what the user approved
  const approvedScript = (video.brief as { approved?: boolean } | null)?.approved ? (video.script as { shots?: unknown[] } | null) : null;
  let style: ReturnType<typeof resolveStyle>;
  let script: ReturnType<typeof planToToonScript>;
  if (approvedScript?.shots?.length) {
    script = approvedScript as ReturnType<typeof planToToonScript>;
    style = script.style;
    script.id = reelId;
    await stage("Storyboard approved", 0.3);
  } else {
    let product: ProductBrief | null = null;
    let hasPhoto = false;
    if (brief.productUrl) {
      await stage("Reading product page", 0.06);
      ({ brief: product, hasPhoto } = await productFor(brief.productUrl, keys, brief.hook, dir, (s) => void stage(s, 0.1)));
    }
    let topic: TopicBrief | null = null;
    if (!product) {
      // not a product: research the topic itself (a place, a city, history, science...) so the video shows the real thing
      await stage("Researching the topic", 0.06);
      topic = await researchTopic(brief.hook, [brief.message, brief.audience].filter(Boolean).join(". "), keys);
      if (topic) await set(videoId, { brief: { ...brief, research: topic } as never });
    }
    await stage("Directing the shots", 0.16);
    const opts = (video.script ?? {}) as { provider?: ProviderChoice; model?: string };
    const plan = await directToon({ brief, product, topic, keys, provider: opts.provider ?? "auto", model: opts.model, onAttempt: (l) => void stage(`Directing the shots (${l})`, 0.16) });
    style = resolveStyle(brief, plan.format);
    // devotional reels default to a calm devotional narrator (Viraj); others to the reel voices
    const voiceId = brief.voiceId || (plan.format === "devotional" ? "uuyFQegRan8rpIQCGu9K" : brief.language === "english" ? "VynqN8qbEfEZNZlVOik7" : "FZkK3TvQ0pjyDmT8fzIW");
    const aspect = PLATFORM[brief.platform].aspect;
    script = planToToonScript(plan, { id: reelId, style, aspect, format: plan.format, voiceId, language: brief.language, productImage: hasPhoto ? `reels/${reelId}/product.png` : undefined });
    if (brief.cta && plan.format !== "devotional") script.keyword = brief.cta.split(/\s+/)[0]!.toUpperCase();
    const nextBrief = { ...brief, format: plan.format, style, ...(topic ? { research: topic } : {}) };
    if (brief.review) {
      // phase 1 ends here: the user reads/edits the script and the scene for every line, then approves
      await set(videoId, { script, scriptBy: plan.by, brief: nextBrief as never, caption: plan.title, commentKeyword: script.keyword ?? null, renderStatus: "storyboard", stage: "Storyboard ready: review and approve", progress: 0.3 });
      log(`${videoId.slice(0, 8)} storyboard ready`);
      return;
    }
    await set(videoId, { script, scriptBy: plan.by, brief: nextBrief as never, caption: plan.title, commentKeyword: script.keyword ?? null });
  }
  // every reel file the script points at must exist on THIS replica before the render starts
  if (JSON.stringify(script).includes(`reels/${reelId}/product.png`) && !existsSync(join(dir, "product.png"))) {
    if (brief.productUrl) await productFor(brief.productUrl, keys, brief.hook, dir, () => undefined).catch((e) => log("product photo restore", e instanceof Error ? e.message : e));
    if (!existsSync(join(dir, "product.png"))) {
      log(`${videoId.slice(0, 8)} product photo missing: using a blank so the render still finishes`);
      writeFileSync(join(dir, "product.png"), Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"));
    }
  }
  writeFileSync(join(dir, "script.json"), JSON.stringify(script, null, 2));
  await set(videoId, { stage: "Recording voiceover", progress: 0.34 });

  const el = keys.elevenlabs?.key;
  const v = voiceRun(reelId, {
    cwd: VIDEO,
    encoding: "utf8",
    env: { ...process.env, FORCE: "1", ...(el ? { ELEVENLABS_API_KEY: el } : process.env.ELEVENLABS_API_KEY || process.env.HTTPS_PROXY ? {} : { VOICE: "off" }) },
  });
  if (v.status !== 0) throw new Error(`voiceover failed: ${(v.stderr || v.stdout).slice(-500)}`);
  const timeline = JSON.parse(readFileSync(join(dir, "timeline.json"), "utf8")) as { totalFrames: number };

  await set(videoId, { renderStatus: "rendering", stage: "Animating", progress: 0.42, durationS: timeline.totalFrames / 30 });
  const serveUrl = await getServeUrl();
  const concurrency = Math.max(1, Math.min(Number(process.env.RENDER_CONCURRENCY ?? 10), cpus().length));
  const baseProps = { reelId, timeline, assetBase: ASSET_BASE };
  let inputProps: Record<string, unknown> = baseProps;
  if (style === "pixel") {
    // pass 1: scenes alone at 1/6 resolution, lossless, then upscaled with hard pixel edges
    const p1 = { ...baseProps, stageOnly: true };
    const c1 = await selectComposition({ serveUrl, id: "ToonReel", inputProps: p1, browserExecutable, chromiumOptions });
    await renderFrames({ composition: c1, serveUrl, inputProps: p1, browserExecutable, chromiumOptions, imageFormat: "png", scale: 1 / 6, concurrency, outputDir: join(dir, "px"), imageSequencePattern: "frame-[frame].[ext]", onStart: () => undefined, onFrameUpdate: (n) => void stage(`Drawing pixels ${Math.round((n / c1.durationInFrames) * 100)}%`, 0.42 + (n / c1.durationInFrames) * 0.2) });
    inputProps = { ...baseProps, pixelSource: `reels/${reelId}/px` };
  }
  const composition = await selectComposition({ serveUrl, id: "ToonReel", inputProps, browserExecutable, chromiumOptions });
  const out = join(RENDERS, `${reelId}.mp4`);
  let last = 0;
  const t0 = Date.now();
  await renderMedia({
    composition, serveUrl, codec: "h264", crf: 20, x264Preset: "veryfast", outputLocation: out, inputProps, browserExecutable, chromiumOptions, concurrency,
    // vector frames are drawn at 2/3 size (~2x faster) and upscaled to full HD with lanczos in the same encode;
    // pixel art is already a hard-edged upscale, so it stays at full size
    scale: style === "pixel" ? 1 : 2 / 3,
    ffmpegOverride: ({ type, args }) => {
      if (type !== "pre-stitcher" || style === "pixel") return args;
      const vf = args.indexOf("-vf");
      const filter = `scale=${composition.width}:${composition.height}:flags=lanczos`;
      if (vf >= 0) return args.map((a, i) => (i === vf + 1 ? filter : a));
      return [...args.slice(0, -1), "-vf", filter, args[args.length - 1]!];
    },
    timeoutInMilliseconds: 240_000,
    onBrowserLog: () => undefined,
    onProgress: ({ progress, renderedFrames }) => {
      if (progress - last > 0.02) {
        last = progress;
        void stage(`Rendering ${Math.round(progress * 100)}% (frame ${renderedFrames}/${composition.durationInFrames})`, 0.62 + progress * 0.36);
      }
    },
  });
  log(`toon rendered in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  const data = readFileSync(out);
  await db.insert(t.videoFiles).values({ videoId, size: data.length, data }).onConflictDoUpdate({ target: t.videoFiles.videoId, set: { size: data.length, data } });
  await set(videoId, { renderStatus: "done", stage: "Ready", progress: 1, localPath: `${reelId}.mp4`, error: null });
  if (video.planId) await db.update(t.contentPlan).set({ status: "rendered" }).where(eq(t.contentPlan.id, video.planId));
}

/** Voice + render a JEE 3D reel from public/reels/<reelId>/script.json. */
async function renderJee(videoId: string, reelId: string, stage: (s: string, p: number) => Promise<unknown>) {
  await stage("Recording voiceover", 0.3);
  const keys = await loadKeys();
  const el = keys.elevenlabs?.key;
  const scriptFile = join(VIDEO, "public", "reels", reelId, "script.json");
  const chars = (JSON.parse(readFileSync(scriptFile, "utf8")) as { shots: { vo: string; say?: string }[] }).shots.reduce((n, x) => n + (x.say || x.vo).length + 1, 0);
  const money = await budget(videoId);
  const env = { ...process.env, FORCE: "1", ELEVENLABS_MODEL: money.voice(chars, RENDER["3d"]), ...(el ? { ELEVENLABS_API_KEY: el } : process.env.ELEVENLABS_API_KEY || process.env.HTTPS_PROXY ? {} : { VOICE: "off" }) };
  const record = () => voiceRun(reelId, { cwd: VIDEO, encoding: "utf8", env });
  let v = record();
  if (v.status !== 0 && /voice_not_found|voice_not_available|voice_not_fine_tuned|voice_access|paid_plan_required|free_users_not_allowed/.test(v.stderr)) {
    // this voice left the account or needs a higher plan: Bunty reads it
    const sc = JSON.parse(readFileSync(scriptFile, "utf8")) as Record<string, unknown>;
    if (sc.voiceId !== "FZkK3TvQ0pjyDmT8fzIW") {
      log(`${videoId.slice(0, 8)} voice ${String(sc.voiceId)} cannot be used, Bunty reads this one`);
      const next = { ...sc, voiceId: "FZkK3TvQ0pjyDmT8fzIW", voice: { id: "FZkK3TvQ0pjyDmT8fzIW", name: "Bunty", at: new Date().toISOString() } };
      writeFileSync(scriptFile, JSON.stringify(next, null, 2));
      await set(videoId, { script: next });
      v = record();
    }
  }
  if (v.status !== 0) throw new Error(`voiceover failed: ${(v.stderr || v.stdout).slice(-500)}`);
  const tlPath = join(VIDEO, "public", "reels", reelId, "timeline.json");
  let timeline = JSON.parse(readFileSync(tlPath, "utf8")) as { totalFrames: number };
  // hard cap: reels stay at or under 50 s. Too long -> shorter timer + faster voice, voiced again once.
  const MAX_S = 50;
  const again = voiceUsd(chars, /flash|turbo/.test(env.ELEVENLABS_MODEL)) <= money.left() - RENDER["3d"];
  if (timeline.totalFrames / 30 > MAX_S && !again) log(`${videoId.slice(0, 8)} ${(timeline.totalFrames / 30).toFixed(1)} s: recording it again would go over ₹${money.inr}, so it stays`);
  if (timeline.totalFrames / 30 > MAX_S && again) {
    const scriptPath = join(VIDEO, "public", "reels", reelId, "script.json");
    const sc = JSON.parse(readFileSync(scriptPath, "utf8")) as { voiceSettings?: { speed?: number }; shots: { hold?: number }[] };
    const holds = sc.shots.reduce((a, x) => a + (x.hold ?? 0), 0);
    const dur = timeline.totalFrames / 30;
    let saved = 0;
    for (const x of sc.shots) if (x.hold && x.hold > 5) { saved += x.hold - 5; x.hold = 5; }
    const speech = dur - holds;
    const need = dur - saved - MAX_S + 0.5;
    const speed = sc.voiceSettings?.speed ?? 1.1;
    sc.voiceSettings = { ...(sc.voiceSettings ?? {}), speed: Math.min(1.25, need > 0 ? speed * (speech / Math.max(10, speech - need)) : speed) };
    writeFileSync(scriptPath, JSON.stringify(sc, null, 2));
    log(`${videoId.slice(0, 8)} ${dur.toFixed(1)} s is over ${MAX_S} s: timer -> 5 s, voice speed ${sc.voiceSettings.speed?.toFixed(2)}`);
    await set(videoId, { stage: "Tightening to 50 s", progress: 0.34 });
    const v2 = record();
    if (v2.status !== 0) throw new Error(`voiceover failed: ${(v2.stderr || v2.stdout).slice(-500)}`);
    timeline = JSON.parse(readFileSync(tlPath, "utf8")) as { totalFrames: number };
    // keep the script stored on the video in step with what was rendered
    await set(videoId, { script: JSON.parse(readFileSync(scriptPath, "utf8")) });
  }
  await set(videoId, { renderStatus: "rendering", stage: "Rendering 3D", progress: 0.38, durationS: timeline.totalFrames / 30 });
  const serveUrl = await getServeUrl();
  // WebGL on a CPU (SwiftShader) uses several threads per tab: fewer tabs render 3D faster than many
  const concurrency = Math.max(1, Math.min(Number(process.env.JEE_RENDER_CONCURRENCY ?? 6), cpus().length));
  const inputProps = { reelId, timeline, assetBase: ASSET_BASE };
  const composition = await selectComposition({ serveUrl, id: "JeeReel", inputProps, browserExecutable, chromiumOptions });
  const out = join(RENDERS, `${reelId}.mp4`);
  let last = 0;
  const t0 = Date.now();
  await renderMedia({
    composition, serveUrl, codec: "h264", crf: 19, x264Preset: "veryfast", outputLocation: out, inputProps, browserExecutable, chromiumOptions, concurrency,
    timeoutInMilliseconds: 300_000,
    scale: 2 / 3,
    ffmpegOverride: ({ type, args }) => {
      if (type !== "pre-stitcher") return args;
      const vf = args.indexOf("-vf");
      const filter = `scale=${composition.width}:${composition.height}:flags=lanczos`;
      return vf >= 0 ? args.map((a, i) => (i === vf + 1 ? filter : a)) : [...args.slice(0, -1), "-vf", filter, args[args.length - 1]!];
    },
    onBrowserLog: () => undefined,
    onProgress: ({ progress, renderedFrames }) => {
      if (progress - last > 0.01) {
        last = progress;
        if (Math.round(progress * 100) % 10 === 0) log(`${videoId.slice(0, 8)} 3D ${Math.round(progress * 100)}% frame ${renderedFrames}/${composition.durationInFrames} after ${((Date.now() - t0) / 1000).toFixed(0)}s`);
        void set(videoId, { stage: `Rendering 3D ${Math.round(progress * 100)}% (frame ${renderedFrames}/${composition.durationInFrames})`, progress: 0.4 + progress * 0.58 });
      }
    },
  });
  log(`jee rendered in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  const data = readFileSync(out);
  // gallery thumbnail: a frame from the solution part of the reel
  const thumbPath = join(RENDERS, `${reelId}.jpg`);
  spawnSync("ffmpeg", ["-y", "-v", "error", "-ss", String(Math.max(1, (timeline.totalFrames / 30) * 0.45)), "-i", out, "-frames:v", "1", "-vf", "scale=360:-1", "-q:v", "4", thumbPath]);
  let thumb: Buffer | null = null;
  try {
    thumb = readFileSync(thumbPath);
  } catch {
    thumb = null;
  }
  await db.insert(t.videoFiles).values({ videoId, size: data.length, data, thumb }).onConflictDoUpdate({ target: t.videoFiles.videoId, set: { size: data.length, data, thumb } });
  await set(videoId, { renderStatus: "done", stage: "Ready", progress: 1, localPath: `${reelId}.mp4`, error: null });
}

const jeeCtx: JeeCtx = { log, loadKeys, VIDEO, set, renderJee };

let busy = false;
let current: string | null = null;
let stopping = false;
/** A redeploy or restart stops this replica: hand its unfinished reel straight back to the queue (no 10-minute freeze). */
async function handBack(signal: string) {
  if (stopping) return;
  stopping = true;
  if (current) {
    await pool
      .query(`update videos set render_status = 'pending', stage = 'Queued (worker restarted, resuming)', progress = 0.01, updated_at = now() where id = $1 and render_status not in ('done', 'failed', 'storyboard')`, [current])
      .then(() => log(`${signal}: handed ${current} back to the queue`), () => undefined);
  }
  process.exit(0);
}
process.on("SIGTERM", () => void handBack("SIGTERM"));
process.on("SIGINT", () => void handBack("SIGINT"));

async function tick() {
  if (busy || stopping) return;
  busy = true;
  try {
    let id: string | null;
    while (!stopping && (id = await claim())) {
      log(`claimed ${id}`);
      current = id;
      const meter = newMeter();
      const t0run = Date.now();
      try {
        await withMeter(meter, () => run(id!));
      } catch (e) {
        if (stopping) break; // shutting down: the reel was handed back to the queue
        log(`failed ${id}`, e);
        const msg = e instanceof Error ? e.message : String(e);
        const quota = msg.startsWith(QUOTA) || msg.includes("quota_exceeded");
        if (quota) knownCredits = { left: 0, at: Date.now() }; // the next reels fail fast instead of paying for a script first
        await set(id, {
          renderStatus: "failed",
          stage: quota ? "Waiting for ElevenLabs credits" : "Failed",
          error: quota && !msg.startsWith(QUOTA) ? `${QUOTA} ElevenLabs is out of credits. Top up at elevenlabs.io; this reel will restart automatically.` : msg.slice(0, 1500),
        });
      }
      // what this run cost (failed runs cost money too); give the background usage readers a moment to finish
      await new Promise((r) => setTimeout(r, 1500));
      await saveCost(id, meter, Date.now() - t0run).catch((e) => log("cost", e instanceof Error ? e.message : e));
    }
  } catch (e) {
    log("poll error", e);
  } finally {
    busy = false;
    current = null;
  }
}

// Jobs abandoned by a worker that died (no heartbeat for 10 minutes) go back in the queue.
// Safe with several replicas: a job another replica is busy with keeps updating its heartbeat.
const requeueAbandoned = () =>
  pool
    .query(`update videos set render_status = 'pending', stage = 'Queued (worker restarted)' where render_status in ('voicing', 'rendering') and updated_at < now() - interval '10 minutes'`)
    .then((r) => r.rowCount && log(`requeued ${r.rowCount} abandoned job(s)`), () => undefined);
await requeueAbandoned();
setInterval(requeueAbandoned, 120_000);

// Reels that failed only because the voice account was empty restart once credits are back.
setInterval(async () => {
  try {
    const waiting = await pool.query(`select count(*)::int as n from videos where render_status = 'failed' and (error like '${QUOTA}%' or error like '%quota_exceeded%')`);
    if (!waiting.rows[0]?.n) return;
    const left = await voiceCreditsLeft((await loadKeys()).elevenlabs?.key);
    if (left !== null && left >= 900) {
      const r = await pool.query(`update videos set render_status = 'pending', stage = 'Queued (voice credits are back)', error = null, progress = 0.01 where render_status = 'failed' and (error like '${QUOTA}%' or error like '%quota_exceeded%')`);
      log(`voice credits back: requeued ${r.rowCount} reel(s)`);
    }
  } catch (e) {
    log("credit check failed", e);
  }
}, 10 * 60_000);

setInterval(tick, 5000);
void tick();

/** Real cover images: a frame from every finished video that has none yet (all formats, old ones too). */
let thumbing = false;
async function backfillThumbs() {
  if (thumbing) return;
  thumbing = true;
  try {
    const rows = await pool.query(`select video_id from video_files where thumb is null limit 5`);
    for (const { video_id } of rows.rows as { video_id: string }[]) {
      const f = await pool.query(`select data from video_files where video_id = $1`, [video_id]);
      const data = f.rows[0]?.data as Buffer | undefined;
      if (!data) continue;
      const mp4 = join(RENDERS, `thumb-${video_id}.mp4`);
      const jpg = join(RENDERS, `thumb-${video_id}.jpg`);
      writeFileSync(mp4, data);
      const dur = Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp4], { encoding: "utf8" }).stdout) || 10;
      spawnSync("ffmpeg", ["-y", "-v", "error", "-ss", String(Math.max(0.5, dur * 0.4)), "-i", mp4, "-frames:v", "1", "-vf", "scale=360:-1", "-q:v", "4", jpg]);
      let thumb: Buffer | null = null;
      try {
        thumb = readFileSync(jpg);
      } catch {
        thumb = Buffer.alloc(0);
      }
      await pool.query(`update video_files set thumb = $2 where video_id = $1`, [video_id, thumb]);
      for (const x of [mp4, jpg]) spawnSync("rm", ["-f", x]);
    }
  } catch (e) {
    log("thumb backfill", e instanceof Error ? e.message : e);
  } finally {
    thumbing = false;
  }
}
setInterval(() => void backfillThumbs(), 30_000);
setTimeout(() => void backfillThumbs(), 15_000);

// Only ONE replica reads/rates papers and schedules daily reels (a Postgres advisory lock picks it);
// every replica renders. If the leader dies its lock is released and another takes over.
const leader = await pool.connect();
let isLeader = false;
const tryLead = async () => {
  if (isLeader) return;
  const r = await leader.query("select pg_try_advisory_lock(424242) as ok");
  if (r.rows[0]?.ok) {
    isLeader = true;
    log("this replica leads the JEE background loops");
    startJee(jeeCtx);
  }
};
await tryLead();
setInterval(() => void tryLead().catch(() => undefined), 60_000);
const health = createServer((req, res) => {
  const url = req.url ?? "/";
  if (url.startsWith("/files/")) {
    const rel = decodeURIComponent(url.slice(7).split("?")[0]!);
    if (rel.includes("..")) return res.writeHead(400).end();
    try {
      const data = readFileSync(join(VIDEO, "public", rel));
      res.writeHead(200, { "content-type": rel.endsWith(".mp3") ? "audio/mpeg" : "application/octet-stream", "access-control-allow-origin": "*" });
      return res.end(data);
    } catch {
      return res.writeHead(404).end();
    }
  }
  res.end(JSON.stringify({ ok: true, busy }));
});
// Railway health checks use IPv6; fall back to IPv4 where IPv6 is unavailable
health.once("error", () => health.listen(PORT, "0.0.0.0"));
health.listen(PORT, "::");
// warm the bundle at boot so the first reel does not pay for it
void getServeUrl();
log(`worker up, polling every 5s; ${cpus().length} cpus`);
void sql;
