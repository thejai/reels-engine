/**
 * JEE reel director: question (+ rating) -> a 3D JeeScript (one persistent world + shots).
 * The reel SHOWS the physics/chemistry/maths happening; formulas only label what we see.
 */
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { Keys } from "./providers";

const V3 = z.tuple([z.number(), z.number(), z.number()]);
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
    caption: z.object({ top: z.string(), punch: z.string() }),
    hold: z.number().optional(),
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
  shots: z.array(ShotSchema).min(6),
});
export type JeePlan = z.infer<typeof JeePlanSchema>;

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

const SYSTEM = `You direct 3D explainer reels for "Crack JEE Mains" on Instagram, in the style of the best 3D maths/physics reels: one beautiful physical scene where the answer becomes OBVIOUS by watching it happen. Not pen and paper: SHOW the forces, the motion, the rays, the molecules, the geometry, and only label them with short formulas.
${ENGINE}

REEL FLOW (in this order, 8-10 shots, 45-60 s INCLUDING the 8 s timer; the whole voice-over is at most 140 words, so every line is short and punchy):
1. HOOK (stat overlay): "ये सवाल JEE Main <year> में आया था, और toppers इसे <N> seconds में solve करते हैं।" The scene is already visible and moving.
2. SETUP: describe the situation while the camera shows it; question overlay on.
3. CHALLENGE: ask the exact question; overlays question + timer {seconds: 8}; this shot has "hold": 8 (eight silent seconds with ticking). VO ends with "Pause करो, आठ seconds।"
4. TRAP: the mistake most students make (trap overlay), shown visually if possible.
5-9. SOLUTION, visually: animate the real physics (motions/tracks), reveal arrows/rays/paths at the moment the VO names them, push the camera onto the key moment; formula overlays only as short labels of what we see (2-3 lines max each).
10. ANSWER: answer overlay + the final state of the scene. VO says the option letter and value.
11. CTA: cta overlay, VO: the creator's CTA (given).
LANGUAGE: Hinglish like Indian JEE reels: VO in Devanagari Hindi with technical words in English Latin script (force, tension, acceleration, option C, ...), numbers spoken naturally. Captions: Latin-script Hinglish, top = 1-4 words, punch = the key 1-2 words.
RULES: every id used in tracks/motions/points must exist in world; physics must be correct and consistent with the official answer; keep objects inside the frame; never put text in 3D except short labels; at most 8-10 world objects; ONE short sentence of VO per shot (max ~16 words); never explain the same step twice.
Return ONLY one JSON object: {"title":..., "theme":"studio-dark"|"studio-light"|"sand", "world":[...], "shots":[...]}.`;

const jsonOf = (t: string) => {
  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");
  return JSON.parse(a >= 0 && b > a ? t.slice(a, b + 1) : t);
};

export type JeeDirectInput = {
  question: { source: string; year: number; subject: string; text: string; options: string[]; answer: string; figure?: string | null; kind: string };
  rating?: { concept?: string; why?: string; visualIdea?: string; topperSeconds?: number } | null;
  cta: string;
  keys: Keys;
};

export async function directJeeReel(input: JeeDirectInput): Promise<JeePlan & { by: string }> {
  const key = input.keys.anthropic?.key;
  if (!key) throw new Error("Connect Claude (Anthropic) in Settings to direct JEE reels.");
  const client = new Anthropic({ apiKey: key });
  const q = input.question;
  const prompt = [
    `QUESTION (${q.source}, ${q.subject}, ${q.kind}):\n${q.text}`,
    q.figure ? `FIGURE: ${q.figure}` : "",
    q.options.length ? `OPTIONS: ${q.options.map((o, i) => `(${"ABCD"[i]}) ${o}`).join("   ")}` : "Numerical answer.",
    `OFFICIAL ANSWER: ${q.answer}`,
    input.rating ? `TEACHER NOTES: concept: ${input.rating.concept ?? ""}; trap: ${input.rating.why ?? ""}; 3D idea: ${input.rating.visualIdea ?? ""}; topper time: ${input.rating.topperSeconds ?? 10} s` : "",
    `CTA to say at the end (Hinglish): ${input.cta}`,
    `Year for the hook: ${q.year}.`,
  ]
    .filter(Boolean)
    .join("\n\n");
  const errors: string[] = [];
  const model = input.keys.anthropic?.model || "claude-opus-5-5";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const msg = await client.messages
        .stream({
          model,
          max_tokens: 32000,
          output_config: { effort: "medium" },
          system: SYSTEM,
          messages: [{ role: "user", content: attempt ? `${prompt}\n\nYour previous answer was invalid (${errors.at(-1)}). Return valid JSON only.` : prompt }],
        } as never)
        .finalMessage();
      const text = (msg as Anthropic.Message).content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      const plan = JeePlanSchema.parse(jsonOf(text));
      const ids = new Set(plan.world.map((o) => o.id));
      for (const s of plan.shots) {
        s.tracks = (s.tracks ?? []).filter((t) => t.target === "camera" || ids.has(t.target));
        s.motions = (s.motions ?? []).filter((m) => ids.has(String(m.target)));
      }
      return { ...plan, by: `anthropic/${model}` };
    } catch (e) {
      errors.push(e instanceof Error ? e.message.slice(0, 300) : String(e));
    }
  }
  throw new Error(`JEE director failed: ${errors.join(" | ")}`);
}
