/**
 * JEE Main question bank: discover papers, read them page by page with Claude vision,
 * tag every question, solve it independently, and rate it for difficulty and for how well
 * it can be SHOWN as a 3D visual reel.
 */
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { Keys } from "./providers";
import { claude as claudeClient } from "./meter";

const UA = { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0 Safari/537.36" };
export const JEE_FIRST_YEAR = 2016;

export type DiscoveredPaper = { slug: string; year: number; dateLabel: string; shift: number | null; pageUrl: string };

/** Every JEE Main (B.Tech, paper 1) shift listed per year, newest year first. */
export async function discoverJeePapers(fromYear = JEE_FIRST_YEAR, toYear = new Date().getFullYear()): Promise<DiscoveredPaper[]> {
  const out: DiscoveredPaper[] = [];
  for (let y = toYear; y >= fromYear; y--) {
    const res = await fetch(`https://www.vedantu.com/jee-main/${y}-question-paper`, { headers: UA });
    if (!res.ok) continue;
    const html = await res.text();
    const slugs = [...new Set([...html.matchAll(new RegExp(`/jee-main/(${y}-question-paper-[0-9a-z-]+)`, "g"))].map((m) => m[1]!))];
    for (const slug of slugs) {
      const rest = slug.replace(`${y}-question-paper-`, "");
      const m = rest.match(/^(\d+)-([a-z]+)-shift-(\d)$/);
      const dateLabel = m ? `${m[1]} ${m[2]![0]!.toUpperCase()}${m[2]!.slice(1)}` : rest.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      out.push({ slug, year: y, dateLabel, shift: m ? Number(m[3]) : null, pageUrl: `https://www.vedantu.com/jee-main/${slug}` });
    }
  }
  return out;
}

/** The downloadable PDF linked from a paper's page. */
export async function findPaperPdf(pageUrl: string): Promise<string | null> {
  const res = await fetch(pageUrl, { headers: UA });
  if (!res.ok) return null;
  const html = await res.text();
  const pdfs = [...new Set([...html.matchAll(/https?:\/\/[^"'\s>]+\.pdf/g)].map((m) => m[0]))].filter((u) => !/syllabus|bulletin|faq/i.test(u));
  return pdfs.find((u) => /content-files-downloadable/.test(u)) ?? pdfs[0] ?? null;
}

export async function downloadPdf(url: string): Promise<Buffer> {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`PDF ${res.status}`);
  const type = res.headers.get("content-type") ?? "";
  const buf = Buffer.from(await res.arrayBuffer());
  if (!/pdf/.test(type) && buf.subarray(0, 4).toString() !== "%PDF") throw new Error(`not a PDF (${type})`);
  return buf;
}

// ------------------------------------------------------------------ reading pages
const str = z.union([z.string(), z.number()]).transform((v) => String(v));
export const ExtractedQuestion = z.object({
  subject: z
    .string()
    .transform((v) => v.toLowerCase())
    .transform((v) => (v.startsWith("math") ? "maths" : v.startsWith("chem") ? "chemistry" : v.startsWith("phy") ? "physics" : v))
    .pipe(z.enum(["physics", "chemistry", "maths"])),
  kind: z
    .string()
    .transform((v) => (/num|integer|int/i.test(v) ? "numerical" : "mcq"))
    .catch("mcq"),
  text: z.string(),
  options: z.array(str).default([]),
  answer: str.default("").transform((v) => v.replace(/[()]/g, "").trim().toLowerCase().replace(/^([1-4])$/, (d) => "abcd"[Number(d) - 1]!)),
  figure: z.string().nullable().default("").transform((v) => v ?? ""),
  page: z.union([z.number(), z.string()]).transform((v) => Number(v) || 1).default(1),
});
export type ExtractedQuestion = z.infer<typeof ExtractedQuestion>;

const EXTRACT_SYSTEM = `You transcribe JEE Main exam papers into clean structured data, exactly and completely.
- Write all mathematics in LaTeX between $...$ (fractions, roots, vectors, integrals, chemical formulae like $\\mathrm{H_2SO_4}$).
- Keep the question wording exactly; fix only obvious OCR noise.
- Describe every figure precisely in "figure" (objects, positions, angles, labels, values) so it could be redrawn without seeing it; empty string if no figure.
- options: the 4 option texts without the (a)/(1) labels; [] for numerical-answer questions.
- answer: the published answer printed on the paper: "a","b","c","d" for MCQ (convert (1)-(4) to a-d), or the number for numerical questions; "" if not printed.
- subject from the section heading or the content.
Save them with the save_questions tool.`;

/** Read the questions that START on the first `own` page images (the rest is look-ahead for questions that continue). */
export async function extractQuestionsFromPages(pages: Buffer[], own: number, ctx: { paper: string; firstPage: number; lastSubject: string | null }, keys: Keys): Promise<ExtractedQuestion[]> {
  const key = keys.anthropic?.key;
  if (!key) throw new Error("Connect Claude (Anthropic) in Settings to read papers.");
  const client = claudeClient(key);
  const content: Anthropic.ContentBlockParam[] = [];
  pages.forEach((png, i) => {
    content.push({ type: "text", text: `Page ${ctx.firstPage + i}${i >= own ? " (look-ahead only)" : ""}:` });
    content.push({ type: "image", source: { type: "base64", media_type: "image/png", data: png.toString("base64") } });
  });
  content.push({
    type: "text",
    text: `Paper: ${ctx.paper}. The section in progress before these pages: ${ctx.lastSubject ?? "unknown"}.
Call the save_questions tool exactly once. Extract every question that STARTS on page ${ctx.firstPage}${own > 1 ? `-${ctx.firstPage + own - 1}` : ""}. Use the look-ahead page only to finish a question that continues onto it. Skip instructions, headers and solutions-only text. Set "page" to the page number where the question starts.`,
  });
  // tool output = always valid JSON (LaTeX backslashes broke plain-text JSON)
  const msg = await client.messages.create({
    model: process.env.JEE_READ_MODEL ?? "claude-sonnet-5-5",
    max_tokens: 16000,
    system: EXTRACT_SYSTEM,
    tools: [
      {
        name: "save_questions",
        description: "Save the questions transcribed from these pages.",
        input_schema: {
          type: "object",
          properties: {
            questions: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  subject: { type: "string", enum: ["physics", "chemistry", "maths"] },
                  kind: { type: "string", enum: ["mcq", "numerical"] },
                  text: { type: "string" },
                  options: { type: "array", items: { type: "string" } },
                  answer: { type: "string" },
                  figure: { type: "string" },
                  page: { type: "integer" },
                },
                required: ["subject", "kind", "text", "options", "answer", "figure", "page"],
              },
            },
          },
          required: ["questions"],
        },
      },
    ],
    // this model refuses forced tool calls; ask for the tool in the prompt and retry if it answers in text
    tool_choice: { type: "auto" },
    messages: [{ role: "user", content }],
  });
  const tool = msg.content.find((b) => b.type === "tool_use") as { input?: { questions?: unknown } } | undefined;
  if (!tool) throw new Error("the model did not call save_questions");
  let rawQ = tool.input?.questions ?? [];
  if (typeof rawQ === "string") {
    try {
      rawQ = JSON.parse(rawQ);
    } catch {
      rawQ = [];
    }
  }
  const parsed = { questions: Array.isArray(rawQ) ? rawQ : [] };
  return (parsed.questions ?? []).flatMap((q) => {
    const r = ExtractedQuestion.safeParse(q);
    return r.success && r.data.text.trim().length > 10 ? [r.data] : [];
  });
}

// ------------------------------------------------------------------ rating
const num = z.union([z.number(), z.string()]).transform((v) => Math.max(1, Math.min(10, Number(v) || 1)));
export const QuestionRating = z.object({
  id: z.string(),
  chapter: z.string().default(""),
  concept: z.string().default(""),
  /** our own answer, solved independently */
  ourAnswer: z.union([z.string(), z.number()]).transform((v) => String(v).replace(/[()]/g, "").trim().toLowerCase()),
  difficulty: num,
  visualScore: num,
  why: z.string().describe("one line: what makes it hard / the trap"),
  visualIdea: z.string().describe("how the reel would SHOW it in 3D (objects, motion, what the viewer sees), or '' if not visual"),
  topperSeconds: z.union([z.number(), z.string()]).transform((v) => Number(v) || 10).describe("how fast a top ranker solves it, seconds"),
});
export type QuestionRating = z.infer<typeof QuestionRating>;

const RATE_SYSTEM = `You are a senior JEE faculty member rating JEE Main questions for a daily Instagram reel series.
For each question:
1. Solve it yourself, carefully and independently (do not look at any published answer). Put your final answer in ourAnswer ("a"-"d" for MCQ, the number for numerical).
2. difficulty 1-10 relative to JEE Main: 1-3 direct formula, 4-6 standard two-step, 7-8 multi-concept or a trap most students fall into, 9-10 among the hardest of the paper.
3. visualScore 1-10: how well the question can be SHOWN as a physical 3D animation that makes the answer obvious (pulleys, a monkey on a rope, projectiles, rotation, collisions, optics rays, fields, circuits, 3D geometry, molecules, orbitals, crystal lattices = high; pure algebra, number theory, rote chemistry facts = low).
4. chapter (NCERT/JEE chapter name) and concept (the key idea in a few words).
5. why: the trap or the insight. visualIdea: the 3D demonstration. topperSeconds: realistic time for a topper.
Save one rating per question id with the save_ratings tool. Think through each solution before saving.`;

export async function rateQuestions(qs: { id: string; subject: string; text: string; options: string[] | null; figure: string | null }[], keys: Keys, small?: { maxTokens: number }): Promise<QuestionRating[]> {
  const key = keys.anthropic?.key;
  if (!key) throw new Error("Connect Claude (Anthropic) in Settings to rate questions.");
  const client = claudeClient(key);
  const list = qs
    .map((q) => `### id=${q.id} [${q.subject}]\n${q.text}${q.figure ? `\nFIGURE: ${q.figure}` : ""}${q.options?.length ? `\nOPTIONS: ${q.options.map((o, i) => `(${"abcd"[i]}) ${o}`).join("  ")}` : "\n(numerical answer)"}`)
    .join("\n\n");
  const msg = await client.messages
    .stream({
      model: process.env.JEE_RATE_MODEL ?? "claude-sonnet-5-5",
      max_tokens: small?.maxTokens ?? 24000,
      ...(small ? { output_config: { effort: "medium" as const } } : {}),
      system: RATE_SYSTEM,
      tools: [
        {
          name: "save_ratings",
          description: "Save one rating per question id.",
          input_schema: {
            type: "object",
            properties: {
              ratings: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    chapter: { type: "string" },
                    concept: { type: "string" },
                    ourAnswer: { type: "string" },
                    difficulty: { type: "number" },
                    visualScore: { type: "number" },
                    why: { type: "string" },
                    visualIdea: { type: "string" },
                    topperSeconds: { type: "number" },
                  },
                  required: ["id", "chapter", "concept", "ourAnswer", "difficulty", "visualScore", "why", "visualIdea", "topperSeconds"],
                },
              },
            },
            required: ["ratings"],
          },
        },
      ],
      // auto: the model may work each question out in text first, then save (forced tool calls skip the reasoning)
      tool_choice: { type: "auto" },
      messages: [{ role: "user", content: `${list}\n\nWork out each answer briefly first, then call save_ratings once with all ${qs.length} ratings.` }],
    })
    .finalMessage();
  const tool = msg.content.find((b) => b.type === "tool_use") as { input?: { ratings?: unknown } } | undefined;
  let raw = tool?.input?.ratings ?? [];
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      raw = [];
    }
  }
  const parsed = { ratings: Array.isArray(raw) ? raw : [] };
  return (parsed.ratings ?? []).flatMap((r) => {
    const p = QuestionRating.safeParse(r);
    return p.success ? [p.data] : [];
  });
}

/** Compare answers loosely: "a" vs "(a)" vs "A", or numbers within 1%. */
export function sameAnswer(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const n = (s: string) => s.toLowerCase().replace(/[()\s.]/g, "");
  const x = n(a);
  const y = n(b);
  if (x === y) return true;
  const fx = Number.parseFloat(x);
  const fy = Number.parseFloat(y);
  return Number.isFinite(fx) && Number.isFinite(fy) && Math.abs(fx - fy) <= Math.max(0.01, Math.abs(fy) * 0.01);
}

/** Daily pick ranking: hard, visual, verified. */
export const reelScore = (difficulty: number, visual: number, verified: boolean) => (verified ? 1 : 0.6) * (0.7 * difficulty + 0.3 * visual);
