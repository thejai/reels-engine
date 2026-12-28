import Link from "next/link";
import { rupees } from "@/lib/cost";
import { setPosted } from "@/app/(app)/jee/actions";
import { istDateTime, type ReelRow } from "@/lib/jee";
import { CopyButton } from "./CopyButton";
import { DeleteReels } from "./DeleteReels";

const SUBJ: Record<string, string> = { physics: "Physics", chemistry: "Chemistry", maths: "Maths" };

export function ReelCard({ r }: { r: ReelRow }) {
  const v = r.v;
  const done = v.renderStatus === "done";
  const busy = ["pending", "approved", "voicing", "rendering"].includes(v.renderStatus);
  const secs = v.durationS ? Math.round(v.durationS) : null;
  const src = done ? `/api/media/${v.localPath ?? `${v.id}.mp4`}?v=${v.id}` : null;
  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03]">
      <Link href={`/library/${v.id}`} className="relative block aspect-[9/16] bg-black">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={done ? `/api/thumb/${v.id}` : "/formats/jee.jpg"} alt="" className={`h-full w-full object-cover ${done ? "" : "opacity-30 blur-[1px]"}`} />
        {secs && <span className={`absolute right-2 top-2 rounded-md px-1.5 py-0.5 text-[11px] font-bold ${secs > 50 ? "bg-red-500 text-white" : "bg-black/70 text-white"}`}>{secs}s</span>}
        {v.costPaise !== null && v.costPaise !== undefined && <span className="absolute bottom-2 right-2 rounded-md bg-emerald-950/80 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-200" title="What making this video cost">{rupees(v.costPaise)}</span>}
        {r.posted && <span className="absolute left-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-xs font-bold text-white" title="Posted">✓</span>}
        {r.day && (
          <span className="absolute bottom-2 left-2 rounded-md px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: r.seriesColor ?? "#8b5cf6" }}>
            Day {r.day}
          </span>
        )}
        {!done && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-3 text-center text-xs">
            {v.renderStatus === "storyboard" ? (
              <span className="font-semibold text-amber-200">{(v.brief as { kind?: string } | null)?.kind === "gen2" ? "Choose a pattern" : "Waiting for your review"}</span>
            ) : busy ? (
              <>
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                <span className="text-zinc-200">{Math.round(v.progress * 100)}%</span>
                <span className="line-clamp-2 text-zinc-400">{v.stage}</span>
              </>
            ) : (
              <span className="text-red-300">{v.stage === "Cancelled" ? "Cancelled" : "Failed"}</span>
            )}
          </div>
        )}
      </Link>
      <div className="space-y-1.5 p-3">
        <div className="line-clamp-2 text-xs font-semibold text-zinc-100">{v.caption}</div>
        <div className="flex flex-wrap gap-1 text-[10px]">
          {r.seriesName && <span className="rounded bg-white/5 px-1.5 py-0.5 text-zinc-300">{r.seriesName}</span>}
          {r.subject && <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-violet-200">{SUBJ[r.subject]}</span>}
          {r.difficulty != null && <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-amber-200">difficulty {r.difficulty.toFixed(0)}</span>}
        </div>
        <div className="text-[10px] text-zinc-500">Made {istDateTime(v.createdAt)}</div>
        {done && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {src && (
              <a href={src} download className="btn-ghost text-xs">
                ↓ MP4
              </a>
            )}
            {v.igCaption && <CopyButton text={v.igCaption} label="Caption" />}
            <form action={setPosted.bind(null, v.id, !r.posted)}>
              <button className={`btn-ghost text-xs ${r.posted ? "text-emerald-300" : ""}`}>{r.posted ? "✓ Posted" : "Mark posted"}</button>
            </form>
          </div>
        )}
        <DeleteReels ids={[v.id]} className="pt-1 text-[11px] text-zinc-500 hover:text-red-300" />
      </div>
    </div>
  );
}
