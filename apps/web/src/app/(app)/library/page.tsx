import { rupees } from "@/lib/cost";
import { db, schema as t } from "@reels/db";
import { STYLE_CATALOG } from "@reels/ai/catalog";
import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { LiveRefresh } from "./LiveRefresh";

const ACTIVE = ["pending", "approved", "voicing", "rendering"];

export default async function Library() {
  const rows = await db.select({ v: t.videos, p: t.contentPlan }).from(t.videos).leftJoin(t.contentPlan, eq(t.contentPlan.id, t.videos.planId)).orderBy(desc(t.videos.createdAt)).limit(60);
  const vids = rows.filter(({ v }) => v.format === "toon" || v.format === "jee" || v.reelId);
  const active = vids.some(({ v }) => ACTIVE.includes(v.renderStatus));
  return (
    <div className="mx-auto max-w-7xl">
      <LiveRefresh active={active} />
      <div className="mb-8 flex items-end justify-between">
        <div>
          <h1 className="h1">Library</h1>
          <p className="muted">Every video you&apos;ve made.</p>
        </div>
        <Link href="/create" className="btn">✦ New video</Link>
      </div>
      {vids.length === 0 ? (
        <div className="panel py-16 text-center">
          <div className="text-lg font-semibold">No videos yet</div>
          <p className="muted mt-1">Write a brief and your first video is ready in about a minute.</p>
          <Link href="/create" className="btn mt-5">Create a video</Link>
        </div>
      ) : (
        <div className="grid grid-cols-5 gap-5">
          {vids.map(({ v, p }) => {
            const brief = (v.brief ?? {}) as { style?: string; platform?: string; hook?: string };
            const style = STYLE_CATALOG.find((s) => s.id === brief.style);
            const pct = Math.round(v.progress * 100);
            const busy = ACTIVE.includes(v.renderStatus);
            return (
              <Link key={v.id} href={`/library/${v.id}`} className="group overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.03] transition hover:-translate-y-0.5 hover:border-white/20">
                <div className="relative aspect-[9/16] overflow-hidden bg-black">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={v.renderStatus === "done" ? `/api/thumb/${v.id}` : "/formats/placeholder.svg"} alt="" loading="lazy" className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${busy ? "opacity-40 blur-[2px]" : ""}`} />
                  {busy && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                      <div className="text-2xl font-bold">{pct}%</div>
                      <div className="px-3 text-center text-xs text-zinc-300">{v.stage}</div>
                      <div className="h-1 w-2/3 overflow-hidden rounded-full bg-white/10">
                        <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-orange-500 transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )}
                  {v.renderStatus === "storyboard" && <div className="absolute inset-0 flex items-center justify-center bg-amber-950/50 text-sm font-semibold text-amber-200">{(v.brief as { kind?: string } | null)?.kind === "gen2" ? "Choose a pattern" : "✎ Storyboard ready: review"}</div>}
                  {v.renderStatus === "failed" && (
                    <div className="absolute inset-0 flex items-center justify-center p-3 text-center text-sm font-semibold">
                      {(v.error ?? "").startsWith("QUOTA:") || (v.error ?? "").includes("quota_exceeded") ? <span className="text-amber-200">Waiting for ElevenLabs credits</span> : v.stage === "Cancelled" ? <span className="text-zinc-400">Cancelled</span> : <span className="text-red-200">Failed</span>}
                    </div>
                  )}
                  {v.renderStatus === "done" && <div className="absolute inset-0 flex items-center justify-center opacity-0 transition group-hover:opacity-100"><div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-xl text-black">▶</div></div>}
                  {v.durationS ? <div className="absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px]">{Math.round(v.durationS)}s</div> : null}
                  {v.costPaise !== null && v.costPaise !== undefined ? <div className="absolute bottom-2 left-2 rounded-md bg-emerald-950/80 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-200" title="What making this video cost">{rupees(v.costPaise)}</div> : null}
                </div>
                <div className="p-3">
                  <div className="line-clamp-2 text-sm font-medium">{v.caption || brief.hook || p?.topic}</div>
                  <div className="mt-1 text-xs text-zinc-500">{v.format === "jee" ? "JEE Mains" : style?.name ?? v.format} · {new Date(v.createdAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" })}</div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
