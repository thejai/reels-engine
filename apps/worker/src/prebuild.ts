/** Docker build step: bundle the video project and fetch Chrome once, so the worker starts rendering instantly. */
import { bundle } from "@remotion/bundler";
import { ensureBrowser } from "@remotion/renderer";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const VIDEO = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "packages", "video");
await ensureBrowser();
const out = await bundle({ entryPoint: join(VIDEO, "src", "index.ts"), publicDir: join(VIDEO, "public"), outDir: "/app/remotion-bundle" });
console.log("bundle at", out);
