import { z } from "zod";

const color = z.enum(["orange", "yellow", "green"]);

export const SceneSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("papa-table"), action: z.enum(["doze", "jolt", "awake", "sweat", "chai"]), camera: z.enum(["wide", "push", "face"]) }),
  z.object({ kind: z.literal("anatomy"), mode: z.enum(["spike", "crash", "steady"]), meter: z.boolean() }),
  z.object({ kind: z.literal("brain"), mode: z.enum(["low", "ok"]) }),
  z.object({ kind: z.literal("daughter-phone") }),
  z.object({ kind: z.literal("product-fizz"), productImage: z.string() }),
  z.object({ kind: z.literal("walk") }),
  z.object({ kind: z.literal("plate"), order: z.array(z.string()) }),
  z.object({ kind: z.literal("cta"), keyword: z.string() }),
]);

export const ShotSchema = z.object({
  vo: z.string().describe("Voiceover line, Hindi in Devanagari"),
  caption: z.object({ top: z.string(), punch: z.string(), color, punchWord: z.number().int().describe("0-based index of the VO word where the punch line lands") }),
  scene: SceneSchema,
  badges: z.object({ items: z.array(z.string()), active: z.number().int(), color }).nullable(),
});

export const ScriptSchema = z.object({
  title: z.string(),
  disclaimer: z.string(),
  shots: z.array(ShotSchema).min(6).max(20),
});
export type GeneratedScript = z.infer<typeof ScriptSchema>;
