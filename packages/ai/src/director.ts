import { z } from "zod";
import { portableSchema } from "./generate";
import { HOOK_RULES } from "./formats";
import { routeFor, type Keys, type ProviderChoice } from "./providers";
import type { ProductBrief } from "./research";

/** What the user fills in on the brief screen. */
export const BriefSchema2 = z.object({
  hook: z.string().describe("the ad angle / hook idea"),
  message: z.string().default(""),
  audience: z.string().default(""),
  language: z.enum(["hinglish", "hindi", "english"]).default("hinglish"),
  cta: z.string().default(""),
  productUrl: z.string().default(""),
  platform: z.enum(["instagram-reel", "youtube-shorts", "youtube", "square-feed"]).default("instagram-reel"),
  lengthSec: z.number().default(30),
  style: z.enum(["chibi", "pixel", "folk", "puppet", "diorama", "storybook", "cel"]).default("chibi"),
});
export type VideoBrief = z.infer<typeof BriefSchema2>;

export const PLATFORM = {
  "instagram-reel": { aspect: "9:16", label: "Instagram Reel" },
  "youtube-shorts": { aspect: "9:16", label: "YouTube Shorts" },
  youtube: { aspect: "16:9", label: "YouTube (long form)" },
  "square-feed": { aspect: "1:1", label: "Square feed post" },
} as const;

const SETS = ["home", "kitchen", "bedroom", "bathroom", "office", "clinic", "street", "park", "gym", "temple", "palace", "night-sky", "abstract"] as const;
const POSES = ["stand", "wave", "point", "think", "worried", "happy", "shrug", "belly", "drink", "hold", "present", "facepalm", "sleepy", "cheer", "namaste", "bow", "walk"] as const;
const EXPR = ["neutral", "happy", "sad", "worried", "surprised", "angry", "sleepy", "pain", "determined"] as const;
const PROPS = ["product", "glass", "fizz-glass", "plate", "phone", "clock", "laptop", "bottle", "pills", "fruit", "tea", "heart", "zzz", "sparkles", "check", "cross", "arrow-up", "arrow-down", "money", "sweat", "lightning", "question", "exclaim", "table"] as const;
const ORGANS = ["gut", "stomach", "brain", "blood", "skin", "hair", "liver", "heart", "lungs"] as const;
const hex = z.string().describe("hex colour like #C98A5E");

const Look = z.object({
  skin: z.enum(["#F1C9A5", "#D9A27A", "#C98A5E", "#9C6B4A", "#6E4A33"]),
  hair: z.enum(["short", "bun", "ponytail", "bald", "long", "crown", "turban"]),
  hairColor: hex,
  top: hex,
  bottom: hex,
  pattern: z.enum(["none", "dots", "stripes"]),
  glasses: z.boolean(),
  moustache: z.boolean(),
  beard: z.boolean(),
  bindi: z.boolean(),
  dupatta: z.string().describe("hex colour or empty string"),
  coat: z.boolean().describe("doctor's white coat"),
  scale: z.number().describe("1 adult, 0.86 teen, 0.7 child"),
});

const Actor = z.object({
  id: z.string(),
  x: z.number().describe("0..1 position across the stage"),
  pose: z.enum(POSES),
  toPose: z.enum(POSES).describe("the action this character does during the shot (can equal pose)"),
  expression: z.enum(EXPR),
  toExpression: z.enum(EXPR),
  facing: z.union([z.literal(1), z.literal(-1)]),
  walk: z.enum(["none", "in-left", "in-right", "out-left", "out-right"]),
  behind: z.boolean().describe("true when standing behind a table/counter"),
});

const Scene = z.object({
  kind: z.enum(["toon", "body", "product-hero"]),
  set: z.enum(SETS),
  time: z.enum(["day", "night", "sunset"]),
  cast: z.array(Actor).describe("toon scenes: 1-3 actors; empty for body"),
  props: z.array(z.object({ kind: z.enum(PROPS), x: z.number(), y: z.number(), size: z.number().describe("px, 80-260"), inHand: z.string().describe("actor id holding it, or empty"), appearAt: z.number() })),
  thought: z.object({ of: z.string(), prop: z.enum(PROPS) }).nullable(),
  camera: z.enum(["wide", "medium", "close", "push", "pan", "shake"]),
  focus: z.string().describe("actor id the camera frames"),
  organ: z.enum(ORGANS).describe("body scenes only"),
  state: z.enum(["bad", "fixing", "good"]).describe("body scenes only"),
  presenter: z.string().describe("product-hero: actor id presenting, or empty"),
});

export const ToonPlanSchema = z.object({
  title: z.string(),
  cast: z.array(z.object({ id: z.string(), name: z.string(), look: Look })).describe("1-3 recurring characters"),
  disclaimer: z.string(),
  keyword: z.string().describe("one-word comment keyword, uppercase"),
  shots: z.array(
    z.object({
      vo: z.string(),
      caption: z.object({ top: z.string(), punch: z.string() }),
      scene: Scene,
      sfx: z.enum(["whoosh", "pop", "ding", "boom", "tick", "fizz", "none"]),
    }),
  ),
});
export type ToonPlan = z.infer<typeof ToonPlanSchema>;

const SYSTEM = `You are the director of a code-animated cartoon studio making Indian short-form videos. You turn a brief into a shot-by-shot plan for a fixed animation engine (characters with poses, sets, props, body cutaways). Every shot must be playable by the engine using ONLY the listed values.
Craft: show, don't tell. Each shot has one clear visual action (pose -> toPose) that matches its line. Vary camera (wide to establish, medium/close for reactions, push for reveals, shake for shock). Keep characters consistent. Use body scenes to explain HOW the problem happens and how it gets fixed. The product appears via product-hero once (and optionally in a hand or thought bubble).
Safety: modest claims only, no cure/treat/replace-medicine, no invented statistics, short disclaimer (max 110 chars).
Return only JSON.`;

export async function directToon(input: { brief: VideoBrief; product?: ProductBrief | null; keys: Keys; provider: ProviderChoice; model?: string | null; onAttempt?: (l: string) => void }): Promise<ToonPlan & { by: string }> {
  const b = input.brief;
  const long = b.platform === "youtube" || b.lengthSec > 75;
  const shotCount = Math.max(6, Math.min(long ? 70 : 20, Math.round(b.lengthSec / (long ? 3.2 : 2.2))));
  const lang =
    b.language === "english"
      ? "English VO and captions."
      : b.language === "hindi"
        ? "Hindi VO in Devanagari; captions in Devanagari, short."
        : "Hinglish: VO in Devanagari Hindi (English words allowed); captions in Latin-script Hinglish.";
  const prompt = [
    `BRIEF: hook/angle: ${b.hook}. Message: ${b.message || "(from the product)"}. Audience: ${b.audience || "Indian families"}. CTA: ${b.cta || "comment the keyword"}.`,
    `PLATFORM: ${PLATFORM[b.platform].label} (${PLATFORM[b.platform].aspect}). TARGET LENGTH: ~${b.lengthSec}s, so about ${shotCount} shots.`,
    `LANGUAGE: ${lang}`,
    long ? "LONG FORM: build a full arc (hook, setup, 2-3 acts that teach, payoff, CTA). Shots can run 2-5 s." : HOOK_RULES,
    `ENGINE VALUES: sets ${SETS.join(", ")}; poses ${POSES.join(", ")}; expressions ${EXPR.join(", ")}; props ${PROPS.join(", ")}; organs ${ORGANS.join(", ")}.`,
    `RULES: actor x values 0.2-0.8 and at least 0.3 apart; a held prop uses inHand=<actor id> (x/y ignored); placed props use x 0..1 and y 0.3..0.75 of the frame; body scenes have empty cast; set focus to an actor in the shot.`,
    input.product ? `PRODUCT (researched): ${JSON.stringify(input.product).slice(0, 5000)}` : "No product: this is a pure story/explainer; skip product-hero.",
  ].join("\n\n");
  const schema = portableSchema(z.toJSONSchema(ToonPlanSchema));
  const errors: string[] = [];
  for (const m of routeFor(input.provider, input.keys, input.model)) {
    input.onAttempt?.(`${m.id}/${m.model}`);
    try {
      const plan = ToonPlanSchema.parse(JSON.parse(await m.generateJson({ system: SYSTEM, prompt, schema })));
      if (plan.shots.length < 5) throw new Error(`only ${plan.shots.length} shots`);
      const ids = new Set(plan.cast.map((c) => c.id));
      for (const s of plan.shots) for (const a of s.scene.cast) if (!ids.has(a.id)) throw new Error(`shot uses unknown actor ${a.id}`);
      return { ...plan, by: `${m.id}/${m.model}` };
    } catch (e) {
      errors.push(`${m.id}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300));
    }
  }
  throw new Error(errors.length ? `Director failed: ${errors.join(" | ")}` : "No script model is connected. Add a key in Settings → Connectors.");
}

/** Plan -> engine script (drops fields that don't apply to each scene kind). */
export function planToToonScript(plan: ToonPlan, opts: { id: string; style: VideoBrief["style"]; aspect: "9:16" | "16:9" | "1:1"; voiceId: string; language: VideoBrief["language"]; productImage?: string }) {
  return {
    id: opts.id,
    format: "toon" as const,
    style: opts.style,
    aspect: opts.aspect,
    title: plan.title,
    voiceId: opts.voiceId,
    language: opts.language,
    productImage: opts.productImage,
    keyword: plan.keyword,
    disclaimer: plan.disclaimer,
    cast: plan.cast.map((c) => ({ ...c, look: { ...c.look, dupatta: c.look.dupatta || undefined } })),
    shots: plan.shots.map((s) => {
      const sc = s.scene;
      const scene =
        sc.kind === "body"
          ? { kind: "body" as const, organ: sc.organ, state: sc.state }
          : sc.kind === "product-hero"
            ? { kind: "product-hero" as const, set: sc.set, presenter: sc.presenter || null }
            : {
                kind: "toon" as const,
                set: sc.set,
                time: sc.time,
                camera: sc.camera,
                focus: sc.focus || null,
                thought: sc.thought,
                cast: sc.cast,
                props: sc.props.map((p) => ({ ...p, inHand: p.inHand || undefined })),
              };
      return { vo: s.vo, caption: s.caption, sfx: s.sfx, scene };
    }),
  };
}
