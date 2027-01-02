// Pixel-art pass 1: render the scenes alone at 1/6 resolution as lossless PNG frames.
import { bundle } from "@remotion/bundler";
import { renderFrames, selectComposition } from "@remotion/renderer";
import { join } from "node:path";
const [, , reelId] = process.argv;
const serveUrl = await bundle({ entryPoint: join(process.cwd(), "src/index.ts"), publicDir: join(process.cwd(), "public") });
const inputProps = { reelId, stageOnly: true };
const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE || null;
const composition = await selectComposition({ serveUrl, id: "ToonReel", inputProps, browserExecutable });
const t0 = Date.now();
await renderFrames({
  composition, serveUrl, inputProps, browserExecutable, imageFormat: "png", scale: 1 / 6, concurrency: 4,
  outputDir: join(process.cwd(), "public", "reels", reelId, "px"),
  imageSequencePattern: "frame-[frame].[ext]",
  onStart: () => undefined,
  onFrameUpdate: () => undefined,
});
console.log(`pass1 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
