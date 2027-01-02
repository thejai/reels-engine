/** Pre-render the 3D clip library once (slow, ~30 min on CPU). Reels then just composite these clips. */
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ALL_CLIPS, clipKey } from "../src/clips/clips";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const serveUrl = await bundle({ entryPoint: join(root, "src", "index.ts"), publicDir: join(root, "public") });
const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE || null;
for (const scene of ALL_CLIPS) {
  const key = clipKey(scene);
  const out = join(root, "public", "clips", `${key}.mp4`);
  if (existsSync(out) && !process.env.FORCE) continue;
  const t0 = Date.now();
  const composition = await selectComposition({ serveUrl, id: "Clip3D", inputProps: { scene }, browserExecutable, chromiumOptions: { gl: "swangle" } });
  await renderMedia({
    composition, serveUrl, codec: "h264", crf: 20, scale: 2 / 3, outputLocation: out, inputProps: { scene }, muted: true,
    browserExecutable, chromiumOptions: { gl: "swangle" }, concurrency: Number(process.env.CONCURRENCY ?? 4), timeoutInMilliseconds: 240_000,
  });
  console.log(`${key} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
