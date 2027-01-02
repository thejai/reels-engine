import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { ProductFacts } from "./product";
import { routeFor, type Keys } from "./providers";
import { claude as claudeClient } from "./meter";

/** What the script writer needs to know about a product, researched once and cached per URL. */
export const BriefSchema = z.object({
  productName: z.string(),
  category: z.string().describe("e.g. fiber supplement, skincare serum, kitchen gadget"),
  whatItIs: z.string(),
  problemItSolves: z.string(),
  keyIngredientsOrFeatures: z.array(z.string()),
  howToUse: z.string(),
  audience: z.string(),
  audiencePains: z.array(z.string()).describe("concrete daily moments the audience feels this problem"),
  mechanism: z.string().describe("simple, accurate explanation of how the problem happens in the body/life"),
  hookIdeas: z.array(z.string()).describe("5 scroll-stopping first lines, 3-6 words, Hinglish"),
  packagingLook: z.string().describe("what the product physically looks like: container, colors, label"),
  allowedClaims: z.array(z.string()),
  avoidClaims: z.array(z.string()),
  disclaimer: z.string().describe("one line, max 110 chars"),
});
export type ProductBrief = z.infer<typeof BriefSchema>;

const PROMPT = (f: ProductFacts, idea?: string) => `Research this product so a short-form video script can be written about it.
Use web search (2-3 searches max) to check what its key ingredients/features actually do, what problem its buyers have, and what claims are safe. Be accurate; never invent clinical numbers.
${idea ? `The creator's angle for the video: ${idea}\n` : ""}
PRODUCT PAGE FACTS:
${JSON.stringify({ title: f.title, vendor: f.vendor, price: f.price, tags: f.tags, description: f.description }).slice(0, 9000)}

Reply with ONLY one JSON object with these keys: productName, category, whatItIs, problemItSolves, keyIngredientsOrFeatures (array), howToUse, audience, audiencePains (array), mechanism, hookIdeas (array of 5), packagingLook, allowedClaims (array), avoidClaims (array), disclaimer.`;

const json = (t: string) => {
  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");
  return JSON.parse(a >= 0 && b > a ? t.slice(a, b + 1) : t);
};

export async function researchProduct(facts: ProductFacts, keys: Keys, idea?: string): Promise<ProductBrief> {
  const claude = keys.anthropic;
  if (claude) {
    try {
      const client = claudeClient(claude.key);
      const msg = await client.messages.create({
        model: claude.model || "claude-opus-5-5",
        max_tokens: 8000,
        output_config: { effort: "low" },
        tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 3 } as never],
        messages: [{ role: "user", content: PROMPT(facts, idea) }],
      } as never);
      const text = (msg as Anthropic.Message).content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      return BriefSchema.parse(json(text));
    } catch (e) {
      console.warn("research with web search failed, falling back:", e instanceof Error ? e.message.slice(0, 200) : e);
    }
  }
  // any other connected model: research from the page facts alone
  for (const m of routeFor("auto", keys)) {
    try {
      return BriefSchema.parse(json(await m.generateText("Reply with JSON only.", PROMPT(facts, idea))));
    } catch {
      /* next model */
    }
  }
  // last resort: a minimal brief from the page itself
  return {
    productName: facts.title,
    category: facts.tags[0] ?? "product",
    whatItIs: facts.description.slice(0, 200),
    problemItSolves: idea ?? facts.description.slice(0, 120),
    keyIngredientsOrFeatures: facts.tags.slice(0, 5),
    howToUse: "",
    audience: "Indian adults",
    audiencePains: [],
    mechanism: "",
    hookIdeas: [],
    packagingLook: "see product photo",
    allowedClaims: [],
    avoidClaims: ["cures", "treats", "replaces medicine"],
    disclaimer: "Supplement hai, dawai nahi. Koi bimari ho to doctor se poochein.",
  };
}
