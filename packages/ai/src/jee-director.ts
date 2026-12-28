/**
 * JEE reel director: question (+ rating) -> a 3D JeeScript (one persistent world + shots).
 * The reel SHOWS the physics/chemistry/maths happening; formulas only label what we see.
 */
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { Keys } from "./providers";
import { claude as claudeClient } from "./meter";
import { OverBudget, tokensFor } from "./jee-gen2";

/** [x,y,z]; also accepts {x,y,z} and numeric strings, which the model sometimes writes */
const V3 = z.preprocess(
  (v) => {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const o = v as Record<string, unknown>;
      return [o.x ?? o[0] ?? 0, o.y ?? o[1] ?? 0, o.z ?? o[2] ?? 0];
    }
    if (Array.isArray(v)) return [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0];
    return v;
  },
  z.tuple([z.coerce.number(), z.coerce.number(), z.coerce.number()]),
);
const Point = z.union([V3, z.string()]);

const ObjectSchema = z
  .object({
    id: z.string(),
    kind: z.string(),
    position: V3.optional(),
    rotation: V3.optional(),
    size: z.array(z.number()).optional(),
    color: z.string().optional(),
    material: z.string().optional(),
    opacity: z.number().optional(),
    label: z.string().optional(),
    points: z.array(Point).optional(),
    from: Point.optional(),
    to: Point.optional(),
    angle: z.number().optional(),
    sign: z.number().optional(),
    formula: z.string().optional(),
    range: z.tuple([z.number(), z.number()]).optional(),
    atoms: z.array(z.object({ el: z.string(), at: V3 })).optional(),
    bonds: z.array(z.array(z.number())).optional(),
    lattice: z.string().optional(),
    orbital: z.string().optional(),
    shape: z.string().optional(),
    dims: z.array(z.number()).optional(),
    visible: z.boolean().optional(),
  })
  .passthrough();

const ShotSchema = z
  .object({
    vo: z.string(),
    caption: z.object({ top: z.string().default(""), punch: z.string().default("") }).optional(),
    hold: z.coerce.number().optional(),
    camera: z.object({ from: V3.optional(), to: V3.optional(), lookAt: V3.optional(), fov: z.number().optional() }).optional(),
    tracks: z.array(z.object({ target: z.string(), prop: z.string(), keys: z.array(z.tuple([z.number(), z.unknown()])), ease: z.string().optional() })).optional(),
    motions: z.array(z.record(z.string(), z.unknown())).optional(),
    overlays: z.array(z.record(z.string(), z.unknown())).optional(),
    sfx: z.string().optional(),
  })
  .passthrough();

export const JeePlanSchema = z.object({
  title: z.string(),
  theme: z.enum(["studio-dark", "studio-light", "sand"]).catch("studio-dark"),
  world: z.array(ObjectSchema).min(1),
  shots: z.array(ShotSchema).min(5),
  /** ready-to-paste Instagram caption (Hinglish) */
  caption: z.string().default(""),
  hashtags: z.array(z.string()).default([]),
});
export type JeePlan = z.infer<typeof JeePlanSchema>;

/** Hard cap: reels must stay under 50 s. 8 s are the silent timer, so the voice gets ~40 s. */
export const JEE_MAX_WORDS = 100;
export const voWords = (plan: { shots: { vo: string }[] }) => plan.shots.reduce((n, s) => n + s.vo.split(/\s+/).filter(Boolean).length, 0);

const ENGINE = `ENGINE (three.js studio, real units):
- metres, y is UP, the floor is y = 0. A person is 1.7 m tall; a table top is 0.9 m. Keep the action inside x in [-1.6, 1.6], y in [0, 3.6], z in [-1, 1] so it fits a 9:16 phone frame.
- default camera: from [0, 1.8, 6] looking at [0, 1.4, 0], fov 38. The top ~35% of the frame is covered by the question card / formulas while they show, so when an overlay is on, aim the camera ABOVE the action (lookAt y higher) so the objects sit in the lower half. Subtitles sit at 73% height.
- Every shot should move the camera (from -> to), slowly: orbit a little, push in on the key moment, pull back for the reveal.
OBJECT KINDS (fields): block size[w,h,d] (origin at its base) | ball size[r] | cylinder size[r,h] | cone size[r,h] | rod size[len] | plank size[len,thick,depth] | disc size[r,thick] | ring size[R,tube] | hemisphere size[r] | incline size[len,depth] angle(deg) (rises to +x) | table size[w,h,d] | wall/ceiling size[w,h,d] (centered) | pulley size[r] | rope points[...] | spring from,to | arrow from,to,color,label (forces, velocities, fields) | path points (dotted trajectory) | label (floating text, size[h]) | charge sign(+1/-1) size[r] | plate size[t,h,d] | wire points | battery | resistor | bulb | magnet size[len] | coil size[r,len,turns] | field size[len] (arrows along +x, rotate it) | lens size[r] sign(+1 convex,-1 concave) | mirror size[h,w] | ray points (glowing light ray) | tank size[w,h,d] angle(fill % 0-100) | monkey (origin = its hands on the rope; body hangs 1.1 m below) | person | car | planet size[r] | tree size[trunkHeight] | atom size[orbitRadius] | molecule atoms[{el,at}] bonds[[i,j,order]] | lattice lattice(sc|bcc|fcc|nacl) size[a] | orbital orbital(s|px|py|pz|dxy|dz2) | axes size[len] | curve formula("Math.sin(x)" JS in x) range[x0,x1] (drawn in the xy plane from position) | surface formula(JS in x,y) range | polyhedron shape(cube|tetrahedron|pyramid|octahedron|prism|cuboid) size[s,(h,d)] | grid3d dims[nx,ny,nz] size[step].
Common fields: position, rotation (degrees), color (#hex), material (ceramic|plastic|metal|gold|copper|glass|wood|rubber|glow|liquid|chalk), opacity, label, visible.
Points: [x,y,z] or "obj:<id>" or "obj:<id>+[dx,dy,dz]" (follows the object as it moves; ropes/arrows attached this way stay attached).
TRACKS (per shot): {target: id|"camera", prop: position|rotation|scale|opacity|visible|progress|color|label, keys: [[t (0..1 of the shot), value], ...], ease: linear|inOut|out|in|bounce}. "progress" 0->1 draws arrows/rays/ropes/paths/curves on. Hide things with visible:false in the world, then reveal with a visible track.
MOTIONS (physics presets, exact): {target, type:"projectile", v0, angleDeg, g?} | {type:"fall", height} | {type:"rotate", axis, turns} | {type:"shm", axis, amplitude, cycles} | {type:"orbit", center, radius, turns, plane} | {type:"slide", to} | {type:"climb", to}. Motions start from where the object is at that moment.
OVERLAYS (per shot): {kind:"stat", text} hook banner | {kind:"question"} the question card with options | {kind:"timer", seconds} countdown (use with the question) | {kind:"trap", text} the common mistake (red) | {kind:"formula", lines:[LaTeX...], at:"top"|"middle"|"bottom"} built line by line, last line boxed | {kind:"title", small, main} a small-caps header (main may contain $LaTeX$) | {kind:"answer"} the card again with the correct option lit | {kind:"cta"} end card.`;

const HOOK = `1. HOOK, the first 2 seconds (stat overlay, at most 12 spoken words): a JEE aspirant must know instantly WHAT this is and WHY to stay. Use the series hook if given (with or without a day counter, as instructed); otherwise pick ONE of these archetypes and fit it to the question:
   - fail: "ये सवाल JEE Main <year> में आया था, और ज़्यादातर students यहीं गलती कर बैठे।"
   - topper: "Toppers ये JEE Main <year> का सवाल <N> seconds में करते हैं। तुम कितने में करोगे?"
   - trap: "<the tempting wrong idea>? यही गलती JEE में marks कटवाती है।"
   Never invent statistics, percentages, names, ranks or colleges; only say what is true of this question (its year, that it is a known trap, a realistic topper time). The scene is already visible and moving.`;
const TONE = `TONE: an energetic, confident mentor talking TO the viewer ("तुम", questions, short punchy lines, a reveal they wait for); every line must make them want the next one. No dead air, no lecture.`;
const SPOKEN = `LANGUAGE (the voice reads "vo" literally, so write it EXACTLY as it should be spoken):
- Hinglish: Devanagari Hindi with English technical words in Latin script (force, tension, acceleration, option C).
- Acronyms in Devanagari letters, never Latin: "जे ई ई मेन" (not JEE Main), "पी वाई क्यू" (not PYQ), "एन सी ई आर टी", "एस एच एम", "ई एम एफ".
- EVERY formula in spoken English words, never symbols: "k q square by r square" (not kq²/r²), "two T sine twenty two point five degree" (not 2T sin 22.5°), "m g h", "root three", "theta", "v square by r", "one by two m v square", "ten to the power minus three". No ², /, =, °, √, θ, π, ×, ^ characters in vo at all.
- Numbers: simple ones as digits are fine (8 charges, 2024); decimals and answers spoken clearly ("four point nine seven").
- Natural teacher rhythm: short sentences, commas where a breath belongs, no run-on lists. Never say "previous year question" when the screen says PYQ: say "पी वाई क्यू".
- On-screen text (stat, formula, question, labels) keeps normal notation; only vo is spoken words.`;

const SYSTEM = `You direct 3D explainer reels for "Crack JEE Mains" on Instagram, in the style of the best 3D maths/physics reels: one beautiful physical scene where the answer becomes OBVIOUS by watching it happen. Not pen and paper: SHOW the forces, the motion, the rays, the molecules, the geometry, and only label them with short formulas.
${ENGINE}

REEL FLOW (in this order, 7-8 shots, the WHOLE reel under 50 seconds including the 5 s timer; the entire voice-over is AT MOST ${JEE_MAX_WORDS} words: count them):
${HOOK}
2. QUESTION + CHALLENGE (one shot, straight after the hook, by second 3): the exact question on screen (question overlay) and read in one short line, then the challenge; overlays question + timer {seconds: 5}; this shot has "hold": 5 (five seconds of ticking with music). VO ends with "पाँच seconds, pause करो!" The viewer now has a stake: they are trying it themselves.
3. TRAP: the mistake most students make (trap overlay), shown visually.
4-6. SOLUTION, visually: animate the real physics (motions/tracks), reveal arrows/rays/paths at the moment the VO names them, push the camera onto the key moment; formula overlays only as short labels of what we see (2-3 lines max each).
7. ANSWER: answer overlay + the final state of the scene. VO says the option letter and value.
8. CTA: cta overlay, VO: the creator's CTA (given), every line of it as one short sentence, all in this one shot; keep its names and claims exactly. Only this shot may have more than one sentence.
${TONE}
Also write "caption": a ready-to-post Instagram caption in Hinglish (3-5 short lines: a curiosity hook, the series day if any, the comment CTA with the keyword) and "hashtags": 12-18 relevant tags (#JEEMain #JEE2027 #IITJEE #<subject> #<chapter> ...).
${SPOKEN}
CAPTIONS: Latin-script Hinglish ONLY (no Devanagari), top = 1-4 words, punch = the key 1-2 words, e.g. {"top":"Day 1 of 30:","punch":"toughest PYQ"}.
VISUALS (make it beautiful and alive, like premium 3D maths reels):
- The hero object fills the frame: main objects 1.5-2.5 m across, sitting around y = 1-2.
- Strong, distinct colours by role: charges red (+) / blue (-) with material "glow", forces yellow, tension/normal cyan, velocity green, accent orange; neutral objects white "ceramic" or "metal"; glass for containers.
- Something MOVES in every shot (a motion, a growing arrow, a rotation, a rope drawing on); reveal arrows with progress 0->1 at the moment the vo names them.
- At most 4 labels visible at once; labels are 1-3 characters or a short value ("T", "mg", "+q", "30°").
- Cinematic camera: start wide and slightly low, push in on the key moment, orbit a little; never a static camera.
RULES: every id used in tracks/motions/points must exist in world; physics must be correct and consistent with the official answer; keep objects inside the frame; never put text in 3D except short labels; at most 8-10 world objects; ONE short sentence of VO per shot (max ~16 words); never explain the same step twice.
Return ONLY one JSON object: {"title":..., "theme":"studio-dark"|"studio-light"|"sand", "world":[...], "shots":[...], "caption":"...", "hashtags":[...]}.`;

/** The same script rules for a reel that Generator 2.0 draws. `notes`: what the question rating says about it. */
export const classicRules = (words: number, notes = "") => `THE SCRIPT OF THIS REEL FOLLOWS OTHER RULES. They replace "# Script" and the scene order of the rules above; drawing rules, scene fields and board steps stay the same. "vo" below means \`say\`, "overlay" means what the scene shows.
SCENES, in exactly this order, the whole voice-over (every \`say\`, with cta.say; only \`cta.more\` comes on top) AT MOST ${words} words: count them. ONE short sentence per line, at most 16 words, no \`pause\` anywhere:
${HOOK}
   Here it is one scene of type "hook", with one line. There is no "intro" scene. If the builder's opening already names the exam, do not repeat the year.
2. "question", one line: read the question in one short sentence, then the challenge; it ends with "पाँच seconds, pause करो!". The builder adds the five seconds of countdown.
3. "concept", titled like a warning: the TRAP, the mistake most students make, shown visually.
4. Optionally one more "concept": the idea that solves it, happening in the drawing. Then "board" (one or two): the solution, one step per line, at the moment the voice names it. Say why the formula applies and give every step, in few words.
5. "answer", one line: the option letter and the value.
6. "cta" with \`"lines": []\` and no visual; the closing lines are \`cta.say\` and \`cta.more\`: the creator's CTA, every given line of it, each short and direct.
${TONE}
${SPOKEN}
\`cap\` is the same line in Latin-script Hinglish. \`post\`: hook is a curiosity hook; value, question and follow are one short punchy line each; hashtags are 12 to 18 relevant tags.${notes ? `\nTEACHER NOTES: ${notes}` : ""}`;

const jsonOf = (t: string) => {
  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");
  return JSON.parse(a >= 0 && b > a ? t.slice(a, b + 1) : t);
};

export type JeeDirectInput = {
  question: { source: string; year: number; subject: string; text: string; options: string[]; answer: string; figure?: string | null; kind: string };
  rating?: { concept?: string; why?: string; visualIdea?: string; topperSeconds?: number } | null;
  cta: string;
  /** a series this reel belongs to: "Day n of N" framing */
  series?: { title: string; day: number; total: number; hook?: string; angle?: string; dayCounter?: boolean; /** "cracking the *hardest* question…": the reel opens with "Day n of" and this, word for word */ line?: string } | null;
  keys: Keys;
  /** US dollars that Claude may still spend on this reel now */
  money?: () => number;
};

const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const numberWords = (n: number): string =>
  n < 20 ? ONES[n]! : n < 100 ? "twenty thirty forty fifty sixty seventy eighty ninety".split(" ")[Math.floor(n / 10) - 2]! + (n % 10 ? ` ${ONES[n % 10]}` : "") : `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` ${numberWords(n % 100)}` : ""}`;

/** The first shot of a daily series, never written by AI, so the day and the words are always right. */
export function dayShot(day: number, line: string, next: JeePlan["shots"][number]): JeePlan["shots"][number] {
  const plain = line.replace(/\*/g, "");
  const from = next.camera?.from ?? [0, 1.8, 6];
  return {
    vo: `Day ${numberWords(day)} of ${plain.replace(/\bJEE\b/g, "जे ई ई")}!`,
    caption: { top: `Day ${day}:`, punch: line.match(/\*([^*]+)\*/)?.[1] ?? plain.split(" ").slice(0, 3).join(" ") },
    // glides into the first shot of the scene
    camera: { ...next.camera, from: [from[0], from[1] + 0.3, from[2] + 1], to: from },
    overlays: [{ kind: "stat", text: `Day ${day} of ${plain}` }],
  };
}

export async function directJeeReel(input: JeeDirectInput): Promise<JeePlan & { by: string }> {
  const key = input.keys.anthropic?.key;
  if (!key) throw new Error("Connect Claude (Anthropic) in Settings to direct JEE reels.");
  const client = claudeClient(key);
  const q = input.question;
  const prompt = [
    `QUESTION (${q.source}, ${q.subject}, ${q.kind}):\n${q.text}`,
    q.figure ? `FIGURE: ${q.figure}` : "",
    q.options.length ? `OPTIONS: ${q.options.map((o, i) => `(${"ABCD"[i]}) ${o}`).join("   ")}` : "Numerical answer.",
    `OFFICIAL ANSWER: ${q.answer}`,
    input.rating ? `TEACHER NOTES: concept: ${input.rating.concept ?? ""}; trap: ${input.rating.why ?? ""}; 3D idea: ${input.rating.visualIdea ?? ""}; topper time: ${input.rating.topperSeconds ?? 10} s` : "",
    `CTA to say at the end (Hinglish): ${input.cta}`,
    `Year for the hook: ${q.year}.`,
    input.series?.line
      ? `SERIES: day ${input.series.day} of a daily series. The builder itself puts a shot before yours that says and shows "Day ${input.series.day} of ${input.series.line.replace(/\*/g, "")}". So never say or show the day or that sentence; your first shot goes straight to the hook of this question. ${input.series.angle ?? ""}\nIn the solution say why the formula applies and give every step, in few words. The entire voice-over is at most ${JEE_MAX_WORDS - 12} words this time.`
      : input.series
      ? input.series.dayCounter === false
        ? `SERIES: "${input.series.title}". Series angle: ${input.series.angle ?? ""}. Open with THIS hook idea (adapt it to the question, Hinglish, spoken rules apply): "${input.series.hook ?? ""}". Do NOT say "Day N" anywhere.`
        : `SERIES: "${input.series.title}", this is Day ${input.series.day} of ${input.series.total}. Hook: ${input.series.hook || `Day ${input.series.day} of ${input.series.total}`}. Series angle: ${input.series.angle ?? ""}. Open the reel with the day ("Day ${input.series.day} of ${input.series.total}") in the VO and in the stat overlay.`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const errors: string[] = [];
  const model = input.keys.anthropic?.model || "claude-opus-5-5";
  // the further lines of the closing call come on top
  const most = (input.series?.line ? JEE_MAX_WORDS - 12 : JEE_MAX_WORDS) + input.cta.split(/\n+/).slice(1).join(" ").split(/\s+/).filter(Boolean).length;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const max_tokens = await tokensFor(model, 0.022, 32000, 5000, input.money);
      const msg = await client.messages
        .stream({
          model,
          max_tokens,
          output_config: { effort: "medium" },
          system: SYSTEM,
          messages: [{ role: "user", content: attempt ? `${prompt}\n\nYour previous answer was rejected (${errors.at(-1)}). Fix that and return valid JSON only.` : prompt }],
        } as never)
        .finalMessage();
      const text = (msg as Anthropic.Message).content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      const plan = JeePlanSchema.parse(jsonOf(text));
      const words = voWords(plan);
      if (words > most + 12) throw new Error(`the voice-over is ${words} words; it must be at most ${most} so the reel stays under 50 seconds. Cut sentences, merge shots`);
      const ids = new Set(plan.world.map((o) => o.id));
      for (const s of plan.shots) {
        // subtitles are Latin-script Hinglish: drop any Devanagari the model slipped in
        if (s.caption) {
          const latin = (x: string) => x.split(/\s+/).filter((w) => w && !/[\u0900-\u097F]/.test(w)).join(" ");
          s.caption = { top: latin(s.caption.top), punch: latin(s.caption.punch) };
        }
        if (!s.caption || (!s.caption.top && !s.caption.punch)) {
          // subtitle from the line itself: first words + the last word as the punch
          const w = s.vo.replace(/[।.!?,]/g, "").split(/\s+/).filter((x) => x && !/[\u0900-\u097F]/.test(x));
          s.caption = { top: w.slice(0, 3).join(" "), punch: w.at(-1) ?? "" };
        }
        s.tracks = (s.tracks ?? []).filter((t) => t.target === "camera" || ids.has(t.target));
        s.motions = (s.motions ?? []).filter((m) => ids.has(String(m.target)));
      }
      if (input.series?.line) plan.shots.unshift(dayShot(input.series.day, input.series.line, plan.shots[0]!));
      return { ...plan, by: `anthropic/${model}` };
    } catch (e) {
      if (e instanceof OverBudget) throw errors.length ? new OverBudget(`${e.message} (${errors.at(-1)})`) : e;
      errors.push(e instanceof Error ? e.message.slice(0, 300) : String(e));
    }
  }
  throw new Error(`JEE director failed: ${errors.join(" | ")}`);
}

// ------------------------------------------------------------------ series ideation
export const SeriesIdeaSchema = z.object({
  name: z.string().describe("short series name for the dashboard"),
  title: z.string().describe("on-screen series title, e.g. Crack JEE Mains in 30 Days"),
  hook: z.string().describe("main hook line, Hinglish"),
  hooks: z.array(z.string()).describe("6-8 different hook lines to rotate day to day"),
  dayCounter: z.boolean().describe("open each reel with 'Day N of M'?"),
  angle: z.string().describe("what makes the series addictive, 1-2 lines"),
  subject: z.enum(["all", "physics", "chemistry", "maths"]),
  totalDays: z.number(),
  minDifficulty: z.number(),
  captionStyle: z.string().describe("how captions should sound"),
  hashtags: z.array(z.string()),
  dayThemes: z.array(z.string()).describe("optional themes for the first days (chapters / question types)"),
});
export type SeriesIdea = z.infer<typeof SeriesIdeaSchema>;

/** Brief -> a series idea the user can edit before creating it. */
export async function ideateSeries(brief: string, keys: Keys): Promise<SeriesIdea> {
  const key = keys.anthropic?.key;
  if (!key) throw new Error("Connect Claude (Anthropic) in Settings first.");
  const client = claudeClient(key);
  // a short creative task: fast model, low effort (Opus at default effort took minutes here)
  const msg = await client.messages.create({
    model: "claude-sonnet-5-5",
    max_tokens: 2500,
    output_config: { effort: "low" },
    system: `You design daily Instagram reel SERIES for the account "Crack JEE Mains" (JEE Main aspirants, Hinglish). Each day's reel is one hard JEE Main past-paper question solved visually in 3D in under 50 seconds, ending with "Comment LINK / mock paper link in bio". A series gives followers a reason to come back daily (Day N of M, challenges, streaks). Follow the creator's brief exactly: if they want hooks like "This was the hardest question of JEE Main this year" and NOT a day counter, set dayCounter false and write such hooks. Return ONLY JSON: {"name","title","hook","hooks":[6-8 varied hook lines in Hinglish],"dayCounter":true|false,"angle","subject":"all"|"physics"|"chemistry"|"maths","totalDays","minDifficulty" (7-10),"captionStyle","hashtags":[...],"dayThemes":[...]}.`,
    messages: [{ role: "user", content: `Series brief from the creator: ${brief}` }],
  });
  const text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  const raw = jsonOf(text) as Record<string, unknown>;
  return SeriesIdeaSchema.parse({
    ...raw,
    totalDays: Number(raw.totalDays) || 30,
    minDifficulty: Math.max(6, Math.min(10, Number(raw.minDifficulty) || 8)),
    subject: ["all", "physics", "chemistry", "maths"].includes(String(raw.subject)) ? raw.subject : "all",
    hashtags: Array.isArray(raw.hashtags) ? raw.hashtags : [],
    dayThemes: Array.isArray(raw.dayThemes) ? raw.dayThemes : [],
    hooks: Array.isArray(raw.hooks) ? raw.hooks : [String(raw.hook ?? "")],
    dayCounter: raw.dayCounter !== false,
  });
}
