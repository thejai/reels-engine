import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { routeFor, type Keys } from "./providers";
import { claude as claudeClient } from "./meter";

/** Code-drawn real-world places the engine can show (packages/video/src/toon/places.tsx). */
export const PLACE_SETS = ["ghats", "cremation-ghat", "aarti", "river", "mountains", "desert-fort", "beach", "forest", "village", "bazaar", "city", "cosmos", "battlefield"] as const;
/** Generic interiors / scenes. */
export const BASIC_SETS = ["home", "kitchen", "bedroom", "bathroom", "office", "clinic", "street", "park", "gym", "temple", "palace", "night-sky", "abstract"] as const;
export const ALL_SETS = [...BASIC_SETS, ...PLACE_SETS] as const;

/** Researched facts for any non-product topic: a place, a city, history, science, a person, a trend. */
export const TopicBriefSchema = z.object({
  topic: z.string(),
  kind: z.enum(["place", "history", "science", "culture", "spiritual", "person", "how-to", "business", "news", "other"]),
  summary: z.string().describe("3-4 plain sentences, accurate"),
  keyFacts: z.array(z.string()).describe("6-10 verified facts, each one short sentence"),
  places: z
    .array(
      z.object({
        name: z.string(),
        lat: z.number(),
        lon: z.number(),
        looksLike: z.string().describe("what you would actually see there: landmarks, colours, people, light"),
        set: z.enum(ALL_SETS).describe("the closest engine set to draw it"),
      }),
    )
    .describe("real locations involved, with coordinates; empty if none"),
  timeline: z.array(z.object({ year: z.string(), event: z.string() })).describe("key dates, oldest first; empty if not historical"),
  numbers: z.array(z.object({ value: z.number(), unit: z.string(), label: z.string() })).describe("2-4 striking, sourced numbers"),
  concepts: z.array(z.object({ name: z.string(), shape: z.enum(["cycle", "flow", "compare", "timeline", "bars"]), steps: z.array(z.string()) })).describe("ideas worth a diagram"),
  people: z.array(z.string()).describe("kinds of people the viewer would see (roles, dress), for characters"),
  visualMotifs: z.array(z.string()).describe("objects/symbols that belong in frame"),
  hookIdeas: z.array(z.string()).describe("5 scroll-stopping first lines, 3-7 words"),
  sensitivities: z.string().describe("what to handle respectfully; empty if none"),
});
export type TopicBrief = z.infer<typeof TopicBriefSchema>;

const PROMPT = (topic: string, extra: string) => `Research this topic so an accurate, visual short video can be made about it.
TOPIC: ${topic}
${extra ? `CREATOR NOTES: ${extra}\n` : ""}Use web search (at most 2 searches) to verify facts, real places (with latitude/longitude), dates and numbers. Never invent numbers; leave arrays empty rather than guess.
If the topic is religious or spiritual (a deity, mantra, upay, vrat, katha, puja): kind = "spiritual"; put the EXACT authentic text of any mantra / doha / chaupai involved in keyFacts (with where it comes from, e.g. "Hanuman Chalisa, opening doha"), the traditional method step by step, and the belief as it is commonly told (framed as belief, not fact).
For each place, pick the closest engine set from: ${ALL_SETS.join(", ")} (ghats = Varanasi-style riverside steps and temples; cremation-ghat = burning ghat with pyres; aarti = evening river ceremony with lamps; desert-fort = Rajasthan-style fort; bazaar = market street; city = modern skyline).
Reply with ONLY one JSON object with keys: topic, kind, summary, keyFacts, places[{name,lat,lon,looksLike,set}], timeline[{year,event}], numbers[{value,unit,label}], concepts[{name,shape,steps}], people, visualMotifs, hookIdeas, sensitivities.`;

const json = (t: string) => {
  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");
  return JSON.parse(a >= 0 && b > a ? t.slice(a, b + 1) : t);
};

const lenient = (raw: unknown): TopicBrief => {
  const r = TopicBriefSchema.safeParse(raw);
  if (r.success) return r.data;
  // keep what is usable rather than fail the whole video
  const o = (raw ?? {}) as Record<string, unknown>;
  const arr = <T,>(v: unknown, f: (x: unknown) => T | null): T[] => (Array.isArray(v) ? v.map(f).filter((x): x is T => x !== null) : []);
  return {
    topic: String(o.topic ?? ""),
    kind: "other",
    summary: String(o.summary ?? ""),
    keyFacts: arr(o.keyFacts, (x) => (typeof x === "string" ? x : null)),
    places: arr(o.places, (x) => {
      const p = x as Record<string, unknown>;
      return typeof p?.lat === "number" && typeof p?.lon === "number" ? { name: String(p.name), lat: p.lat, lon: p.lon, looksLike: String(p.looksLike ?? ""), set: (ALL_SETS as readonly string[]).includes(String(p.set)) ? (p.set as TopicBrief["places"][number]["set"]) : "city" } : null;
    }),
    timeline: arr(o.timeline, (x) => ((x as { year?: unknown })?.year ? { year: String((x as { year: unknown }).year), event: String((x as { event?: unknown }).event ?? "") } : null)),
    numbers: arr(o.numbers, (x) => (typeof (x as { value?: unknown })?.value === "number" ? { value: (x as { value: number }).value, unit: String((x as { unit?: unknown }).unit ?? ""), label: String((x as { label?: unknown }).label ?? "") } : null)),
    concepts: [],
    people: arr(o.people, (x) => (typeof x === "string" ? x : null)),
    visualMotifs: arr(o.visualMotifs, (x) => (typeof x === "string" ? x : null)),
    hookIdeas: arr(o.hookIdeas, (x) => (typeof x === "string" ? x : null)),
    sensitivities: String(o.sensitivities ?? ""),
  };
};

/** Research any topic (place, history, science...). Claude with web search first, then any connected model from its own knowledge. */
export async function researchTopic(topic: string, extra: string, keys: Keys): Promise<TopicBrief | null> {
  const claude = keys.anthropic;
  if (claude) {
    try {
      const client = claudeClient(claude.key);
      const msg = await client.messages.create({
        model: claude.model || "claude-opus-5-5",
        max_tokens: 8000,
        output_config: { effort: "low" },
        tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 2 } as never],
        messages: [{ role: "user", content: PROMPT(topic, extra) }],
      } as never);
      const text = (msg as Anthropic.Message).content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      return lenient(json(text));
    } catch (e) {
      console.warn("topic research with web search failed, falling back:", e instanceof Error ? e.message.slice(0, 200) : e);
    }
  }
  for (const m of routeFor("auto", keys)) {
    try {
      return lenient(json(await m.generateText("Reply with JSON only. Be accurate; leave arrays empty rather than guess.", PROMPT(topic, extra))));
    } catch {
      /* next model */
    }
  }
  return null;
}
