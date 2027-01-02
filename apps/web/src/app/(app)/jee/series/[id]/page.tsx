import { db, schema as t } from "@reels/db";
import { asc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyButton } from "@/components/jee/CopyButton";
import { SeriesProgress } from "@/components/jee/SeriesProgress";
import { dayOf, istDate, seriesBoards, todayIst } from "@/lib/jee";
import { LiveRefresh } from "../../../library/LiveRefresh";
import { deleteSeries, makeNextDay, retryVideo, setPosted, updateSeries } from "../../actions";

export const dynamic = "force-dynamic";

const PICK = { hardest: "The hardest unused question", expected: "Question types that came most often, recent years first", scoring: "Doable questions from the chapters with the most marks" };

export default async function SeriesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [sr] = await db.select().from(t.jeeSeries).where(eq(t.jeeSeries.id, id));
  if (!sr) notFound();
  const idea = (sr.idea ?? {}) as { title?: string; hook?: string; hooks?: string[]; dayCounter?: boolean; angle?: string; dayLine?: string; hashtags?: string[]; dayThemes?: string[] };
  const eps = await db
    .select({ e: t.jeeEpisodes, v: t.videos, q: t.jeeQuestions })
    .from(t.jeeEpisodes)
    .leftJoin(t.videos, eq(t.videos.id, t.jeeEpisodes.videoId))
    .leftJoin(t.jeeQuestions, sql`${t.jeeQuestions.id} = ${t.jeeEpisodes.questionId}`)
    .where(eq(t.jeeEpisodes.seriesId, id))
    .orderBy(asc(t.jeeEpisodes.day));
  const [board] = await seriesBoards([id]);
  const today = todayIst();
  const todayDay = sr.autopilot ? board!.today : dayOf(sr.startDate, today);
  const busy = eps.some((x) => (x.v && ["pending", "approved", "voicing", "rendering"].includes(x.v.renderStatus)) || !x.e.videoId);
  const days = Array.from({ length: sr.totalDays }, (_, i) => i + 1);
  const dateOf = (d: number) => new Date(Date.parse(sr.startDate) + (d - 1) * 86_400_000).toISOString().slice(0, 10);
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <LiveRefresh active={busy} />
      <div className="flex items-start justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: sr.color }}>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: sr.color }} /> Series · {sr.active ? "active" : "paused"}
          </div>
          <h1 className="mt-1 text-3xl font-bold">{sr.name}</h1>
          <div className="mt-1 text-sm text-zinc-400">{sr.autopilot ? `“Day 1 of ${idea.dayLine?.replace(/\*/g, "")}”, then Day 2, Day 3…` : idea.title}</div>
          <div className="mt-1 text-xs text-zinc-500">
            {sr.autopilot ? PICK[sr.pick] : `Hook: “${idea.hook}”`} · {sr.subject === "all" ? "all subjects" : sr.subject}
            {sr.pick !== "scoring" && ` · difficulty ${sr.minDifficulty}+`}
            {sr.autopilot ? <> · made by the <Link href="/jee/autopilot" className="underline">daily autopilot</Link></> : ` · ${sr.dailyAt} IST · started ${istDate(sr.startDate)}`}
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          {board?.nextFree && (
            <Link href={`/jee/new?series=${sr.id}`} className="btn px-4 py-2.5">
              ✦ Add my question (Day {board.nextFree})
            </Link>
          )}
          <form action={makeNextDay.bind(null, sr.id)}>
            <button className="btn-ghost px-4 py-2.5">Make next day now</button>
          </form>
        </div>
      </div>

      {board && <SeriesProgress board={board} title={false} />}

      <div className="grid grid-cols-[1fr_340px] gap-6">
        <section className="panel !p-0">
          <div className="grid grid-cols-[70px_100px_1fr_150px_190px] gap-3 border-b border-white/5 px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            <div>Day</div>
            <div>Date</div>
            <div>Question</div>
            <div>Reel</div>
            <div>Posted · caption</div>
          </div>
          <div className="divide-y divide-white/5">
            {days.map((d) => {
              const row = eps.find((x) => x.e.day === d);
              const v = row?.v;
              const q = row?.q;
              const isToday = d === todayDay;
              const posted = !!row?.e.postedAt;
              const done = v?.renderStatus === "done";
              return (
                <div key={d} className={`grid grid-cols-[70px_100px_1fr_150px_190px] items-center gap-3 px-4 py-2.5 text-sm ${isToday ? "bg-violet-500/[0.06]" : ""} ${d > todayDay && !row ? "opacity-45" : ""}`}>
                  <div className="flex items-center gap-2 font-bold">
                    <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] ${posted ? "bg-emerald-500 text-white" : done ? "bg-amber-400 text-black" : "bg-white/10 text-zinc-300"}`}>{posted ? "✓" : d}</span>
                    {isToday && <span className="text-[10px] font-semibold text-violet-300">today</span>}
                  </div>
                  <div className="text-xs text-zinc-400">{istDate(row?.e.date ?? dateOf(d))}</div>
                  <div className="min-w-0 text-xs">
                    {q ? (
                      <>
                        <div className="truncate text-zinc-200">{v?.caption ?? q.concept}</div>
                        <div className="truncate text-zinc-500">
                          <span className="capitalize">{q.subject}</span> · {q.chapter} · difficulty {q.difficulty?.toFixed(0)}
                        </div>
                      </>
                    ) : v ? (
                      <div className="truncate text-zinc-200">{v.caption}</div>
                    ) : row ? (
                      <span className="text-zinc-500">picking a question…</span>
                    ) : (
                      <span className="text-zinc-600">{idea.dayThemes?.[d - 1] ?? (d === todayDay ? (sr.autopilot ? "made by the daily autopilot" : `comes at ${sr.dailyAt}`) : "")}</span>
                    )}
                  </div>
                  <div className="text-xs">
                    {v ? (
                      done ? (
                        <div className="flex items-center gap-2">
                          <Link href={`/library/${v.id}`} className="flex items-center gap-2 hover:underline">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={`/api/thumb/${v.id}`} alt="" className="h-10 w-6 rounded object-cover" />
                            <span className={v.durationS && v.durationS > 50 && (v.brief as { kind?: string } | null)?.kind !== "gen2" ? "text-red-300" : "text-zinc-300"}>{Math.round(v.durationS ?? 0)}s</span>
                          </Link>
                          <a href={`/api/media/${v.localPath}?v=${v.id}`} download className="text-violet-300" title="Download MP4">
                            ↓
                          </a>
                        </div>
                      ) : v.renderStatus === "storyboard" ? (
                        <Link href={`/library/${v.id}`} className="text-violet-300 hover:underline">Choose a pattern</Link>
                      ) : v.renderStatus === "failed" && (v.brief as { kind?: string } | null)?.kind === "gen2" ? (
                        <Link href={`/library/${v.id}`} className="text-red-300 hover:underline">failed · open</Link>
                      ) : v.renderStatus === "failed" ? (
                        <form action={retryVideo.bind(null, v.id)}>
                          <button className="text-red-300 hover:underline">failed · retry</button>
                        </form>
                      ) : (
                        <Link href={`/library/${v.id}`} className="text-zinc-400 hover:underline">
                          {Math.round(v.progress * 100)}% {v.stage?.split(" (")[0]}
                        </Link>
                      )
                    ) : (
                      <span className="text-zinc-600">—</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {done && v && (
                      <>
                        <form action={setPosted.bind(null, v.id, !posted)}>
                          <button className={`btn-ghost !px-2 !py-1 text-xs ${posted ? "text-emerald-300" : ""}`}>{posted ? "✓ Posted" : "Mark posted"}</button>
                        </form>
                        {v.igCaption && <CopyButton text={v.igCaption} label="Caption" className="!px-2 !py-1" />}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel h-fit">
          <div className="mb-3 font-semibold">Edit series</div>
          <form action={updateSeries.bind(null, sr.id)} className="space-y-3 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" name="active" defaultChecked={sr.active} className="accent-violet-500" /> Active (makes a reel every day)
            </label>
            <div>
              <label className="label">Name</label>
              <input name="name" defaultValue={sr.name} className="input" />
            </div>
            {sr.autopilot ? (
              <div>
                <label className="label">Opening line (spoken, shown, and first in the caption)</label>
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-zinc-400">Day N of</span>
                  <input name="dayLine" defaultValue={idea.dayLine ?? ""} maxLength={90} required className="input" />
                </div>
                <p className="mt-1 text-xs text-zinc-500">*Stars* colour the words between them.</p>
              </div>
            ) : (
              <>
            <div>
              <label className="label">On-screen title</label>
              <input name="title" defaultValue={idea.title ?? ""} className="input" />
            </div>
            <div>
              <label className="label">Main hook</label>
              <input name="hook" defaultValue={idea.hook ?? ""} className="input" />
            </div>
            <div>
              <label className="label">Hook lines (rotated day to day)</label>
              <textarea name="hooks" rows={4} defaultValue={(idea.hooks ?? []).join("\n")} className="input resize-none" />
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="dayCounter" defaultChecked={idea.dayCounter !== false} className="accent-violet-500" /> Open each reel with &quot;Day N of {sr.totalDays}&quot;
            </label>
              </>
            )}
            <div>
              <label className="label">Angle</label>
              <textarea name="angle" rows={2} defaultValue={idea.angle ?? ""} className="input resize-none" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">Subject</label>
                <select name="subject" defaultValue={sr.subject} className="input">
                  <option value="all">All</option>
                  <option value="physics">Physics</option>
                  <option value="chemistry">Chemistry</option>
                  <option value="maths">Maths</option>
                </select>
              </div>
              <div>
                <label className="label">Min difficulty</label>
                <input name="minDifficulty" type="number" min={5} max={10} defaultValue={sr.minDifficulty} className="input" />
              </div>
              <div>
                <label className="label">Days</label>
                <input name="totalDays" type="number" min={1} max={365} defaultValue={sr.totalDays} className="input" />
              </div>
              {!sr.autopilot && (
                <div>
                  <label className="label">Time (IST)</label>
                  <input name="dailyAt" type="time" defaultValue={sr.dailyAt} className="input" />
                </div>
              )}
            </div>
            {!sr.autopilot && (
              <div>
                <label className="label">Start date</label>
                <input name="startDate" type="date" defaultValue={sr.startDate} className="input" />
              </div>
            )}
            <div>
              <label className="label">Hashtags</label>
              <input name="hashtags" defaultValue={(idea.hashtags ?? []).join(" ")} className="input" />
            </div>
            <div>
              <label className="label">CTA (optional)</label>
              <input name="cta" defaultValue={sr.cta ?? ""} className="input" />
            </div>
            <button className="btn w-full">Save</button>
          </form>
          <form action={deleteSeries.bind(null, sr.id)} className="mt-3">
            <button className="w-full text-xs text-red-300/80 hover:underline">Delete this series</button>
          </form>
          {sr.brief && <div className="mt-4 border-t border-white/5 pt-3 text-xs text-zinc-500">Brief: {sr.brief}</div>}
        </section>
      </div>
    </div>
  );
}
