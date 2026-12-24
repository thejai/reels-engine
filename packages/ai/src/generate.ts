import { z } from "zod";
import { formatById, HOOK_RULES, type FormatId } from "./formats";
import type { ProductFacts } from "./product";
import { routeFor, type Keys, type ProviderChoice } from "./providers";
import { ScriptSchema, type GeneratedScript } from "./schema";
import { templateScript } from "./template";

export type GenerateInput = {
  format: FormatId;
  provider: ProviderChoice;
  model?: string | null;
  keys: Keys;
  idea?: string;
  product?: ProductFacts;
  productImage?: string;
  keyword?: string;
  onAttempt?: (label: string) => void;
};

const SYSTEM = `You write short-form Instagram reel scripts for Indian audiences that stop the scroll, teach one useful thing, and show a product only subtly as one step of a routine, never as an ad.
Safety: never claim the product treats, cures or replaces medicine; never pair it with diabetes medication; keep claims modest ("support", "helps"); never invent statistics; always include a doctor disclaimer of at most 110 characters (e.g. "Supplement hai, dawai nahi. Diabetes ho to doctor se poochein.").
Return only JSON matching the schema.`;

/** Kind prefixes allowed per format, so a model can't mix renderers. */
const PREFIX: Record<FormatId, (k: string) => boolean> = {
  "3d-cartoon-story": (k) => !/^(fv|ig|px)-/.test(k),
  "flat-vector-science": (k) => k.startsWith("fv-"),
  "infographic-explainer": (k) => k.startsWith("ig-"),
  "pixel-cutaway-timelapse": (k) => k.startsWith("px-"),
};

/** Keywords every structured-output API accepts; everything else (bounds, formats, oneOf…) is checked in code instead. */
const KEEP = new Set(["type", "properties", "required", "items", "enum", "const", "anyOf", "additionalProperties", "description"]);
export function portableSchema(node: unknown): Record<string, unknown> {
  if (Array.isArray(node)) return node.map(portableSchema) as never;
  if (!node || typeof node !== "object") return node as never;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    const key = k === "oneOf" ? "anyOf" : k;
    if (!KEEP.has(key)) continue;
    if (key === "properties") out[key] = Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([pk, pv]) => [pk, portableSchema(pv)]));
    else out[key] = typeof v === "object" ? portableSchema(v) : v;
  }
  return out;
}

/** Pull the first JSON object out of a reply (for the plain-JSON retry). */
function extractJson(text: string): string {
  const a = text.indexOf("{");
  const b = text.lastIndexOf("}");
  return a >= 0 && b > a ? text.slice(a, b + 1) : text;
}

export async function generateScript(input: GenerateInput): Promise<GeneratedScript & { by: string }> {
  const format = formatById(input.format);
  if (!format) throw new Error(`Unknown format ${input.format}`);
  const productImage = input.productImage ?? "";
  const keyword = input.keyword ?? "FIZZ";
  const prompt = [
    `FORMAT: ${format.name}. Look: ${format.look}`,
    `LANGUAGE: ${format.language === "hinglish" ? "Hinglish. VO in Devanagari Hindi (English words allowed), captions in Latin-script Hinglish." : "English, simple and punchy, Indian context."}`,
    HOOK_RULES,
    `FORMAT GUIDE: ${format.writingGuide}`,
    `SCENES YOU MAY USE (only these kinds): ${format.scenes}. ${productImage ? `Exactly one product shot is REQUIRED, with productImage="${productImage}".` : "No product shot."} Lists (stages/items/order) need 2-4 entries. CTA keyword: "${keyword}".`,
    input.idea ? `TOPIC / IDEA: ${input.idea}` : "",
    input.product ? `PRODUCT PAGE FACTS: ${JSON.stringify(input.product).slice(0, 4000)}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const schema = portableSchema(z.toJSONSchema(ScriptSchema));
  const errors: string[] = [];
  for (const model of routeFor(input.provider, input.keys, input.model)) {
    input.onAttempt?.(`${model.id}/${model.model}`);
    try {
      let raw: string;
      try {
        raw = await model.generateJson({ system: SYSTEM, prompt, schema });
      } catch (e) {
        // provider rejected the schema itself: retry once asking for plain JSON, validated below
        if (!/schema|response_format|json_schema|400/i.test(String(e))) throw e;
        input.onAttempt?.(`${model.id}/${model.model} (plain JSON)`);
        raw = extractJson(await model.generateText(SYSTEM, `${prompt}\n\nReturn ONLY a JSON object matching this JSON Schema, no prose:\n${JSON.stringify(schema)}`));
      }
      const script = ScriptSchema.parse(JSON.parse(raw));
      if (script.shots.length < 6 || script.shots.length > 16) throw new Error(`wrote ${script.shots.length} shots (need 6-16)`);
      if (productImage && !script.shots.some((s) => s.scene.kind.includes("product"))) throw new Error("no product shot (the product must appear once)");
      const empty = script.shots.find((s) => ["stages", "items", "order"].some((k) => k in s.scene && ((s.scene as Record<string, unknown>)[k] as unknown[]).length < 2));
      if (empty) throw new Error(`scene ${empty.scene.kind} has an empty list`);
      const bad = script.shots.find((s) => !PREFIX[input.format](s.scene.kind));
      if (bad) throw new Error(`used scene "${bad.scene.kind}" which this format can't draw`);
      return { ...script, by: `${model.id}/${model.model}` };
    } catch (e) {
      errors.push(`${model.id}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300));
    }
  }
  // a connected model failed: say so, never silently swap in an unrelated example script
  if (errors.length) throw new Error(`Script model failed: ${errors.join(" | ")}`);
  if (input.provider !== "template") throw new Error("No script model is connected. Add a key in Settings → Connectors.");
  input.onAttempt?.("template");
  const t = templateScript(input.format, productImage, keyword, input.idea ?? "");
  return { ...t, by: "template (chosen)" };
}
