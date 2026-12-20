import { z } from "zod";
import { portableSchema } from "./generate";
import { HOOK_RULES } from "./formats";
import { routeFor, type Keys, type ProviderChoice } from "./providers";
import type { ProductBrief } from "./research";
import { ALL_SETS, PLACE_SETS, type TopicBrief } from "./topic";

export const STYLE_IDS = ["chibi", "pixel", "folk", "puppet", "diorama", "storybook", "cel", "collage", "chalk", "kinetic", "bhakti"] as const;
export const FORMAT_IDS = ["auto", "story", "documentary", "explainer", "kinetic", "devotional"] as const;

/** What the user fills in on the brief screen. */
export const BriefSchema2 = z.object({
  hook: z.string().describe("the topic, place, product angle or hook idea"),
  message: z.string().default(""),
  audience: z.string().default(""),
  language: z.enum(["hinglish", "hindi", "english"]).default("hinglish"),
  cta: z.string().default(""),
  productUrl: z.string().default(""),
  platform: z.enum(["instagram-reel", "youtube-shorts", "youtube", "square-feed"]).default("instagram-reel"),
  lengthSec: z.number().default(30),
  format: z.enum(FORMAT_IDS).default("auto"),
  voiceId: z.string().default("").describe("ElevenLabs voice; empty = default for the language"),
  review: z.boolean().default(false).describe("stop after the storyboard so the user can edit and approve"),
  approved: z.boolean().default(false),
  style: z.enum([...STYLE_IDS, "auto"]).default("auto"),
});
export type VideoBrief = z.infer<typeof BriefSchema2>;
export type StyleId = (typeof STYLE_IDS)[number];
export type VideoFormatId = Exclude<(typeof FORMAT_IDS)[number], "auto">;

export const PLATFORM = {
  "instagram-reel": { aspect: "9:16", label: "Instagram Reel" },
  "youtube-shorts": { aspect: "9:16", label: "YouTube Shorts" },
  youtube: { aspect: "16:9", label: "YouTube (long form)" },
  "square-feed": { aspect: "1:1", label: "Square feed post" },
} as const;

/** The visual grammar of each format family (summarised from the reference repos: vox-director, lemo-opuscar, huashu-art-motion, manim, brag). */
export const FORMAT_GRAMMAR: Record<VideoFormatId, { name: string; defaultStyle: StyleId; mix: string }> = {
  story: {
    name: "Cartoon story",
    defaultStyle: "chibi",
    mix: "Character-led story (the joykingraj / zhscience grammar): ONE named protagonist (plus 1-2 family members) living the topic in ONE main location, 70% toon shots that act out exactly what the voice says, short body/diagram cutaways that come straight back to the character, at most 1 kinetic shot for the key number, product-hero once only if there is a product. If the topic is a real place, the story happens THERE (use its place sets).",
  },
  documentary: {
    name: "Documentary / Vox-style",
    defaultStyle: "collage",
    mix: "Documentary (Vox / map-explainer grammar), still told through one person: open on the place itself, follow one character (a pilgrim, a priest, a trader) through it, use at most ONE map to locate it, 2-3 collage shots for a quote or date, one timeline diagram if history matters, one kinetic shot for the striking number, and many place establishing shots so the viewer SEES the location.",
  },
  explainer: {
    name: "Science explainer",
    defaultStyle: "chalk",
    mix: "Science explainer (zhscience / Manim grammar): ONE character in ONE everyday setting experiences the phenomenon (the leg bouncing at the desk); the camera keeps returning to them; body cutaways and diagrams that build step by step show the mechanism; one kinetic shot for the study number; no maps unless geography is the point.",
  },
  devotional: {
    name: "Spiritual / Bhakti",
    defaultStyle: "bhakti",
    mix: `Devotional reel (reverse-engineered from a viral Hanuman-ji vidhi reel). EVERY shot is kind "devotional". Calm and reverent voice, but the PICTURE changes every phrase: each shot is ONE phrase of 3-9 words (about 1.5-3 s). Never two consecutive shots with the same backdrop + action + camera.
SCRIPT BEATS (in this order):
1. Hook: the secret practice and its promised result in one breath, e.g. "एक ऐसी विद्या है, जिसे रात को जप कर सो जाइए, और सुबह होने से पहले हनुमान जी सपने में आकर आपके प्रश्न का उत्तर दे जाते हैं।"
2. Affirm as belief: "जी हाँ, मान्यता है..."
3. Save + comment BEFORE the method: "पर विधि जानने से पहले ये reel अभी save कर लीजिए, नहीं तो ये reel खो जाएगी, और comment में <जय ...> ज़रूर लिखिए।"
4. The विधि, step by step, in polite आप-form imperatives (कीजिए / बैठिए / बोलिए): purity and time, ध्यान, then the EXACT authentic mantra / doha / chaupai from the research, quoted in full on its own shot(s), then the humble request.
5. The promised result again, framed as मान्यता.
6. One rule or caution ("सपने में जो भी संकेत मिले, वो किसी को भी नहीं बताना है।").
7. Share + comment: "<कथा / उपाय> की ये बात जिसे नहीं पता, उसे ज़रूर भेजिए। Comment में लिखिए, <जय ...>।"
LANGUAGE: pure, simple Hindi in Devanagari (only "reel", "save", "comment" in Latin). Never invent a mantra: if the research has no authentic text, use the deity's well-known naam-jap instead.
SHOW THE ACTION THE WORDS DESCRIBE (most important). Use the "action" field whenever the line describes doing something:
- placing / lighting a diya at the door or outside -> backdrop house-front (evening) + action place-diya
- lighting a diya / jyot inside -> action light-diya (close-up), camera close
- bhog / prasad / kheer / naivedya -> action offer-bhog (with the deity in the arch)
- mantra N times / jap / mala -> line with the mantra: devotee pray-close (deity in bubble); "108 बार" -> action chant-mala (counter)
- cleaning the house / jhadu -> backdrop house-front-day + action sweep
- bath / snan -> backdrop river-ghat + action bathe;  water to the sun / arghya -> river-ghat + action arghya
- aarti -> action aarti;  bell -> action ring-bell;  kalava / mauli -> action tie-kalava
- the deity coming home / blessing the house -> backdrop house-front + action deity-enter (Lakshmi leaves golden footprints + coins)
- wealth / barkat / prosperity -> action coins
camera: alternate push / pull / drift / rise / close between consecutive shots.
VISUAL GRAMMAR (other devotional fields): dreams/night practice -> backdrop village-night + devotee sleep + deity in bubble; the deity's presence -> deity on cloud (attendant for "दूत"); "save this reel" -> scroll hand, "खो जाएगी" -> scroll fly; preparation/ध्यान/mantra -> backdrop shrine with devotee wash / kneel / meditate (props murtis while the mantra is recited, deity in bubble while meditating on Him); asking -> devotee pray-close with diya; sleeping after -> shrine + sleep; result/morning -> backdrop sunrise, deity on cloud, devotee kneel; caution -> shrine with light sun; share -> scroll two-hands; final comment -> moon-cloud with deity at moon and flowers. Topic objects: Shiv topics show the shivling (with jal while water is offered), Tulsi topics the tulsi pot, aarti the bell + diya, puja the kalash. caption.punch = the ONE key word of that line (shown in saffron).
SAFETY: always "मान्यता है"; no promises about health, money or cures; no fear; deeply respectful.`,
  },
  kinetic: {
    name: "Kinetic launch",
    defaultStyle: "kinetic",
    mix: "Launch-film / kinetic typography grammar: fast cuts, 50% kinetic shots (2-4 word slams, big numbers counting up), product-hero for the reveal, short toon shots for the before/after moment, a bars or compare diagram for proof. Lines are short and punchy.",
  },
};

const POSES = ["stand", "wave", "point", "think", "worried", "happy", "shrug", "belly", "drink", "hold", "present", "facepalm", "sleepy", "cheer", "namaste", "bow", "walk"] as const;
const EXPR = ["neutral", "happy", "sad", "worried", "surprised", "angry", "sleepy", "pain", "determined"] as const;
const PROPS = ["product", "glass", "fizz-glass", "plate", "phone", "clock", "laptop", "bottle", "pills", "fruit", "tea", "heart", "zzz", "sparkles", "check", "cross", "arrow-up", "arrow-down", "money", "sweat", "lightning", "question", "exclaim", "table", "diya", "bell", "lotus", "om", "flag", "book", "globe", "pin", "fire", "boat", "crown", "sword", "scroll", "camera", "rocket", "atom", "dna", "brain-icon"] as const;
const ORGANS = ["gut", "stomach", "brain", "blood", "skin", "hair", "liver", "heart", "lungs"] as const;
const KINDS = ["toon", "place", "map", "diagram", "kinetic", "collage", "body", "product-hero", "devotional"] as const;
const hex = z.string().describe("hex colour like #C98A5E");

const Look = z.object({
  skin: z.enum(["#F1C9A5", "#D9A27A", "#C98A5E", "#9C6B4A", "#6E4A33"]),
  hair: z.enum(["short", "bun", "ponytail", "bald", "long", "crown", "turban"]),
  hairColor: hex,
  top: hex,
  bottom: hex,
  pattern: z.enum(["none", "dots", "stripes"]).default("none"),
  glasses: z.boolean().default(false),
  moustache: z.boolean().default(false),
  beard: z.boolean().default(false),
  bindi: z.boolean().default(false),
  dupatta: z.string().default("").describe("hex colour or empty string"),
  coat: z.boolean().default(false).describe("doctor's white coat"),
  scale: z.number().default(1).describe("1 adult, 0.86 teen, 0.7 child"),
});

const Actor = z.object({
  id: z.string(),
  x: z.number().describe("0..1 position across the stage"),
  pose: z.enum(POSES),
  toPose: z.enum(POSES).describe("the action this character does during the shot (can equal pose)"),
  expression: z.enum(EXPR),
  toExpression: z.enum(EXPR),
  facing: z.union([z.literal(1), z.literal(-1)]).default(1),
  walk: z.enum(["none", "in-left", "in-right", "out-left", "out-right"]).default("none"),
  behind: z.boolean().default(false).describe("true when standing behind a table/counter"),
});

/** One flat scene object (portable across providers); only the fields of its kind are read. */
const Scene = z.object({
  kind: z.enum(KINDS),
  // toon / place / collage / product-hero
  set: z.enum(ALL_SETS).default("street"),
  time: z.enum(["day", "night", "sunset"]).default("day"),
  // toon
  cast: z.array(Actor).default([]).describe("toon: 1-3 actors; empty otherwise"),
  props: z.array(z.object({ kind: z.enum(PROPS), x: z.number(), y: z.number(), size: z.number().describe("px, 80-260"), inHand: z.string().default(""), appearAt: z.number().default(0) })).default([]),
  thought: z.object({ of: z.string(), prop: z.enum(PROPS) }).nullable().default(null),
  camera: z.enum(["wide", "medium", "close", "push", "pan", "shake"]).default("wide"),
  focus: z.string().default(""),
  // body (label = 1-2 word pill, e.g. COLD, ACTIVE, CALM)
  organ: z.enum(ORGANS).default("gut"),
  state: z.enum(["bad", "fixing", "good"]).default("bad"),
  // product-hero
  presenter: z.string().default(""),
  // place
  label: z.string().default("").describe("place: big name plate, e.g. VARANASI; empty for none"),
  sublabel: z.string().default(""),
  move: z.enum(["drift", "rise", "zoom-in", "zoom-out"]).default("drift").describe("place: camera move"),
  crowd: z.boolean().default(false),
  // map
  pins: z.array(z.object({ name: z.string(), lat: z.number(), lon: z.number(), note: z.string().default("") })).default([]),
  river: z.array(z.object({ lat: z.number(), lon: z.number() })).default([]).describe("map: optional river polyline"),
  riverName: z.string().default(""),
  mapFocus: z.number().default(-1).describe("map: index of the pin to zoom to, -1 none"),
  route: z.boolean().default(false),
  // diagram
  mode: z.enum(["cycle", "flow", "timeline", "compare", "bars"]).default("flow"),
  title: z.string().default(""),
  items: z.array(z.object({ label: z.string(), value: z.number().nullable().default(null), note: z.string().default("") })).default([]),
  highlight: z.number().default(-1),
  breakAt: z.number().default(-1).describe("cycle: index of the link that breaks, -1 none"),
  // kinetic
  lines: z.array(z.string()).default([]).describe("kinetic: 1-4 short lines (1-3 words each)"),
  accent: z.number().default(-1),
  number: z.object({ value: z.number(), prefix: z.string().default(""), suffix: z.string().default(""), label: z.string().default("") }).nullable().default(null),
  // devotional
  backdrop: z.enum(["village-night", "shrine", "sunrise", "moon-cloud", "temple-night", "sky", "house-front", "house-front-day", "river-ghat"]).default("village-night"),
  action: z.enum(["none", "place-diya", "light-diya", "offer-bhog", "chant-mala", "sweep", "bathe", "aarti", "arghya", "deity-enter", "coins", "ring-bell", "tie-kalava"]).default("none").describe("devotional: what happens during the shot"),
  camera2: z.enum(["push", "pull", "drift", "close", "rise"]).default("push").describe("devotional camera move"),
  devotee: z.enum(["none", "sleep", "kneel", "meditate", "pray-close", "wash", "offer", "walk"]).default("none"),
  devoteeLook: z.enum(["male", "female", "elder"]).default("male"),
  deity: z.enum(["hanuman", "shiva", "krishna", "ram", "ganesha", "lakshmi", "durga", "sai", "none"]).default("none"),
  deityAt: z.enum(["cloud", "bubble", "arch", "moon"]).default("cloud"),
  attendant: z.boolean().default(false),
  scroll: z.enum(["none", "hand", "fly", "two-hands"]).default("none"),
  bhaktiProps: z.array(z.enum(["diya", "kalash", "mala", "bell", "lotus", "murtis", "flowers", "shivling", "jal", "tulsi", "shankh"])).default([]),
  light: z.enum(["moon", "sun"]).default("moon"),
  // collage
  headline: z.string().default(""),
  date: z.string().default(""),
  quote: z.string().default(""),
  highlightText: z.string().default("").describe("collage: exact phrase from quote to highlight"),
});

export const ToonPlanSchema = z.object({
  title: z.string(),
  narration: z.string().default("").describe("the full voice-over as one continuous spoken script, written BEFORE the shots"),
  cast: z.array(z.object({ id: z.string(), name: z.string(), look: Look })).default([]).describe("0-3 recurring characters"),
  disclaimer: z.string().default(""),
  keyword: z.string().default("").describe("one-word comment keyword, uppercase"),
  shots: z.array(
    z.object({
      vo: z.string(),
      visual: z.string().default("").describe("one plain sentence: what the viewer SEES in this shot (for the storyboard), e.g. 'A woman places a lit ghee diya on the threshold of her house at dusk'"),
      caption: z.object({ top: z.string(), punch: z.string() }),
      scene: Scene,
      sfx: z.enum(["whoosh", "pop", "ding", "boom", "tick", "fizz", "none"]).default("whoosh"),
    }),
  ),
});
export type ToonPlan = z.infer<typeof ToonPlanSchema>;

const SYSTEM = `You are the director of a code-animated studio making Indian short-form and YouTube videos about ANY subject: products, places and cities, history, science, culture, people. You turn a brief (and research) into a shot-by-shot plan for a fixed animation engine. Every shot must be playable using ONLY the listed values.
Scene kinds:
- toon: cartoon characters acting in a set (pose -> toPose is the action). Use a place set when the action happens somewhere real.
- place: establishing shot of a location with no characters (shows what it LOOKS like): set, time, move, optional label/sublabel name plate and crowd.
- map: schematic map with real pins (lat/lon), optional river polyline and route; mapFocus zooms to one pin.
- diagram: Manim-style build-up: cycle (with optional breakAt), flow (steps), timeline (items with value = year), compare (2 items), bars (items with numeric value).
- kinetic: big kinetic type: 1-4 short lines, optional accent line index and a counting number.
- collage: documentary paper collage: headline clipping + date + a quote with a highlighted phrase; with a real-place set it adds a torn photo of that place.
- body: inside-the-body cutaway (organ, state bad|fixing|good, and label: a 1-2 word pill that fits the topic, e.g. COLD, ACTIVE, CALM; product videos can use BLOCKED/HEALTHY).
- product-hero: the product reveal (only when there is a product).
- devotional: bhakti scene: backdrop, devotee action, deity and where it appears (cloud / bubble / arch / moon), scroll, bhaktiProps, light.
SCRIPT (this matters most; write the narration first, then cut it into shots):
1. Hook, first 2 seconds: a direct question or a startling claim about the exact topic, aimed at "you" or at a relatable person. e.g. "Why does your leg start bouncing when you sit, without you even noticing?" / "Sugar वाले पापा के हाथ कांपे, तो एक और गोली मत देना।"
2. The relatable moment or the common belief: "It looks like nerves, but..." / show the person in the situation.
3. Open a loop to hold attention: "And the strangest part?" / "पर रुको..." / "So who's moving it?"
4. The mechanism, step by step, in plain words; every step is something we can SEE.
5. One concrete proof from the research (a study, a number), said simply and naturally.
6. The payoff that closes the loop, then a practical takeaway if there is one.
7. A share CTA that names a person: "Send this to the friend whose leg never stops." / "जिस घर में sugar की गोली है, वहाँ ये reel भेजो।"
Voice: talk like a friend telling a gripping story. Full, flowing sentences joined with but / so / and then / that's why / लेकिन / तो / इसीलिए. NEVER telegraphic fragments, labels or lists of nouns ("Hindu मान्यता: जन्म, मृत्यु, फिर जन्म" is wrong). Never read out years, citations or names that are hard to pronounce; say "a study of 500 people" instead of naming the journal. Numbers in words the narrator would say.
Characters: one named protagonist (Papa, Dadi, Riya, Arjun) the viewer follows from start to end, in one main place.
Mantras: write them correctly in Devanagari with the anusvara (ॐ ह्रीं श्रीं क्लीं ...), exactly as in the scripture; the voice layer handles pronunciation.
Cutting: each shot.vo is the NEXT consecutive piece of the narration (a phrase or short sentence, 5-14 words); all shot.vo joined with spaces must equal the narration exactly. The picture of each shot shows literally what its words say.
Craft: show, don't tell. If the subject is a place, the viewer must SEE that place: establishing shots, the map, its landmarks, its people and rituals. Every line of voice-over has a matching picture. Vary scene kinds and camera; never two identical shots in a row. Facts come only from the research; never invent numbers.
Safety: respectful with religion, death and culture; for health only modest claims and a short disclaimer (max 110 chars); otherwise disclaimer can be empty.
Return only JSON.`;

const pickFormat = (b: VideoBrief, product: ProductBrief | null, topic: TopicBrief | null): VideoFormatId => {
  if (b.format !== "auto") return b.format;
  if (product) return "story";
  if ((topic && topic.kind === "spiritual") || /हनुमान|बजरंग|शिव|महादेव|कृष्ण|राम|गणेश|लक्ष्मी|दुर्गा|मंत्र|उपाय|व्रत|पूजा|कथा|आरती|जप|hanuman|bajrang|shiv|mahadev|krishna|ganesh|lakshmi|durga|mantra|upay|vrat|puja|pooja|katha|aarti|bhakti|chalisa/i.test(b.hook)) return "devotional";
  // the reference reels are all character-led: a story by default, an explainer for pure science
  if (topic && ["science", "how-to"].includes(topic.kind)) return "explainer";
  return "story";
};
export const resolveStyle = (b: VideoBrief, format: VideoFormatId): StyleId => (b.style === "auto" ? FORMAT_GRAMMAR[format].defaultStyle : b.style);

export async function directToon(input: { brief: VideoBrief; product?: ProductBrief | null; topic?: TopicBrief | null; keys: Keys; provider: ProviderChoice; model?: string | null; onAttempt?: (l: string) => void }): Promise<ToonPlan & { by: string; format: VideoFormatId }> {
  const b = input.brief;
  const product = input.product ?? null;
  const topic = input.topic ?? null;
  const format = pickFormat(b, product, topic);
  const g = FORMAT_GRAMMAR[format];
  const long = b.platform === "youtube" || b.lengthSec > 75;
  const devotional = format === "devotional";
  const shotCount = Math.max(6, Math.min(long ? 70 : 28, Math.round(b.lengthSec / (devotional ? 2.6 : long ? 3.2 : 2.4))));
  // spoken at ~1.15x: about 2.7 words/s in English, a little fewer in Hindi
  const words = Math.round(b.lengthSec * (devotional ? 2.5 : b.language === "english" ? 2.7 : 2.4));
  const lang = devotional
    ? "Hindi in Devanagari, simple and reverent (only reel / save / comment in Latin). Captions are the spoken line itself."
    : b.language === "english"
      ? "English VO and captions."
      : b.language === "hindi"
        ? "Hindi VO in Devanagari; captions in Devanagari, short."
        : "Hinglish, the way Indians actually talk: Hindi words in Devanagari and everyday English words in Latin script inside the same sentence (\"Sugar वाले पापा\", \"एक reel देखी थी\", \"study कहती है\"); captions in Latin-script Hinglish.";
  const prompt = [
    `BRIEF: ${b.hook}. ${b.message ? `Message: ${b.message}.` : ""} Audience: ${b.audience || "Indian viewers"}. ${b.cta ? `CTA: ${b.cta}.` : ""}`,
    `FORMAT: ${g.name}. ${g.mix}`,
    `PLATFORM: ${PLATFORM[b.platform].label} (${PLATFORM[b.platform].aspect}). TARGET LENGTH: ~${b.lengthSec}s, so EXACTLY ${shotCount} shots, and about ${words} words of voice-over in total (${Math.round(words / shotCount)} words per shot on average). Do not write a shorter video. ${devotional ? "Every shot is a devotional scene." : "Scene-kind budget: at most 1 map, 2 kinetic, 3 collage; the rest toon/place/body/diagram."}`,
    `LANGUAGE: ${lang} Place names, map pins, labels, kinetic lines and collage text in English/Latin script.`,
    long ? "LONG FORM: build a full arc (hook, setup, 2-3 acts that teach, payoff, CTA). Shots can run 2-5 s." : HOOK_RULES,
    `ENGINE VALUES: scene kinds ${KINDS.join(", ")}; sets ${ALL_SETS.join(", ")} (real-place sets: ${PLACE_SETS.join(", ")}); poses ${POSES.join(", ")}; expressions ${EXPR.join(", ")}; props ${PROPS.join(", ")}; organs ${ORGANS.join(", ")}.`,
    `RULES: toon actors: one actor x 0.5, two actors x 0.28 and 0.72, three at 0.2 / 0.5 / 0.8; use camera medium or close only for a single-actor shot or when the focus actor speaks; held prop uses inHand=<actor id>; placed props x 0..1, y 0.3..0.75; set focus to an actor in the shot; use a map only when geography matters to the story (never just to show where a study was done); a map needs 2-5 pins with real coordinates spanning a readable region (the place plus 1-3 well-known reference cities or sites), plus the river polyline when a river matters; for each real place use the set the research gave it (e.g. Varanasi/Kashi = ghats, cremation-ghat, aarti); numbers: kinetic number values stay readable (8.4 with suffix " million", not 8400000); diagram items 2-6, labels 1-3 words; kinetic lines 1-3 words each; collage highlightText must be an exact substring of quote. Fields not used by a scene kind can be omitted.`,
    product ? `PRODUCT (researched): ${JSON.stringify(product).slice(0, 5000)}` : "No product: skip product-hero; keyword can be a topic word.",
    topic ? `RESEARCH (use these facts, places and coordinates; show the places): ${JSON.stringify(topic).slice(0, 7000)}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const schema = portableSchema(z.toJSONSchema(ToonPlanSchema, { io: "input" }));
  const errors: string[] = [];
  for (const m of routeFor(input.provider, input.keys, input.model)) {
    input.onAttempt?.(`${m.id}/${m.model}`);
    try {
      const plan = ToonPlanSchema.parse(JSON.parse(await m.generateJson({ system: SYSTEM, prompt, schema })));
      if (plan.shots.length < 5) throw new Error(`only ${plan.shots.length} shots`);
      const ids = new Set(plan.cast.map((c) => c.id));
      for (const s of plan.shots) s.scene.cast = s.scene.cast.filter((a) => ids.has(a.id));
      return { ...plan, by: `${m.id}/${m.model}`, format };
    } catch (e) {
      errors.push(`${m.id}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300));
    }
  }
  throw new Error(errors.length ? `Director failed: ${errors.join(" | ")}` : "No script model is connected. Add a key in Settings → Connectors.");
}

type Sc = ToonPlan["shots"][number]["scene"];
const placeOf = (sc: Sc) => ((PLACE_SETS as readonly string[]).includes(sc.set) ? sc.set : "city");

/** One plan scene -> engine scene; incomplete scenes degrade to something that still shows the subject. */
function toEngineScene(sc: Sc, hasProduct: boolean): Record<string, unknown> {
  switch (sc.kind) {
    case "body":
      return { kind: "body", organ: sc.organ, state: sc.state, label: sc.label || undefined };
    case "product-hero":
      if (!hasProduct) return { kind: "place", set: sc.set, time: sc.time, camera: "zoom-in" };
      return { kind: "product-hero", set: (PLACE_SETS as readonly string[]).includes(sc.set) ? "abstract" : sc.set, presenter: sc.presenter || null };
    case "place":
      return { kind: "place", set: sc.set, time: sc.time, camera: sc.move, label: sc.label || undefined, sublabel: sc.sublabel || undefined, crowd: sc.crowd };
    case "map":
      if (sc.pins.length < 2) return { kind: "place", set: placeOf(sc), time: sc.time, camera: "zoom-in", label: sc.pins[0]?.name || sc.title || undefined, sublabel: sc.pins[0]?.note || undefined };
      return { kind: "map", title: sc.title || undefined, pins: sc.pins.slice(0, 6).map((p) => ({ ...p, note: p.note || undefined })), river: sc.river.length > 1 ? sc.river : undefined, riverName: sc.riverName || undefined, focus: sc.mapFocus >= 0 && sc.mapFocus < sc.pins.length ? sc.mapFocus : undefined, route: sc.route };
    case "diagram":
      if (sc.items.length < 2) return { kind: "kinetic", lines: [sc.title || sc.items[0]?.label || "…"], accent: 0 };
      return { kind: "diagram", mode: sc.mode, title: sc.title || undefined, items: sc.items.slice(0, 7).map((i) => ({ label: i.label, value: i.value ?? undefined, note: i.note || undefined })), highlight: sc.highlight >= 0 ? sc.highlight : undefined, breakAt: sc.breakAt >= 0 ? sc.breakAt : undefined };
    case "kinetic":
      return { kind: "kinetic", lines: (sc.lines.length ? sc.lines : [sc.title || sc.headline || "…"]).slice(0, 4), accent: sc.accent >= 0 ? sc.accent : undefined, number: sc.number ? { ...sc.number, prefix: sc.number.prefix || undefined, suffix: sc.number.suffix || undefined, label: sc.number.label || undefined } : undefined };
    case "devotional":
      return { kind: "devotional", backdrop: sc.backdrop, devotee: sc.devotee, devoteeLook: sc.devoteeLook, deity: sc.deity, deityAt: sc.deityAt, attendant: sc.attendant, scroll: sc.scroll, props: sc.bhaktiProps, light: sc.light, action: sc.action, camera: sc.camera2 };
    case "collage":
      return { kind: "collage", set: sc.set, time: sc.time, headline: sc.headline || sc.title || sc.label || "", date: sc.date || undefined, quote: sc.quote || undefined, highlight: sc.highlightText || undefined };
    default:
      return {
        kind: "toon",
        set: sc.set,
        time: sc.time,
        camera: sc.cast.length ? sc.camera : "wide",
        focus: sc.focus || sc.cast[0]?.id || null,
        thought: sc.thought,
        cast: sc.cast,
        props: sc.props.filter((p) => hasProduct || p.kind !== "product").map((p) => ({ ...p, inHand: p.inHand || undefined })),
      };
  }
}

/** Plan -> engine script. */
export function planToToonScript(plan: ToonPlan, opts: { id: string; style: StyleId; aspect: "9:16" | "16:9" | "1:1"; voiceId: string; language: VideoBrief["language"]; productImage?: string; format?: VideoFormatId }) {
  const devotional = opts.format === "devotional";
  return {
    ...(devotional ? { music: "music/devotional.mp3", voiceSettings: { stability: 0.6, style: 0.2, speed: 1.1 } } : {}),
    id: opts.id,
    format: "toon" as const,
    style: opts.style,
    aspect: opts.aspect,
    title: plan.title,
    voiceId: opts.voiceId,
    language: opts.language,
    productImage: opts.productImage,
    keyword: devotional ? undefined : plan.keyword || undefined,
    disclaimer: plan.disclaimer || undefined,
    cast: plan.cast.map((c) => ({ ...c, look: { ...c.look, dupatta: c.look.dupatta || undefined } })),
    shots: plan.shots.map((s) => ({ vo: s.vo, visual: s.visual, caption: s.caption, sfx: s.sfx, scene: toEngineScene(s.scene, !!opts.productImage) })),
  };
}

/** Storyboard edit: turn the user's plain-language description of a shot into engine scene fields. */
export async function sceneFromDescription(input: { description: string; vo: string; format: string; keys: Keys }): Promise<Record<string, unknown>> {
  const devotional = input.format === "devotional";
  const prompt = [
    `A video shot needs a new picture. Narration of the shot: "${input.vo}".`,
    `What the user wants to SEE: "${input.description}".`,
    devotional
      ? `Pick kind "devotional" and fill: backdrop, action, devotee, devoteeLook, deity, deityAt, scroll, bhaktiProps, light, camera2. ${FORMAT_GRAMMAR.devotional.mix.split("SHOW THE ACTION")[1] ?? ""}`
      : `Pick the best scene kind and fill only its fields. Kinds: ${KINDS.join(", ")}; sets ${ALL_SETS.join(", ")}; poses ${POSES.join(", ")}; props ${PROPS.join(", ")}.`,
    "Return only the scene JSON object.",
  ].join("\n");
  const schema = portableSchema(z.toJSONSchema(Scene, { io: "input" }));
  const errors: string[] = [];
  for (const m of routeFor("auto", input.keys)) {
    try {
      const sc = Scene.parse(JSON.parse(await m.generateJson({ system: "You map a shot description to a fixed animation engine's scene fields. Use only listed values.", prompt, schema })));
      return toEngineScene(sc, false);
    } catch (e) {
      errors.push(e instanceof Error ? e.message.slice(0, 160) : String(e));
    }
  }
  throw new Error(`Could not redraw the scene: ${errors.join(" | ") || "no script model connected"}`);
}
