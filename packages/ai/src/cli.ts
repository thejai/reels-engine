/**
 * End-to-end: idea/product -> script (any connected model) -> voice -> render.
 *   pnpm --filter @reels/ai generate --format 3d-cartoon-story --provider anthropic \
 *     --product https://fouratoms.in/products/sugar-support-fizz --idea "4 pm crash" --id my-reel [--voice <elevenlabs id>] [--render]
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { generateScript } from "./generate";
import { readProduct } from "./product";
import { envKeys, type ProviderChoice } from "./providers";

const { values: a } = parseArgs({
  options: {
    format: { type: "string", default: "3d-cartoon-story" },
    provider: { type: "string", default: "auto" },
    model: { type: "string" },
    idea: { type: "string" },
    product: { type: "string" },
    id: { type: "string" },
    voice: { type: "string", default: "FZkK3TvQ0pjyDmT8fzIW" },
    render: { type: "boolean", default: false },
  },
});
const id = a.id ?? `reel-${Date.now()}`;
const product = a.product ? await readProduct(a.product) : undefined;
const script = await generateScript({ format: a.format as never, provider: a.provider as ProviderChoice, model: a.model, keys: envKeys(), idea: a.idea, product });
console.log(`script by ${script.by}`);

const videoDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "video");
const out = join(videoDir, "public", "reels", id);
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "script.json"), JSON.stringify({ id, format: a.format, voiceId: a.voice, ...script, shots: script.shots.map((s) => ({ ...s, badges: s.badges ?? undefined })) }, null, 2));
console.log(`script: ${script.shots.length} shots -> ${out}/script.json`);

execFileSync("node", ["scripts/voice.mjs", id], { cwd: videoDir, stdio: "inherit", env: { ...process.env, NODE_USE_ENV_PROXY: "1" } });
if (a.render) {
  execFileSync("npx", ["remotion", "render", "src/index.ts", "StoryReel", `../../renders/${id}.mp4`, `--props=${JSON.stringify({ reelId: id })}`], { cwd: videoDir, stdio: "inherit" });
}
