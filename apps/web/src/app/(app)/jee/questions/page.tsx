import { db, schema as t } from "@reels/db";
import { and, desc, eq, gte, ilike, isNull, isNotNull, sql } from "drizzle-orm";
import Link from "next/link";
import { generateJeeReel } from "../actions";
import { gen2FromBank } from "../new/actions";

export const dynamic = "force-dynamic";
const SUBJ = ["physics", "chemistry", "maths"] as const;

export default async function JeeQuestions({ searchParams }: { searchParams: Promise<{ subject?: string; min?: string; show?: string; q?: string }> }) {
  const sp = await searchParams;
  const subject = (SUBJ as readonly string[]).includes(sp.subject ?? "") ? (sp.subject as (typeof SUBJ)[number]) : "physics";
  const min = Number(sp.min ?? 7);
  const unusedOnly = sp.show !== "all";
  const counts = await db
    .select({ subject: t.jeeQuestions.subject, n: sql<number>`count(*)::int`, hard: sql<number>`count(*) filter (where difficulty >= 8)::int`, unused: sql<number>`count(*) filter (where used_at is null and difficulty >= 8)::int` })
    .from(t.jeeQuestions)
    .groupBy(t.jeeQuestions.subject);
  const rows = await db
    .select({ q: t.jeeQuestions, p: t.jeePapers })
    .from(t.jeeQuestions)
    .innerJoin(t.jeePapers, eq(t.jeeQuestions.paperId, t.jeePapers.id))
    .where(
      sp.q?.trim()
        ? and(ilike(t.jeeQuestions.text, `%${sp.q.trim().replace(/[%_]/g, "")}%`), eq(t.jeeQuestions.subject, subject))
        : and(eq(t.jeeQuestions.subject, subject), gte(t.jeeQuestions.difficulty, min), isNotNull(t.jeeQuestions.difficulty), unusedOnly ? isNull(t.jeeQuestions.usedAt) : undefined),
    )
    .orderBy(desc(t.jeeQuestions.difficulty), desc(t.jeeQuestions.visualScore))
    .limit(150);
  const href = (o: Record<string, string>) => `/jee/questions?${new URLSearchParams({ subject, min: String(min), show: unusedOnly ? "unused" : "all", ...o })}`;
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="text-3xl font-bold">Question bank</h1>
        <p className="text-sm text-zinc-500">Every question read from JEE Main papers, solved independently and rated. Hardest first.</p>
      </div>
      <div className="flex gap-2">
        {SUBJ.map((s) => {
          const c = counts.find((x) => x.subject === s);
          return (
            <Link key={s} href={href({ subject: s })} className={`rounded-2xl border px-5 py-3 ${s === subject ? "border-violet-400/70 bg-violet-500/10" : "border-white/10 hover:border-white/25"}`}>
              <div className="font-semibold capitalize">{s}</div>
              <div className="text-xs text-zinc-500">
                {(c?.n ?? 0).toLocaleString("en-IN")} questions · {c?.hard ?? 0} hard (8+) · {c?.unused ?? 0} unused
              </div>
            </Link>
          );
        })}
      </div>
      <form method="get" className="flex gap-2">
        <input type="hidden" name="subject" value={subject} />
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Search question text (e.g. maximum height, monkey, pulley)" className="input max-w-xl text-sm" />
        <button className="btn-ghost rounded-xl border border-white/15 px-4 text-sm">Search</button>
      </form>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-zinc-500">Min difficulty</span>
        {[6, 7, 8, 9].map((m) => (
          <Link key={m} href={href({ min: String(m) })} className={`chip ${m === min ? "chip-on" : ""}`}>
            {m}+
          </Link>
        ))}
        <span className="ml-4 text-zinc-500">Show</span>
        <Link href={href({ show: "unused" })} className={`chip ${unusedOnly ? "chip-on" : ""}`}>Not used yet</Link>
        <Link href={href({ show: "all" })} className={`chip ${!unusedOnly ? "chip-on" : ""}`}>All</Link>
      </div>
      <div className="panel divide-y divide-white/5 !p-0">
        {rows.length === 0 && <div className="p-8 text-center text-sm text-zinc-500">No questions at this level yet; more papers are still being read.</div>}
        {rows.map(({ q, p }) => {
          const r = (q.rating ?? {}) as { why?: string; visualIdea?: string; topperSeconds?: number };
          return (
            <div key={q.id} className="flex items-start gap-4 p-4">
              <div className="w-14 shrink-0 text-center">
                <div className="text-2xl font-bold">{q.difficulty?.toFixed(0)}</div>
                <div className="text-[10px] uppercase text-zinc-500">difficulty</div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-zinc-300">{q.chapter}</span>
                  <span className="text-zinc-600">· {q.concept}</span>
                  <span className="text-zinc-600">· JEE Main {p.year} · {p.dateLabel}{p.shift ? ` · S${p.shift}` : ""}</span>
                  <span className={`rounded px-1.5 py-0.5 ${q.verified ? "bg-emerald-500/15 text-emerald-300" : q.verified === false ? "bg-red-500/15 text-red-300" : "bg-white/5 text-zinc-400"}`}>{q.verified ? "verified" : q.verified === false ? "answer mismatch" : "unverified"}</span>
                  <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-amber-200">visual {q.visualScore?.toFixed(0)}/10</span>
                  {r.topperSeconds ? <span className="text-zinc-500">topper ~{Math.round(r.topperSeconds)} s</span> : null}
                  {q.usedAt && <span className="rounded bg-white/10 px-1.5 py-0.5 text-zinc-300">used</span>}
                </div>
                <div className="mt-1 line-clamp-3 text-sm text-zinc-200">{q.text.replace(/\$/g, "")}</div>
                {r.why && <div className="mt-1 text-xs text-zinc-500">Trap: {r.why}</div>}
              </div>
              {!q.usedAt && (
                <div className="flex shrink-0 flex-col gap-1.5">
                  <form action={gen2FromBank.bind(null, q.id)}>
                    <button className="btn w-full !px-3 !py-2 text-xs" title="Recommended: choose from 10 patterns">Generator 2.0</button>
                  </form>
                  <form action={generateJeeReel.bind(null, q.id)}>
                    <button className="btn-ghost w-full justify-center text-xs">3D reel</button>
                  </form>
                </div>
              )}
              {q.videoId && (
                <Link href={`/library/${q.videoId}`} className="btn-ghost shrink-0 text-xs">
                  Open reel
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
