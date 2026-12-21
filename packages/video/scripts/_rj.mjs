import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { readFileSync } from "node:fs";
const serveUrl = await bundle({ entryPoint: new URL("../src/index.ts", import.meta.url).pathname });
const timeline = JSON.parse(readFileSync(new URL("../public/reels/jee-test/timeline.json", import.meta.url)));
const inputProps = { reelId: "jee-test", timeline };
const composition = await selectComposition({ serveUrl, id: "JeeReel", inputProps, chromiumOptions: { gl: "swangle" } });
const t0 = Date.now();
await renderMedia({ composition, serveUrl, codec: "h264", crf: 19, x264Preset: "veryfast", inputProps, outputLocation: "/home/user/reels-engine/renders/jee-monkey-test.mp4", concurrency: 4, scale: 2 / 3, chromiumOptions: { gl: "swangle" }, timeoutInMilliseconds: 300000,
  ffmpegOverride: ({ type, args }) => { if (type !== "pre-stitcher") return args; const v = args.indexOf("-vf"); return args.map((a, i) => (i === v + 1 ? `scale=${composition.width}:${composition.height}:flags=lanczos` : a)); },
  onProgress: ({ progress }) => { if (Math.round(progress * 100) % 20 === 0) process.stdout.write(`${Math.round(progress * 100)}% `); } });
console.log("\nrendered", composition.durationInFrames, "frames in", (Date.now() - t0) / 1000, "s");
