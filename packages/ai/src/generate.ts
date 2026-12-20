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
Safety: never claim the product treats, cures or replaces medicine; never pair it with diabetes medication; keep claims modest ("support", "helps"); never invent statistics; always include a doctor disclaimer.
Return only JSON matching the schema.`;

/** Kind prefixes allowed per format, so a model can't mix renderers. */
const PREFIX: Record<FormatId, (k: string) => boolean> = {
  "3d-cartoon-story": (k) => !/^(fv|ig|px)-/.test(k),
  "flat-vector-science": (k) => k.startsWith("fv-"),
  "infographic-explainer": (k) => k.startsWith("ig-"),
  "pixel-cutaway-timelapse": (k) => k.startsWith("px-"),
};

export async function generateScript(input: GenerateInput): Promise<GeneratedScript & { by: string }> {
  const format = formatById(input.format);
  if (!format) throw new Error(`Unknown format ${input.format}`);
  const productImage = input.productImage ?? "products/four-atoms-sugar-support-front.png";
  const keyword = input.keyword ?? "FIZZ";
  const prompt = [
    `FORMAT: ${format.name}. Look: ${format.look}`,
    `LANGUAGE: ${format.language === "hinglish" ? "Hinglish. VO in Devanagari Hindi (English words allowed), captions in Latin-script Hinglish." : "English, simple and punchy, Indian context."}`,
    HOOK_RULES,
    `FORMAT GUIDE: ${format.writingGuide}`,
    `SCENES YOU MAY USE (only these kinds): ${format.scenes}. Product scenes use productImage="${productImage}". CTA keyword: "${keyword}".`,
    input.idea ? `TOPIC / IDEA: ${input.idea}` : "",
    input.product ? `PRODUCT PAGE FACTS: ${JSON.stringify(input.product).slice(0, 4000)}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  // portable subset: Claude/OpenAI/Gemini all accept anyOf; oneOf and $schema are not universally supported
  const schema = JSON.parse(JSON.stringify(z.toJSONSchema(ScriptSchema)).replace(/"oneOf"/g, '"anyOf"')) as Record<string, unknown>;
  delete schema.$schema;
  const errors: string[] = [];
  for (const model of routeFor(input.provider, input.keys, input.model)) {
    input.onAttempt?.(`${model.id}/${model.model}`);
    try {
      const script = ScriptSchema.parse(JSON.parse(await model.generateJson({ system: SYSTEM, prompt, schema })));
      if (script.shots.length < 6 || script.shots.length > 16) throw new Error(`wrote ${script.shots.length} shots (need 6-16)`);
      const bad = script.shots.find((s) => !PREFIX[input.format](s.scene.kind));
      if (bad) throw new Error(`used scene "${bad.scene.kind}" which this format can't draw`);
      return { ...script, by: `${model.id}/${model.model}` };
    } catch (e) {
      errors.push(`${model.id}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300));
    }
  }
  // no model connected (or all failed): proven template so the pipeline still produces a reel
  input.onAttempt?.("template");
  const t = templateScript(input.format, productImage, keyword, input.idea ?? "");
  return { ...t, by: errors.length ? `template (models failed: ${errors.join(" | ")})` : "template (no model connected)" };
}
