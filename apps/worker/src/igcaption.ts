/** The Instagram caption: short, with the words students search for near the top and five fitting hashtags. */
import { db, schema as t } from "@reels/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Gen2Reel } from "@reels/ai";
import type { Asked } from "./asked";
import { jeeSettings, type JeeCtx } from "./jee";

/** A few exact hashtags say what the reel is about; a long list does not help. */
const MAX_TAGS = 5;
const SUBJECT: Record<string, string> = { physics: "Physics", chemistry: "Chemistry", maths: "Maths" };

/** The January and April sessions belong to the year itself; from May students prepare for the next one. */
export const examYear = (now = new Date()) => now.getUTCFullYear() + (now.getUTCMonth() >= 4 ? 1 : 0);

const plain = (x: string) => x.replace(/[*$]/g, "").replace(/\s+/g, " ").trim();
/** "Work, Energy and Power" -> #WorkEnergyPower. Free wording gives a tag only when its first part is one or two words: nobody searches for a sentence. */
const tagOf = (x: string, chapter: boolean) => {
  const words = (y: string) => plain(y).replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w && !/^and$/i.test(w));
  const first = words(plain(x).split(/\s*[,:;(/&]\s*|\s+and\s+/i)[0]!);
  const w = chapter && words(x).length <= 3 ? words(x) : first;
  return w.length && w.length <= (chapter ? 3 : 2) ? `#${w.map((s) => s[0]!.toUpperCase() + s.slice(1)).join("")}` : "";
};

export function hashtags(subject: string | undefined, topic: string, chapter: boolean, own: string[] = [], now = new Date()): string {
  const year = `#JEE${examYear(now)}`;
  const mine = own.map((h) => h.replace(/^#*/, "#").replace(/[^#\p{L}\p{N}_]/gu, "")).filter((h) => h.length > 1).map((h) => (/^#JEE20\d\d$/i.test(h) ? year : h));
  const name = SUBJECT[subject ?? ""];
  const all = ["#JEEMains", name ? `#JEE${name}` : "", tagOf(topic, chapter), ...mine, year, "#IITJEE", "#JEEPYQ"].filter(Boolean);
  return all.filter((h, i) => all.findIndex((x) => x.toLowerCase() === h.toLowerCase()) === i).slice(0, MAX_TAGS).join(" ");
}

export type CaptionParts = {
  hook: string;
  /** "Day 3 of cracking the hardest question of JEE Mains" */
  day?: { day: number; line: string };
  subject?: string;
  topic: string;
  /** the syllabus chapter, better than the topic for search */
  chapter?: string | null;
  /** the question comes from a real paper */
  pyq: boolean;
  /** how many times this type was counted in real papers */
  asked?: number;
  keyword?: string;
  /** what the bio link brings; none = no such line */
  bio?: string;
  tags?: string[];
  english?: boolean;
};

export function shortCaption(p: CaptionParts, now = new Date()): string {
  const en = !!p.english;
  const n = (p.asked ?? 0) > 50 ? "50+" : (p.asked ?? 0);
  const search = ["JEE Main", SUBJECT[p.subject ?? ""], p.pyq ? "PYQ" : ""].filter(Boolean).join(" ");
  const count = !p.asked || p.asked < 2 ? "" : en ? ` (this type came ${n} times)` : ` (ye type ${n} baar aaya)`;
  return [
    [plain(p.hook), p.day ? `Day ${p.day.day} of ${plain(p.day.line)} 🔥` : "", `📌 ${search}: ${plain(p.chapter || p.topic)}${count}`],
    [
      en ? "🔖 Save it, and send it to a friend preparing for JEE" : "🔖 Save karo aur JEE wale dost ko bhejo",
      p.keyword ? (en ? `💬 Comment "${p.keyword}" for full mock papers` : `💬 "${p.keyword}" comment karo, full mock papers ke liye`) : "",
      p.bio ? `🔗 ${plain(p.bio)}: link in bio` : "",
    ],
    [hashtags(p.subject, p.chapter || p.topic, !!p.chapter, p.tags, now)],
  ]
    .map((b) => b.filter(Boolean).join("\n"))
    .join("\n\n");
}

type Made = { reel: Gen2Reel; asked?: Asked | null };
type Brief = { seriesId?: string | null; day?: number | null; jeeQuestionId?: string | null; question?: { subject?: string; source?: string | null } };

/** The caption of a Generator 2.0 reel. Pass the translated reel for an English one. */
export async function gen2Caption(b: Brief, { reel, asked }: Made, english: boolean): Promise<string> {
  const s = await jeeSettings();
  const [sr] = b.seriesId && b.day ? await db.select().from(t.jeeSeries).where(eq(t.jeeSeries.id, b.seriesId)) : [];
  const [q] = b.jeeQuestionId ? await db.select({ subject: t.jeeQuestions.subject, chapter: t.jeeQuestions.chapter }).from(t.jeeQuestions).where(eq(t.jeeQuestions.id, b.jeeQuestionId)) : [];
  const idea = (sr?.idea ?? {}) as { dayCounter?: boolean; dayLine?: string; hashtags?: string[] };
  return shortCaption({
    hook: reel.post.hook,
    day: idea.dayLine && idea.dayCounter !== false ? { day: b.day!, line: idea.dayLine } : undefined,
    subject: q?.subject ?? b.question?.subject?.toLowerCase(),
    topic: reel.analysis.topic,
    chapter: q?.chapter,
    pyq: !!q || /jee/i.test(b.question?.source ?? ""),
    asked: asked?.years.length,
    keyword: s.ctaKeyword,
    bio: reel.cta.more?.find((l) => l.show === "bio")?.offer ?? (s.ctaKeyword ? "Mock paper" : undefined),
    tags: idea.hashtags,
    english,
  });
}

/** Reels made with the earlier, long captions and not posted yet get a short one. A caption that someone edited stays. */
export async function shortenWaiting(ctx: JeeCtx) {
  const rows = await db
    .select({ v: { id: t.videos.id, brief: t.videos.brief, script: t.videos.script, ig: t.videos.igCaption } })
    .from(t.postQueue)
    .innerJoin(t.videos, eq(t.videos.id, t.postQueue.videoId))
    .where(and(inArray(t.postQueue.status, ["review", "approved", "failed"]), eq(t.postQueue.publishSent, false), sql`${t.videos.script}->'reel'->'post'->>'follow' is not null`));
  for (const { v } of rows) {
    const made = v.script as unknown as Made & { english?: { texts: Record<string, string> }; onlyEnglish?: boolean };
    const b = v.brief as unknown as Brief & { lang?: string };
    const old = made.reel.post as unknown as Record<string, string>;
    const has = (text: (k: string) => string | undefined) => ["hook", "value", "question", "follow"].every((k) => text(k) && v.ig?.includes(text(k)!)) && !!v.ig?.endsWith(old.hashtags ?? "\0");
    const translated = has((k) => made.english?.texts[`post.${k}`]);
    if (!translated && !has((k) => old[k])) continue;
    const reel = translated ? { ...made.reel, post: { hook: made.english!.texts["post.hook"]! }, cta: { ...made.reel.cta, more: made.reel.cta.more?.map((l, i) => ({ ...l, offer: made.english!.texts[`cta.more.${i}.offer`] ?? "Mock paper" })) } } : made.reel;
    const igCaption = await gen2Caption(b, { ...made, reel }, translated || !!made.onlyEnglish);
    const done = await db.transaction(async (tx) => {
      const ok = await tx.update(t.videos).set({ igCaption }).where(and(eq(t.videos.id, v.id), eq(t.videos.igCaption, v.ig!))).returning({ id: t.videos.id });
      // an upload that was prepared with the old caption is made again
      if (ok.length) await tx.update(t.postQueue).set({ containerId: null }).where(and(eq(t.postQueue.videoId, v.id), eq(t.postQueue.publishSent, false)));
      return ok.length;
    });
    if (done) ctx.log(`${v.id.slice(0, 8)} short caption`);
  }
}
