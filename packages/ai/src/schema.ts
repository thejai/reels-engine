import { z } from "zod";

const color = z.enum(["orange", "yellow", "green"]);
const img = z.string().describe("product image path, use the one given");

// every scene the engine can draw, across all formats
export const SceneSchema = z.discriminatedUnion("kind", [
  // 3D cartoon story
  z.object({ kind: z.literal("papa-table"), action: z.enum(["doze", "jolt", "awake", "sweat", "chai"]), camera: z.enum(["wide", "push", "face"]) }),
  z.object({ kind: z.literal("anatomy"), mode: z.enum(["spike", "crash", "steady"]), meter: z.boolean() }),
  z.object({ kind: z.literal("brain"), mode: z.enum(["low", "ok"]) }),
  z.object({ kind: z.literal("daughter-phone") }),
  z.object({ kind: z.literal("product-fizz"), productImage: img }),
  z.object({ kind: z.literal("walk") }),
  z.object({ kind: z.literal("plate"), order: z.array(z.string()) }),
  z.object({ kind: z.literal("cta"), keyword: z.string() }),
  // flat vector science
  z.object({ kind: z.literal("fv-person"), pose: z.enum(["sit", "jiggle", "drink", "slump"]), xray: z.enum(["none", "brain", "legs", "gut"]) }),
  z.object({ kind: z.literal("fv-object"), object: z.enum(["glass", "clock", "brain", "plate", "phone"]), label: z.string() }),
  z.object({ kind: z.literal("fv-stat"), value: z.string(), label: z.string() }),
  z.object({ kind: z.literal("fv-product"), productImage: img }),
  z.object({ kind: z.literal("fv-cta"), keyword: z.string() }),
  // infographic explainer
  z.object({ kind: z.literal("ig-crowd"), percent: z.number(), label: z.string() }),
  z.object({ kind: z.literal("ig-title"), text: z.string(), sub: z.string() }),
  z.object({ kind: z.literal("ig-flow"), stages: z.array(z.string()), absorbed: z.string() }),
  z.object({ kind: z.literal("ig-plate"), items: z.array(z.string()) }),
  z.object({ kind: z.literal("ig-compare"), left: z.string(), right: z.string(), winner: z.enum(["left", "right"]) }),
  z.object({ kind: z.literal("ig-product"), productImage: img }),
  z.object({ kind: z.literal("ig-cta"), keyword: z.string() }),
  // pixel-art time-lapse
  z.object({ kind: z.literal("px-cutaway"), stamp: z.string(), level: z.number(), mood: z.enum(["calm", "rush", "crash"]) }),
  z.object({ kind: z.literal("px-scene"), object: z.enum(["plate", "clock", "person", "glass"]) }),
  z.object({ kind: z.literal("px-product"), productImage: img }),
  z.object({ kind: z.literal("px-cta"), keyword: z.string() }),
]);

export const ShotSchema = z.object({
  vo: z.string().describe("Voiceover line. Hinglish formats: Hindi in Devanagari. English formats: English."),
  caption: z.object({ top: z.string(), punch: z.string(), color, punchWord: z.number().int().describe("0-based index of the VO word where the punch line lands") }),
  scene: SceneSchema,
  badges: z.object({ items: z.array(z.string()), active: z.number().int(), color }).nullable(),
  sfx: z.enum(["whoosh", "pop", "ding", "boom", "tick", "fizz", "none"]),
});

export const ScriptSchema = z.object({
  title: z.string(),
  disclaimer: z.string(),
  // count is checked in code: Claude structured outputs only allow minItems 0/1
  shots: z.array(ShotSchema),
});
export type GeneratedScript = z.infer<typeof ScriptSchema>;
