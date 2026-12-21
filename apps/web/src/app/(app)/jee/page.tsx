import { db, schema as t } from "@reels/db";
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { LiveRefresh } from "../library/LiveRefresh";
import { generateJeeReel, retryFailedPapers, saveJeeSettings } from "./actions";

export const dynamic = "force-dynamic";

const SUBJ: Record<string, string> = { physics: "Physics", chemistry: "Chemistry", maths: "Maths" };
const pill = (on: boolean | null) => (on === true ? "bg-emerald-500/15 text-emerald-300" : on === false ? "bg-red-500/15 text-red-300" : "bg-white/5 text-zinc-400");

export default async function JeePage() {
  const [s] = await db.select().from(t.jeeSettings).where(eq(t.jeeSettings.id, 1));
  const paperStats = await db.select({ status: t.jeePapers.status, n: sql<number>`count(*)::int` }).from(t.jeePapers).groupBy(t.jeePapers.status);
  const qStats = (
    await db
      .select({
        total: sql<number>`count(*)::int`,
        rated: sql<number>`count(*) filter (where difficulty is not null)::int`,
        hard: sql<number>`count(*) filter (where difficulty >= 7)::int`,
        reelable: sql<number>`count(*) filter (where difficulty >= 7 and visual_score >= 6 and used_at is null)::int`,
        verified: sql<number>`count(*) filter (where verified)::int`,
        used: sql<number>`count(*) filter (where used_at is not null)::int`,
      })
      .from(t.jeeQuestions)
  )[0]!;
  const bySubject = await db
    .select({ subject: t.jeeQuestions.subject, n: sql<number>`count(*)::int`, avg: sql<number>`round(avg(difficulty) filter (where difficulty > 0)::numeric, 1)::float` })
    .from(t.jeeQuestions)
    .groupBy(t.jeeQuestions.subject);
  const next = await db
    .select({ q: t.jeeQuestions, p: t.jeePapers })
    .from(t.jeeQuestions)
    .innerJoin(t.jeePapers, eq(t.jeeQuestions.paperId, t.jeePapers.id))
    .where(and(isNull(t.jeeQuestions.usedAt), gte(t.jeeQuestions.difficulty, 1)))
    .orderBy(desc(t.jeeQuestions.reelScore))
    .limit(15);
  const reels = await db.select().from(t.videos).where(eq(t.videos.format, "jee")).orderBy(desc(t.videos.createdAt)).limit(12);
  const papers = await db.select().from(t.jeePapers).orderBy(desc(t.jeePapers.year), t.jeePapers.slug).limit(400);
  const ps = (k: string) => paperStats.find((x) => x.status === k)?.n ?? 0;
  const totalPapers = paperStats.reduce((a, b) => a + b.n, 0);
  const done = ps("extracted") + ps("rating") + ps("rated");
  const busy = ps("extracting") > 0 || qStats.total > qStats.rated || reels.some((r) => ["pending", "voicing", "rendering"].includes(r.renderStatus));

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <LiveRefresh active={busy} />
      <div className="flex items-end justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">Module</div>
          <h1 className="mt-1 text-4xl font-bold tracking-tight">
            JEE <span className="gradient-text">Mains</span>
          </h1>
          <p className="mt-2 max-w-2xl text-zinc-400">Every JEE Main paper since 2016, read, tagged, solved and rated. Each day the hardest, most visual unused question becomes a 3D explainer reel, ready to download.</p>
        </div>
        <form action={generateJeeReel.bind(null, undefined)}>
          <button className="btn px-6 py-3 text-base">✦ Generate today&apos;s reel now</button>
        </form>
      </div>

      <div className="grid grid-cols-4 gap-4">
        {[
          ["Papers read", `${done} / ${totalPapers}`, ps("extracting") ? "reading one now…" : ps("failed") ? `${ps("failed")} failed` : "2016 → today"],
          ["Questions", qStats.total.toLocaleString("en-IN"), `${qStats.rated.toLocaleString("en-IN")} rated`],
          ["Hard (7+)", qStats.hard.toLocaleString("en-IN"), `${qStats.verified.toLocaleString("en-IN")} answers verified`],
          ["Ready for reels", qStats.reelable.toLocaleString("en-IN"), `${qStats.used} reels made`],
        ].map(([k, v, sub]) => (
          <div key={k} className="panel">
            <div className="text-xs uppercase tracking-[0.14em] text-zinc-500">{k}</div>
            <div className="mt-1 text-3xl font-bold">{v}</div>
            <div className="text-xs text-zinc-500">{sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-[1fr_380px] gap-6">
        <div className="space-y-6">
          <section className="panel">
            <div className="mb-3 flex items-center justify-between">
              <div className="font-semibold">Next in line</div>
              <div className="text-xs text-zinc-500">ranked by difficulty × how well it can be shown in 3D</div>
            </div>
            {next.length === 0 ? (
              <div className="py-10 text-center text-sm text-zinc-500">The question bank is being built. The first rated questions appear here within the hour.</div>
            ) : (
              <div className="divide-y divide-white/5">
                {next.map(({ q, p }) => {
                  const r = (q.rating ?? {}) as { why?: string; visualIdea?: string };
                  return (
                    <div key={q.id} className="flex items-start gap-4 py-3">
                      <div className="w-16 shrink-0 text-center">
                        <div className="text-2xl font-bold">{q.difficulty?.toFixed(0)}</div>
                        <div className="text-[10px] uppercase text-zinc-500">difficulty</div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="rounded bg-violet-500/15 px-2 py-0.5 text-violet-200">{SUBJ[q.subject]}</span>
                          <span className="text-zinc-400">{q.chapter}</span>
                          <span className="text-zinc-600">· JEE Main {p.year} · {p.dateLabel}{p.shift ? ` · S${p.shift}` : ""}</span>
                          <span className={`rounded px-2 py-0.5 ${pill(q.verified)}`}>{q.verified ? "answer verified" : q.verified === false ? "answer mismatch" : "unverified"}</span>
                          <span className="rounded bg-amber-500/10 px-2 py-0.5 text-amber-200">visual {q.visualScore?.toFixed(0)}/10</span>
                        </div>
                        <div className="mt-1 line-clamp-2 text-sm text-zinc-200">{q.text.replace(/\$/g, "")}</div>
                        {r.visualIdea && <div className="mt-1 line-clamp-1 text-xs text-zinc-500">3D: {r.visualIdea}</div>}
                      </div>
                      <form action={generateJeeReel.bind(null, q.id)}>
                        <button className="btn-ghost shrink-0 text-xs">Make reel</button>
                      </form>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="mb-3 font-semibold">Reels</div>
            {reels.length === 0 ? (
              <div className="text-sm text-zinc-500">No JEE reels yet.</div>
            ) : (
              <div className="grid grid-cols-6 gap-3">
                {reels.map((v) => (
                  <Link key={v.id} href={`/library/${v.id}`} className="overflow-hidden rounded-xl border border-white/10 hover:border-white/30">
                    <div className="relative aspect-[9/16] bg-black">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/formats/jee.jpg" alt="" className={`h-full w-full object-cover ${v.renderStatus === "done" ? "" : "opacity-40"}`} />
                      <div className="absolute inset-x-0 bottom-0 bg-black/60 p-1.5 text-[10px]">{v.renderStatus === "done" ? "Ready ↓" : v.renderStatus === "failed" ? "Failed" : `${Math.round(v.progress * 100)}% ${v.stage ?? ""}`}</div>
                    </div>
                    <div className="line-clamp-2 p-2 text-[11px] text-zinc-300">{v.caption}</div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section className="panel">
            <div className="mb-3 font-semibold">Daily reel</div>
            <form action={saveJeeSettings} className="space-y-3 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" name="enabled" defaultChecked={s?.enabled ?? true} className="accent-violet-500" /> Make one reel every day automatically
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Time (IST)</label>
                  <input name="dailyAt" type="time" defaultValue={s?.dailyAt ?? "06:00"} className="input" />
                </div>
                <div>
                  <label className="label">Min difficulty</label>
                  <input name="minDifficulty" type="number" min={1} max={10} defaultValue={s?.minDifficulty ?? 7} className="input" />
                </div>
              </div>
              <div>
                <label className="label">Ending CTA (spoken + on screen)</label>
                <textarea name="cta" rows={3} defaultValue={s?.cta ?? "Comment LINK करो, पूरा mock paper भेजेंगे, या bio में link से download करो।"} className="input resize-none" />
              </div>
              <div>
                <label className="label">Account name (shown on every reel)</label>
                <input name="handle" defaultValue={s?.handle ?? "@crackjeemains.in"} className="input" placeholder="@crackjeemains.in" />
                <p className="mt-1 text-xs text-zinc-500">Appears as a watermark at the top of each reel and on the ending CTA. Change it any time; the next reel uses it.</p>
              </div>
              <div>
                <label className="label">Comment keyword</label>
                <input name="ctaKeyword" defaultValue={s?.ctaKeyword ?? "LINK"} className="input" />
              </div>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="ingestEnabled" defaultChecked={s?.ingestEnabled ?? true} className="accent-violet-500" /> Keep reading and rating papers in the background
              </label>
              <button className="btn w-full">Save</button>
              {s?.lastDailyRun && <div className="text-xs text-zinc-500">Last daily reel: {s.lastDailyRun}</div>}
            </form>
          </section>

          <section className="panel">
            <div className="mb-2 font-semibold">By subject</div>
            {bySubject.map((b) => (
              <div key={b.subject} className="flex justify-between border-b border-white/5 py-1.5 text-sm">
                <span>{SUBJ[b.subject]}</span>
                <span className="text-zinc-400">
                  {b.n.toLocaleString("en-IN")} questions · avg difficulty {b.avg ?? "–"}
                </span>
              </div>
            ))}
          </section>

          <section className="panel">
            <div className="mb-2 flex items-center justify-between">
              <div className="font-semibold">Papers</div>
              {ps("failed") > 0 && (
                <form action={retryFailedPapers}>
                  <button className="text-xs text-amber-300 hover:underline">Retry {ps("failed")} failed</button>
                </form>
              )}
            </div>
            <div className="max-h-96 space-y-1 overflow-y-auto pr-1 text-xs">
              {papers.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 py-0.5" title={p.error ?? ""}>
                  <span className="text-zinc-300">
                    {p.year} · {p.dateLabel}
                    {p.shift ? ` · S${p.shift}` : ""}
                  </span>
                  <span className={p.status === "failed" ? "text-red-300" : p.status === "rated" ? "text-emerald-300" : p.status === "extracting" ? "text-violet-300" : "text-zinc-500"}>
                    {p.status === "rated" || p.status === "extracted" ? `${p.questionCount} Qs · ${p.status}` : p.status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
