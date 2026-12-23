import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
const jobs = JSON.parse(process.argv[2]);
const serveUrl = await bundle({ entryPoint: "/home/user/reels-engine/packages/video/src/index.ts" });
for (const j of jobs) {
  const { out, id = "ProjTest", frame = 0, ...props } = j;
  const comp = await selectComposition({ serveUrl, id, inputProps: props, chromiumOptions: { gl: "swangle" } });
  const t0 = Date.now();
  await renderStill({ composition: comp, serveUrl, inputProps: props, frame, output: out, imageFormat: "jpeg", jpegQuality: 85, scale: 0.5, chromiumOptions: { gl: "swangle" }, timeoutInMilliseconds: 120000 });
  console.log("ok", out, ((Date.now() - t0) / 1000).toFixed(1) + "s");
}
