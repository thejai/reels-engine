import { db, schema } from "@reels/db";
import { eq } from "drizzle-orm";
import generator from "@reels/generator2/generator.json";
import Link from "next/link";
import { DeleteReels } from "@/components/jee/DeleteReels";
import { CopyButton } from "@/components/jee/CopyButton";
import { SeriesProgress } from "@/components/jee/SeriesProgress";
import { seriesBoards } from "@/lib/jee";
import { cancelVideo } from "../../jee/actions";
import { approveReel, unapproveReel } from "../../jee/autopilot/actions";
import { addToSeries, chooseAnother, choosePattern, removeFromSeries, retryGen2 } from "../../jee/new/actions";
import { LiveRefresh } from "../LiveRefresh";

type Script = {
  reel?: { analysis: { topic: string; key_idea: string; common_mistake: string; solution: string }; recommend: { pattern: string; why: string }; scenes: { type: string; lines: { cap: string }[] }[] };
  check?: { ok: boolean; note: string };
  /** name is missing on reels made with the earlier voices */
  voice?: { id: string; name?: string };
  /** missing on reels made before this existed */
  asked?: { years: number[]; papers: number; from: number; to: number; hits: { paper: string; text: string }[] } | null;
};

/** A Generator 2.0 reel, in every state: working, choose a pattern, rendering, ready. */
export async function Gen2View({ v }: { v: typeof schema.videos.$inferSelect }) {
  const brief = v.brief as { question: { text: string; options: string[]; source?: string | null }; pattern?: string | null; lang?: string | null };
  const { reel, check, voice, asked } = (v.script ?? {}) as Script;
  const busy = ["pending", "approved", "voicing", "rendering"].includes(v.renderStatus);
  const chosen = generator.patterns.find((p) => p.id === brief.pattern);
  const src = v.renderStatus === "done" ? `/api/media/${v.localPath ?? `${v.id}.mp4`}?v=${v.id}&t=${v.updatedAt.getTime()}` : null;
  const boards = await seriesBoards();
  const board = boards.find((b) => b.days.some((d) => d.videoId === v.id));
  const open = boards.filter((b) => b.nextFree);
  const drawn = new Set(v.renderStatus === "storyboard" ? (await db.select({ p: schema.jeePreviews.pattern }).from(schema.jeePreviews).where(eq(schema.jeePreviews.videoId, v.id))).map((x) => x.p) : []);
  const patterns = generator.patterns.filter((p) => drawn.has(p.id));
  const [post] = await db.select().from(schema.postQueue).where(eq(schema.postQueue.videoId, v.id));
  const postState = post?.status === "posted" || (v.brief as { postedAt?: string }).postedAt ? "posted" : post?.status;
  const noCredits = /^QUOTA:|quota_exceeded/.test(v.error ?? "");
  const pct = Math.round(v.progress * 100);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <LiveRefresh active={busy} />
      <div>
        <div className="flex items-center justify-between">
          <Link href="/jee/reels" className="muted hover:text-white">← Reels gallery</Link>
          <DeleteReels ids={[v.id]} label="Delete reel" back="/jee/reels" />
        </div>
        <h1 className="mt-3 text-2xl font-bold">{v.caption}</h1>
        <div className="mt-1 text-xs text-zinc-500">
          {generator.name}
          {chosen ? ` · ${chosen.name}` : ""}
          {chosen && brief.lang === "en" ? " · English" : ""}
          {chosen && voice ? ` · Voice: ${voice.name ?? voice.id[0]!.toUpperCase() + voice.id.slice(1)}` : ""}
          {brief.question.source ? ` · ${brief.question.source}` : ""}
        </div>
      </div>

      {board && (
        <div>
          <SeriesProgress board={board} videoId={v.id} />
          <form action={removeFromSeries.bind(null, v.id)} className="mt-2 text-right">
            <button className="text-xs text-zinc-400 hover:underline" title="The reel stays in your library; its day becomes free">Remove from this series</button>
          </form>
        </div>
      )}
      {!board && open.length > 0 && (
        <form action={addToSeries.bind(null, v.id)} className="flex max-w-2xl items-end gap-2">
          <div className="flex-1">
            <label className="label" htmlFor="sr">Add this reel to a series</label>
            <select id="sr" name="seriesId" className="input">
              {open.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} · Day {b.nextFree} of {b.totalDays}
                </option>
              ))}
            </select>
          </div>
          <button className="btn-ghost">Add</button>
        </form>
      )}

      {check && !check.ok && (
        <div role="alert" className="rounded-2xl border border-red-400/40 bg-red-500/10 p-4 text-sm text-red-100">
          <b>Check this answer yourself.</b> {check.note}
        </div>
      )}

      {busy && (
        <section className="panel max-w-2xl space-y-4">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold">{v.stage}</span>
            <span className="text-zinc-400">{pct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-orange-500 transition-all" style={{ width: `${pct}%` }} />
          </div>
          <form action={cancelVideo.bind(null, v.id)}>
            <button className="btn-ghost text-xs text-red-200">Cancel</button>
          </form>
        </section>
      )}

      {v.renderStatus === "failed" && (
        <section className="panel max-w-2xl space-y-3">
          <div className="font-semibold text-red-300">{v.stage === "Cancelled" ? "Cancelled" : noCredits ? "Waiting for ElevenLabs credits" : "This reel could not be made"}</div>
          {v.stage !== "Cancelled" && <div className="max-h-40 overflow-y-auto whitespace-pre-wrap text-xs text-red-200/80">{noCredits ? "The voice account is empty. Top up at elevenlabs.io: this reel restarts by itself within 10 minutes of that." : v.error}</div>}
          <div className="flex gap-2">
            <form action={retryGen2.bind(null, v.id)}>
              <button className="btn">Try again</button>
            </form>
            {reel && (
              <form action={chooseAnother.bind(null, v.id)}>
                <button className="btn-ghost">Choose a pattern</button>
              </form>
            )}
          </div>
        </section>
      )}

      {v.renderStatus === "storyboard" && reel && (
        <section>
          <h2 className="text-lg font-semibold">Choose a pattern</h2>
          <p className="mb-4 mt-1 text-sm text-zinc-400">Same concept, {patterns.length} different reels. Each strip shows the start, the middle and the solution.</p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {patterns.map((p, i) => {
              const best = p.id === reel.recommend.pattern;
              return (
                <form key={p.id} action={choosePattern.bind(null, v.id, p.id)} className={`flex flex-col rounded-2xl border p-4 ${best ? "border-emerald-400/60 bg-emerald-500/[0.06]" : "border-white/10 bg-white/[0.03]"}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      {i + 1}. {p.name}
                    </span>
                    {best && <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">Best for this question</span>}
                  </div>
                  <div className="mb-3 mt-0.5 text-xs text-zinc-400">{best ? reel.recommend.why.replace(/^\w/, (c) => c.toUpperCase()) : p.look}</div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/preview/${v.id}/${p.id}?t=${v.createdAt.getTime()}`} alt={`${p.name} preview`} className="w-full rounded-lg bg-black" style={{ aspectRatio: "1110 / 640" }} />
                  <button className={`mt-4 w-full justify-center ${best ? "btn" : "btn-ghost"}`}>Make this reel</button>
                  <button formAction={choosePattern.bind(null, v.id, p.id, "en")} className="btn-ghost mt-2 w-full justify-center text-xs" title="Voice, captions and titles all in English">
                    Make it in English
                  </button>
                </form>
              );
            })}
          </div>
        </section>
      )}

      <div className={src ? "grid gap-8 lg:grid-cols-[400px_1fr]" : ""}>
        {src && (
          <div className="panel h-fit p-3">
            <video src={src} controls playsInline className="aspect-[9/16] w-full rounded-2xl bg-black" />
            <a href={src} download={`${(v.caption || "reel").replace(/[^\w-]+/g, "-")}-${brief.pattern}.mp4`} className="btn mt-3 w-full">
              Download MP4{v.durationS ? ` (${Math.round(v.durationS)} s)` : ""}
            </a>
            <form action={chooseAnother.bind(null, v.id)}>
              <button className="btn-ghost mt-2 w-full justify-center" title="The new reel replaces this one, so download it first">Try another pattern</button>
            </form>
          </div>
        )}
        <div className="space-y-6">
          {src && (
            <section className="card flex flex-wrap items-center justify-between gap-3 text-sm">
              <span className="text-zinc-300">
                {postState === "posted" ? "✓ Posted on Instagram" : postState === "publishing" ? "Being posted on Instagram…" : postState === "approved" ? "Approved: it is posted at the next free posting time" : postState === "failed" ? `Not posted: ${post?.error ?? ""}` : "Post this reel on Instagram at the next free posting time"}
              </span>
              {postState === "posted" && post?.permalink?.startsWith("https://") && (
                <a href={post.permalink} target="_blank" rel="noreferrer" className="btn-ghost text-xs">Open on Instagram</a>
              )}
              {postState === "approved" && (
                <form action={unapproveReel.bind(null, v.id)}>
                  <button className="btn-ghost text-xs">Take back</button>
                </form>
              )}
              {(!postState || ["review", "rejected", "skipped", "failed"].includes(postState)) && (
                <form action={approveReel.bind(null, v.id)}>
                  <button className="btn text-xs">Approve for posting</button>
                </form>
              )}
              {postState !== "posted" && <Link href="/jee/autopilot" className="text-xs text-violet-300 hover:underline">Daily autopilot →</Link>}
            </section>
          )}
          {src && v.igCaption && (
            <section className="card">
              <div className="mb-2 flex items-center justify-between">
                <span className="label !mb-0">Instagram caption</span>
                <CopyButton text={v.igCaption} />
              </div>
              <div className="whitespace-pre-wrap text-sm text-zinc-200">{v.igCaption}</div>
            </section>
          )}
          {reel && (
            <section className="card space-y-3 text-sm">
              <div>
                <div className="label">Concept in one line</div>
                <p className="text-zinc-200">{reel.analysis.key_idea}</p>
              </div>
              <div>
                <div className="label">Solution</div>
                <p className="whitespace-pre-wrap text-zinc-300">{reel.analysis.solution}</p>
                {check?.ok && <p className="mt-1 text-xs text-emerald-300">✓ {check.note}</p>}
              </div>
              <div>
                <div className="label">Common mistake</div>
                <p className="text-zinc-300">{reel.analysis.common_mistake}</p>
              </div>
              {asked !== undefined && (
                <div>
                  <div className="label">Asked in JEE Main</div>
                  {asked?.years.length ? (
                    <>
                      <p className="text-zinc-300">
                        {asked.years.length === 1 ? "Once" : `${asked.years.length} times`}, counted in {asked.papers} papers from {asked.from} to {asked.to}. The reel opens with this.
                      </p>
                      <details className="mt-1">
                        <summary className="cursor-pointer text-xs text-zinc-400">See these questions</summary>
                        <ol className="mt-2 list-decimal space-y-2 pl-5 text-xs text-zinc-300">{asked.hits.map((h, i) => <li key={i}><b>{h.paper}:</b> {h.text}</li>)}</ol>
                      </details>
                    </>
                  ) : (
                    <p className="text-zinc-400">{asked ? `Nothing similar in ${asked.papers} papers` : "Could not be counted"}, so the reel does not mention it.</p>
                  )}
                </div>
              )}
              <details>
                <summary className="cursor-pointer text-xs text-zinc-400">On-screen captions</summary>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-zinc-300">{reel.scenes.flatMap((s, i) => s.lines.map((l, k) => <li key={`${i}-${k}`}>{l.cap}</li>))}</ol>
              </details>
            </section>
          )}
          <section className="card">
            <div className="label">Question</div>
            <p className="whitespace-pre-wrap text-sm text-zinc-300">{brief.question.text}</p>
            {brief.question.options.length > 0 && <p className="mt-2 text-sm text-zinc-400">{brief.question.options.map((o, i) => `(${"ABCD"[i]}) ${o}`).join("   ")}</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
