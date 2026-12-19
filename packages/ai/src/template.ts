import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { FormatId } from "./formats";
import type { GeneratedScript } from "./schema";

const DEMO: Record<FormatId, string> = {
  "3d-cartoon-story": "demo-3d",
  "flat-vector-science": "demo-flat",
  "infographic-explainer": "demo-info",
  "pixel-cutaway-timelapse": "demo-pixel",
};

/**
 * Last-resort writer when no model key is connected: the format's proven demo script,
 * re-pointed at this product image and comment keyword. Good enough to test the pipeline.
 */
export function templateScript(format: FormatId, productImage: string, keyword: string, title: string): GeneratedScript {
  const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "video", "public", "reels", DEMO[format]);
  const s = JSON.parse(readFileSync(join(dir, "script.json"), "utf8")) as GeneratedScript & { shots: Record<string, unknown>[] };
  const shots = s.shots.map((shot) => {
    const scene = { ...(shot.scene as Record<string, unknown>) };
    if ("productImage" in scene) scene.productImage = productImage;
    if ("keyword" in scene) scene.keyword = keyword;
    const caption = { color: "orange", punchWord: 0, punch: "", ...(shot.caption as object) } as GeneratedScript["shots"][number]["caption"];
    if (typeof caption.punch === "string") caption.punch = caption.punch.replace(/FIZZ/g, keyword);
    return { ...shot, scene, caption, badges: (shot.badges as never) ?? null, sfx: (shot.sfx as never) ?? "whoosh" } as unknown as GeneratedScript["shots"][number];
  });
  return { title: title || s.title, disclaimer: s.disclaimer, shots };
}
