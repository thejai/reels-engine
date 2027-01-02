import { costLine, type VideoCost } from "@/lib/cost";
import { db, schema as t } from "@reels/db";
import { FORMAT_CATALOG, PLATFORM_CATALOG, STYLE_CATALOG } from "@reels/ai/catalog";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LiveRefresh } from "../LiveRefresh";
import { reopenStoryboard, retryAny, type StoryShot } from "./actions";
import { listVoices } from "@/lib/voices";
import { cancelVideo } from "../../jee/actions";
import { DeleteReels } from "@/components/jee/DeleteReels";
import { CopyButton } from "@/components/jee/CopyButton";
import { Gen2View } from "./Gen2View";
import { Storyboard } from "./Storyboard";

const ACTIVE = ["pending", "approved", "voicing", "rendering"];
const STEPS = ["Reading the brief", "Researching the topic", "Directing the shots", "Storyboard approved", "Recording voiceover", "Animating", "Rendering"];

export default async function VideoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await db.query.videos.findFirst({ where: eq(t.videos.id, id) });
  if (!v) notFound();
  const brief = (v.brief ?? {}) as { hook?: string; style?: string; format?: string; platform?: string; lengthSec?: number; language?: string; productUrl?: string; message?: string };
  if ((v.brief as { kind?: string } | null)?.kind === "gen2") return <Gen2View v={v} />;
  const style = STYLE_CATALOG.find((s) => s.id === brief.style);
  const fmt = FORMAT_CATALOG.find((f) => f.id === brief.format && f.id !== "auto");
  const plat = PLATFORM_CATALOG.find((p) => p.id === brief.platform);
  const busy = ACTIVE.includes(v.renderStatus);
  const pct = Math.round(v.progress * 100);
  const src = v.renderStatus === "done" ? `/api/media/${v.localPath ?? `${v.id}.mp4`}?v=${v.id}` : null;
  const shots = ((v.script as { shots?: { vo: string; caption: { top: string; punch: string }; scene?: { kind: string; set?: string; organ?: string }; overlays?: { kind: string }[] }[] } | null)?.shots ?? []).filter((s) => s.vo);
  const landscape = plat?.aspect === "16:9";
  const stepIdx = Math.max(0, STEPS.findIndex((s) => (v.stage ?? "").startsWith(s.split(" ")[0]!)));

  if (v.renderStatus === "storyboard") {
    return (
      <div className="mx-auto max-w-7xl">
        <div className="mb-4 flex items-center justify-between">
        <Link href="/library" className="muted hover:text-white">← Library</Link>
        <DeleteReels ids={[v.id]} label="Delete reel" back="/library" />
      </div>
        <div className="mb-4">
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-300">{fmt ? `${fmt.name} · ` : ""}{style?.name} · {plat?.name} · {brief.lengthSec}s</div>
          <h1 className="mt-1 text-2xl font-bold">{v.caption || brief.hook}</h1>
          {v.scriptBy && <div className="mt-1 text-xs text-zinc-500">Written by {v.scriptBy}</div>}
        </div>
        <Storyboard id={v.id} format={v.format === "jee" ? "jee" : brief.format ?? ""} initial={((v.script as { shots?: StoryShot[] } | null)?.shots ?? []) as StoryShot[]} voices={await listVoices()} voiceId={(v.script as { voiceId?: string } | null)?.voiceId ?? ""} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl">
      <LiveRefresh active={busy} />
      <div className="mb-4 flex items-center justify-between">
        <Link href="/library" className="muted hover:text-white">← Library</Link>
        <DeleteReels ids={[v.id]} label="Delete reel" back="/library" />
      </div>
      <div className={`grid gap-8 ${landscape ? "grid-cols-1" : "grid-cols-[420px_1fr]"}`}>
        <div className="panel p-3">
          <div className={`relative overflow-hidden rounded-2xl bg-black ${landscape ? "aspect-video" : plat?.aspect === "1:1" ? "aspect-square" : "aspect-[9/16]"}`}>
            {src ? (
              <video src={src} controls autoPlay playsInline className="h-full w-full" />
            ) : v.renderStatus === "failed" ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
                <div className="text-4xl">⚠︎</div>
                {(v.error ?? "").startsWith("QUOTA:") || (v.error ?? "").includes("quota_exceeded") ? (
                  <>
                    <div className="font-semibold text-amber-200">Waiting for ElevenLabs credits</div>
                    <div className="text-xs text-amber-100/80">The voice account is empty. Top up at elevenlabs.io: this reel restarts by itself within 10 minutes of that.</div>
                  </>
                ) : (
                  <>
                    <div className="font-semibold text-red-300">{v.stage === "Cancelled" ? "Cancelled" : "Generation failed"}</div>
                    <div className="max-h-40 overflow-y-auto text-xs text-red-200/80">{v.error}</div>
                  </>
                )}
                <form action={retryAny.bind(null, v.id)}>
                  <button className="btn mt-2">Try again</button>
                </form>
                {shots.length > 0 && (
                  <form action={reopenStoryboard.bind(null, v.id)}>
                    <button className="btn-ghost text-xs">✎ Edit, then render</button>
                  </form>
                )}
              </div>
            ) : (
              <div className="relative flex h-full flex-col items-center justify-center gap-6 p-8">
                {style && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={style.preview} alt="" className="absolute inset-0 h-full w-full object-cover opacity-20 blur-md" />
                )}
                <div className="relative h-28 w-28">
                  <svg viewBox="0 0 36 36" className="h-28 w-28 -rotate-90">
                    <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="2.5" />
                    <circle cx="18" cy="18" r="15.5" fill="none" stroke="url(#g)" strokeWidth="2.5" strokeDasharray={`${pct} 100`} pathLength={100} strokeLinecap="round" />
                    <defs>
                      <linearGradient id="g"><stop offset="0" stopColor="#8b5cf6" /><stop offset="1" stopColor="#f97316" /></linearGradient>
                    </defs>
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center text-2xl font-bold">{pct}%</div>
                </div>
                <div className="relative w-full max-w-xs space-y-2">
                  {STEPS.map((s, i) => (
                    <div key={s} className={`flex items-center gap-3 text-sm ${i < stepIdx ? "text-zinc-400" : i === stepIdx ? "text-white" : "text-zinc-600"}`}>
                      <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] ${i < stepIdx ? "bg-emerald-500/80" : i === stepIdx ? "animate-pulse bg-violet-500" : "bg-white/10"}`}>{i < stepIdx ? "✓" : i + 1}</span>
                      {i === stepIdx ? v.stage : s}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          {src && v.igCaption && (
            <div className="mt-3 rounded-xl border border-white/10 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Instagram caption{v.durationS ? ` · ${Math.round(v.durationS)}s reel` : ""}</span>
                <CopyButton text={v.igCaption} />
              </div>
              <div className="max-h-40 overflow-y-auto whitespace-pre-wrap text-xs text-zinc-300">{v.igCaption}</div>
            </div>
          )}
          {busy && (
            <form action={cancelVideo.bind(null, v.id)}>
              <button className="btn-ghost mt-3 w-full rounded-xl border border-white/15 py-2.5 text-sm text-red-200">✕ Cancel this video</button>
            </form>
          )}
          {src && shots.length > 0 && (
            <form action={reopenStoryboard.bind(null, v.id)}>
              <button className="btn-ghost mt-3 w-full rounded-xl border border-white/15 py-2.5 text-sm">✎ {v.format === "jee" ? "Edit voice / text & re-render" : "Edit storyboard & re-render"}</button>
            </form>
          )}
          {src && (
            <a href={src} download={`${(v.caption || "video").replace(/[^\w-]+/g, "-")}.mp4`} className="btn mt-3 w-full">
              ↓ Download MP4
            </a>
          )}
        </div>

        <div className="space-y-6">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-300">{fmt ? `${fmt.name} · ` : ""}{style?.name} · {plat?.name} · {brief.lengthSec}s</div>
            <h1 className="mt-1 text-2xl font-bold">{v.caption || brief.hook}</h1>
            {v.scriptBy && <div className="mt-1 text-xs text-zinc-500">Directed by {v.scriptBy}</div>}
            {(() => {
              const c = costLine(v.costPaise, v.cost as VideoCost | null);
              return c ? (
                <div className="mt-2 inline-flex flex-wrap items-center gap-2 rounded-lg border border-emerald-400/20 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-100">
                  <span className="font-semibold">Cost to make: {c.total}</span>
                  <span className="text-emerald-300/80">({c.usd})</span>
                  <span className="text-emerald-200/70">· {c.parts.join(" · ")}{c.runs > 1 ? ` · ${c.runs} runs` : ""}</span>
                </div>
              ) : (
                <div className="mt-2 text-xs text-zinc-500">Cost to make: not recorded (made before cost tracking)</div>
              );
            })()}
          </div>
          <div className="card">
            <div className="label">Brief</div>
            <p className="text-sm text-zinc-300">{brief.hook}</p>
            {brief.message && <p className="mt-2 text-sm text-zinc-400">{brief.message}</p>}
            {brief.productUrl && <a href={brief.productUrl} target="_blank" className="mt-2 inline-block truncate text-xs text-violet-300">{brief.productUrl}</a>}
          </div>
          {shots.length > 0 && (
            <div className="card">
              <div className="label">Shots ({shots.length})</div>
              <ol className="divide-y divide-white/5">
                {shots.map((s, i) => (
                  <li key={i} className="flex gap-4 py-3">
                    <span className="w-6 shrink-0 text-xs text-zinc-500">{String(i + 1).padStart(2, "0")}</span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium">
                        {s.caption.top} <span className="text-amber-300">{s.caption.punch}</span>
                      </div>
                      <div className="text-xs text-zinc-500">{s.vo}</div>
                    </div>
                    <span className="ml-auto shrink-0 rounded-md bg-white/5 px-2 py-0.5 text-[11px] text-zinc-400">{!s.scene ? (s.overlays ?? []).map((o) => o.kind).join(" + ") || "3D" : s.scene.kind === "body" ? `inside: ${s.scene.organ}` : s.scene.kind === "product-hero" ? "product" : s.scene.kind === "toon" ? s.scene.set : s.scene.set ? `${s.scene.kind}: ${s.scene.set}` : s.scene.kind}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
