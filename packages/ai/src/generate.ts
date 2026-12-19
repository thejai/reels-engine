import { z } from "zod";
import { FORMATS, type FormatInfo } from "./formats";
import type { ProductFacts } from "./product";
import { getModel, type ProviderId } from "./providers";
import { ScriptSchema, type GeneratedScript } from "./schema";

export type GenerateInput = {
  format: FormatInfo["id"];
  provider: ProviderId;
  model?: string;
  idea?: string;
  product?: ProductFacts;
  productImage?: string;
  keyword?: string;
};

const SYSTEM = `You write short-form Instagram reel scripts for Indian audiences that teach something useful and show a product only subtly, as one step of a routine, never as an ad.
Rules: never claim the product treats, cures or replaces medicine; never pair it with diabetes medication; keep health claims modest ("support", "helps"); always include a doctor disclaimer.
Return only JSON matching the schema.`;

export async function generateScript(input: GenerateInput): Promise<GeneratedScript> {
  const format = FORMATS.find((f) => f.id === input.format);
  if (!format) throw new Error(`Unknown format ${input.format}`);
  if (format.status !== "ready") throw new Error(`Format "${format.name}" is planned; its renderer is not built yet.`);
  const prompt = [
    `FORMAT: ${format.name}. Look: ${format.look}`,
    `WRITING GUIDE: ${format.writingGuide}`,
    `AVAILABLE SCENES: papa-table (actions doze|jolt|awake|sweat|chai; camera wide|push|face), anatomy (mode spike|crash|steady, meter), brain (low|ok), daughter-phone, product-fizz (productImage="${input.productImage ?? "products/four-atoms-sugar-support-front.png"}"), walk, plate (order), cta (keyword="${input.keyword ?? "FIZZ"}"). Use cta as the last shot.`,
    input.idea ? `IDEA: ${input.idea}` : "",
    input.product ? `PRODUCT: ${JSON.stringify(input.product)}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const model = getModel(input.provider, input.model);
  const raw = await model.generateJson({ system: SYSTEM, prompt, schema: z.toJSONSchema(ScriptSchema) as Record<string, unknown> });
  return ScriptSchema.parse(JSON.parse(raw));
}
