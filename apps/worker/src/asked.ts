/** How often a type of question came in JEE Main, counted in the papers of the question bank. */
import { sameType, type Gen2Question, type Keys } from "@reels/ai";
import { db, schema as t } from "@reels/db";
import { eq } from "drizzle-orm";

/** years: one entry per question found, so its length is the count */
export type Asked = { years: number[]; papers: number; from: number; to: number; hits: { year: number; paper: string; text: string }[] };

const SUBJECTS = ["physics", "chemistry", "maths"] as const;
const COMPARE = 120;
const terms = (s: string) => new Set(s.toLowerCase().replace(/\\[a-z]+/g, " ").match(/[a-z]{3,}/g) ?? []);
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The most similar texts first, rare shared words counting most. Texts that share nothing are left out. */
export function closest<T extends { text: string }>(query: string, all: T[], n: number): T[] {
  const docs = all.map((x) => terms(x.text));
  const df = new Map<string, number>();
  for (const d of docs) for (const w of d) df.set(w, (df.get(w) ?? 0) + 1);
  const idf = (w: string) => Math.log((all.length + 1) / (df.get(w) ?? all.length + 1));
  const q = [...terms(query)];
  return all
    .map((x, i) => ({ x, score: q.reduce((a, w) => a + (docs[i]!.has(w) ? idf(w) : 0), 0) / Math.sqrt(8 + docs[i]!.size) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map((r) => r.x);
}

export async function countAsked(q: Gen2Question, topic: string, ownId: string | null | undefined, keys: Keys): Promise<Asked | null> {
  const subject = SUBJECTS.find((s) => s === q.subject?.toLowerCase());
  const rows = await db
    .select({ id: t.jeeQuestions.id, text: t.jeeQuestions.text, chapter: t.jeeQuestions.chapter, concept: t.jeeQuestions.concept, paperId: t.jeePapers.id, year: t.jeePapers.year, date: t.jeePapers.dateLabel, shift: t.jeePapers.shift })
    .from(t.jeeQuestions)
    .innerJoin(t.jeePapers, eq(t.jeeQuestions.paperId, t.jeePapers.id))
    .where(subject ? eq(t.jeeQuestions.subject, subject) : undefined);
  if (!rows.length) return null;
  const own = rows.find((r) => r.id === ownId);
  const near = closest(`${q.text} ${topic} ${own?.concept ?? ""}`, rows.filter((r) => r !== own).map((r) => ({ ...r, body: r.text, text: `${r.text} ${r.chapter ?? ""} ${r.concept ?? ""}` })), COMPARE);
  const same = new Set(await sameType(q, topic, near.map((r) => ({ ...r, text: r.body })), keys));
  // the same words twice in one year are one question that was read from two copies of a paper
  const seen = new Set<string>();
  const hits = rows
    .filter((r) => r === own || same.has(r.id))
    .filter((r) => {
      const k = `${r.year} ${plain(r.text)}`;
      return seen.has(k) ? false : !!seen.add(k);
    })
    .sort((a, b) => b.year - a.year);
  const all = rows.map((r) => r.year);
  return {
    years: hits.map((h) => h.year),
    papers: new Set(rows.map((r) => r.paperId)).size,
    from: all.reduce((a, b) => Math.min(a, b)),
    to: all.reduce((a, b) => Math.max(a, b)),
    hits: hits.slice(0, 60).map((h) => ({ year: h.year, paper: `${h.year}, ${h.date}${h.shift ? `, Shift ${h.shift}` : ""}`, text: h.text.replace(/\s+/g, " ").slice(0, 260) })),
  };
}

/** The same fact as a line for the Instagram caption. */
export function askedLine(a: Asked | null | undefined, english: boolean) {
  if (!a?.years.length) return "";
  const n = a.years.length > 50 ? "50+" : a.years.length;
  const years = [...new Set(a.years)].sort().join(", ");
  return english ? `📌 This type of question was asked ${n === 1 ? "once" : `${n} times`} in JEE Main (${years})` : `📌 Is type ka sawaal JEE Main mein ${n} baar aa chuka hai (${years})`;
}
