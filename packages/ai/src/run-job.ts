/**
 * Runs one dashboard generation job end to end and records progress on the videos row:
 * script (chosen model) -> ElevenLabs voice -> Remotion render.  Usage: tsx src/run-job.ts <videoId>
 */
import { db, schema as t } from "@reels/db";
import { eq } from "drizzle-orm";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generateScript } from "./generate";
import { readProduct } from "./product";
import type { ProviderId } from "./providers";

const videoId = process.argv[2]!;
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const videoDir = join(root, "packages", "video");
const set = (v: Partial<typeof t.videos.$inferInsert>) => db.update(t.videos).set(v).where(eq(t.videos.id, videoId));

try {
  const video = await db.query.videos.findFirst({ where: eq(t.videos.id, videoId) });
  if (!video?.planId) throw new Error("video/plan not found");
  const plan = await db.query.contentPlan.findFirst({ where: eq(t.contentPlan.id, video.planId) });
  const strategy = await db.query.accountStrategy.findFirst({ where: eq(t.accountStrategy.accountId, plan!.accountId) });
  const reelId = video.reelId ?? `reel-${videoId.slice(0, 8)}`;
  const opts = (video.script ?? {}) as { provider?: ProviderId; model?: string };

  const product = plan!.productUrl ? await readProduct(plan!.productUrl) : undefined;
  const script = await generateScript({
    format: video.format,
    provider: opts.provider ?? strategy?.scriptProvider ?? "anthropic",
    model: opts.model ?? strategy?.scriptModel ?? undefined,
    idea: [plan!.topic, plan!.idea].filter(Boolean).join(" — "),
    product,
    keyword: video.commentKeyword ?? "FIZZ",
  });
  const full = { id: reelId, format: video.format, voiceId: strategy?.voiceId ?? "FZkK3TvQ0pjyDmT8fzIW", ...script, shots: script.shots.map((s) => ({ ...s, badges: s.badges ?? undefined })) };
  mkdirSync(join(videoDir, "public", "reels", reelId), { recursive: true });
  writeFileSync(join(videoDir, "public", "reels", reelId, "script.json"), JSON.stringify(full, null, 2));
  await set({ reelId, script: full, renderStatus: "voicing" });
  await db.update(t.contentPlan).set({ status: "scripted" }).where(eq(t.contentPlan.id, plan!.id));

  const run = (cmd: string, args: string[], env: Record<string, string> = {}) => {
    const r = spawnSync(cmd, args, { cwd: videoDir, encoding: "utf8", env: { ...process.env, ...env } });
    if (r.status !== 0) throw new Error(`${cmd} ${args[0]} failed: ${(r.stderr || r.stdout).slice(-800)}`);
  };
  run("node", ["scripts/voice.mjs", reelId], { NODE_USE_ENV_PROXY: "1" });
  await set({ renderStatus: "rendering" });
  const file = `${reelId}.mp4`;
  run("npx", ["remotion", "render", "src/index.ts", "StoryReel", join(root, "renders", file), `--props=${JSON.stringify({ reelId })}`, "--log=error", "--timeout=120000"]);
  await set({ renderStatus: "done", localPath: file });
  await db.update(t.contentPlan).set({ status: "rendered" }).where(eq(t.contentPlan.id, plan!.id));
} catch (e) {
  await set({ renderStatus: "failed", error: e instanceof Error ? e.message : String(e) });
  console.error(e);
}
process.exit(0);
