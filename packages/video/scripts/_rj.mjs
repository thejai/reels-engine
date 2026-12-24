import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { readFileSync } from "node:fs";
const serveUrl = await bundle({ entryPoint: new URL("../src/index.ts", import.meta.url).pathname });
const timeline = JSON.parse(readFileSync(new URL("../public/reels/jee-test/timeline.json", import.meta.url)));
const inputProps = { reelId: "jee-test", timeline };
const composition = await selectComposition({ serveUrl, id: "JeeReel", inputProps, chromiumOptions: { gl: "swangle" } });
const t0 = Date.now();
let last = 0;
await renderMedia({ composition, serveUrl, codec: "h264", crf: 19, x264Preset: "veryfast", inputProps, outputLocation: "/home/user/reels-engine/renders/jee-monkey-sample.mp4", concurrency: 4, scale: 2 / 3, chromiumOptions: { gl: "swangle" }, timeoutInMilliseconds: 300000,
  onBrowserLog: (l) => { if (l.type === "error") console.log("BROWSER", l.text.slice(0, 200)); },
  ffmpegOverride: ({ type, args }) => { if (type !== "pre-stitcher") return args; const v = args.indexOf("-vf"); return args.map((a, i) => (i === v + 1 ? `scale=${composition.width}:${composition.height}:flags=lanczos` : a)); },
  onProgress: ({ progress, renderedFrames }) => { if (progress - last > 0.05) { last = progress; console.log(`${Math.round(progress * 100)}% frame ${renderedFrames} at ${((Date.now() - t0) / 1000).toFixed(0)}s`); } } });
console.log("rendered", composition.durationInFrames, "frames in", (Date.now() - t0) / 1000, "s");
