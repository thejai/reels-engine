import { z } from "zod";
import { formatById, HOOK_RULES, type FormatId } from "./formats";
import { portableSchema } from "./generate";
import { routeFor, type Keys, type ProviderChoice } from "./providers";
import type { ProductBrief } from "./research";

/** Art direction per format: every generated image gets this style so a reel looks like one film. */
export const STYLE: Record<FormatId, string> = {
  "3d-cartoon-story":
    "3D animated movie still, stylised cartoon like a Pixar / Zack D. Films short: rounded clay-like characters with big expressive eyes, soft subsurface skin, warm cinematic lighting, shallow depth of field, rich detailed Indian home or street setting",
  "flat-vector-science":
    "flat 2D vector illustration in the style of a science explainer channel: simple geometric shapes, no outlines, muted dark teal background, mustard and blue accents, soft grain; when showing the body use a clean x-ray cutaway",
  "infographic-explainer":
    "clean editorial infographic illustration: cream paper background, bold red and navy accents, simple flat icons and labelled-diagram look (but no readable words), crisp shapes, lots of breathing room",
  "pixel-cutaway-timelapse":
    "16-bit pixel art like a retro game: crisp square pixels, limited palette, dark background, chunky readable shapes; body cutaways drawn as pixel cross-sections",
};

const FRAME_RULES =
  "Vertical 9:16 frame. Keep the top 22% of the frame calm and uncluttered (captions go there) and keep the main subject in the middle. Absolutely no text, letters, numbers, captions, logos or watermarks in the image (except the product's own printed label when the product is shown).";

const color = z.enum(["orange", "yellow", "green"]);
export const VisualShotSchema = z.object({
  vo: z.string(),
  caption: z.object({ top: z.string(), punch: z.string(), color, punchWord: z.number().int() }),
  visual: z.object({
    prompt: z.string().describe("What is in this picture: subject, action, setting, emotion, camera angle. Concrete and specific to the product's story. No style words, no text."),
    showsProduct: z.boolean().describe("true only on the 1-2 shots where the product is physically in the scene"),
    showsCharacter: z.boolean().describe("true when the recurring character appears"),
    camera: z.enum(["zoom-in", "zoom-out", "pan-left", "pan-right", "pan-up", "shake"]),
  }),
  badges: z.object({ items: z.array(z.string()), active: z.number().int(), color }).nullable(),
  sfx: z.enum(["whoosh", "pop", "ding", "boom", "tick", "fizz", "none"]),
});
export const VisualScriptSchema = z.object({
  title: z.string(),
  character: z.string().describe("one recurring character for the whole reel, described precisely (age, gender, face, hair, clothes, colors) so every image matches; empty if none"),
  disclaimer: z.string(),
  shots: z.array(VisualShotSchema),
});
export type VisualScript = z.infer<typeof VisualScriptSchema>;

const SYSTEM = `You are a top short-form video writer and art director for Indian Instagram reels. You write reels that stop the scroll in the first second, teach one useful thing, and show the product only as one natural step of the solution, never as an ad.
Safety: only use claims from the brief's allowedClaims; never say cure/treat/replace medicine; never invent statistics.
Return only JSON.`;

export async function generateVisualScript(input: {
  format: FormatId;
  brief: ProductBrief;
  idea?: string;
  keyword: string;
  provider: ProviderChoice;
  model?: string | null;
  keys: Keys;
  onAttempt?: (label: string) => void;
}): Promise<VisualScript & { by: string }> {
  const format = formatById(input.format)!;
  const prompt = [
    `FORMAT: ${format.name}. Visual style of every image: ${STYLE[input.format]}.`,
    `LANGUAGE: ${format.language === "hinglish" ? "Hinglish: VO in Devanagari Hindi (English words allowed), captions in Latin-script Hinglish." : "English, simple and punchy, Indian context."}`,
    HOOK_RULES,
    `STRUCTURE: shot 1 = hook (a vivid, specific moment of the pain from audiencePains, mid-action). Then 2-4 shots that SHOW the mechanism visually (inside the body / what's going wrong) so the viewer learns something. Then the turn, then a 2-3 step fix where the product is one step (badges optional), then the payoff, then a CTA shot asking to comment "${input.keyword}".`,
    `VISUALS: every shot must be a different, specific image that matches its VO line exactly. Vary angles (close-up, wide, top-down, macro, x-ray). Use the recurring character in about half the shots. Product shots: the real product (see packagingLook) placed naturally in the scene.`,
    `PRODUCT BRIEF (researched): ${JSON.stringify(input.brief)}`,
    input.idea ? `CREATOR'S BRIEF FOR THIS VIDEO (follow it): ${input.idea}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const schema = portableSchema(z.toJSONSchema(VisualScriptSchema));
  const errors: string[] = [];
  for (const model of routeFor(input.provider, input.keys, input.model)) {
    input.onAttempt?.(`${model.id}/${model.model}`);
    try {
      const raw = await model.generateJson({ system: SYSTEM, prompt, schema });
      const script = VisualScriptSchema.parse(JSON.parse(raw));
      if (script.shots.length < 6 || script.shots.length > 16) throw new Error(`wrote ${script.shots.length} shots (need 6-16)`);
      if (input.brief.productName && !script.shots.some((x) => x.visual.showsProduct)) throw new Error("no shot shows the product");
      return { ...script, by: `${model.id}/${model.model}` };
    } catch (e) {
      errors.push(`${model.id}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300));
    }
  }
  throw new Error(errors.length ? `Script model failed: ${errors.join(" | ")}` : "No script model is connected. Add a key in Settings → Connectors.");
}

/** Full image prompt for one shot. */
export function imagePrompt(format: FormatId, script: VisualScript, shot: VisualScript["shots"][number], brief: ProductBrief) {
  return [
    `${STYLE[format]}.`,
    shot.visual.prompt,
    shot.visual.showsCharacter && script.character ? `The character is exactly the person in the character reference image: ${script.character}.` : "",
    shot.visual.showsProduct ? `Include the exact product from the product reference photo (${brief.packagingLook}); keep its shape, colors and label identical, natural size, placed naturally in the scene, clearly visible.` : "",
    FRAME_RULES,
  ]
    .filter(Boolean)
    .join(" ");
}

export function characterSheetPrompt(format: FormatId, character: string) {
  return `${STYLE[format]}. Character reference: ${character}. Full body standing, front view, neutral friendly expression, plain simple background. One single character, centered. No text.`;
}
