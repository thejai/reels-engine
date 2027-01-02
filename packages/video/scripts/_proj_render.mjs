import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { readFileSync } from "node:fs";
const [variant, out, conc = "4"] = process.argv.slice(2);
const serveUrl = await bundle({ entryPoint: new URL("../src/index.ts", import.meta.url).pathname });
const timeline = JSON.parse(readFileSync(new URL(`../public/proj/${variant}/timeline.json`, import.meta.url)));
const inputProps = { variant, timeline };
const composition = await selectComposition({ serveUrl, id: "ProjReel", inputProps, chromiumOptions: { gl: "swangle" } });
const t0 = Date.now();
let last = 0;
await renderMedia({ composition, serveUrl, codec: "h264", crf: 20, x264Preset: "veryfast", audioCodec: "aac", inputProps, outputLocation: out, concurrency: Number(conc), scale: 2 / 3, chromiumOptions: { gl: "swangle" }, timeoutInMilliseconds: 300000,
  onBrowserLog: (l) => { if (l.type === "error") console.log("BROWSER", l.text.slice(0, 200)); },
  ffmpegOverride: ({ type, args }) => { if (type !== "pre-stitcher") return args; const v = args.indexOf("-vf"); return v < 0 ? args : args.map((a, i) => (i === v + 1 ? `scale=1080:1920:flags=lanczos` : a)); },
  onProgress: ({ progress, renderedFrames }) => { if (progress - last > 0.1) { last = progress; console.log(`${variant} ${Math.round(progress * 100)}% frame ${renderedFrames} at ${((Date.now() - t0) / 1000).toFixed(0)}s`); } } });
console.log(`rendered ${variant}: ${composition.durationInFrames} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
