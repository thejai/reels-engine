"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

type Props = {
  id: string;
  topic: string;
  format: string;
  status: string;
  stage: string | null;
  progress: number;
  error: string | null;
  scriptBy: string | null;
  src: string | null;
};

/** A reel tile: plays when done, shows a live progress loader while generating. */
export function ReelCard(p: Props) {
  const router = useRouter();
  const active = ["pending", "voicing", "rendering"].includes(p.status);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(t);
  }, [active, router]);
  const pct = Math.round(p.progress * 100);
  return (
    <div className="card space-y-2 p-3">
      {p.src ? (
        <video src={p.src} controls preload="metadata" playsInline className="aspect-[9/16] w-full rounded-xl bg-black" />
      ) : p.status === "failed" ? (
        <div className="flex aspect-[9/16] flex-col items-center justify-center gap-2 rounded-xl bg-red-950/40 p-4 text-center">
          <div className="text-3xl">⚠︎</div>
          <div className="text-sm font-semibold text-red-300">Generation failed</div>
          <div className="line-clamp-6 text-xs text-red-300/80" title={p.error ?? ""}>{p.error}</div>
        </div>
      ) : (
        <div className="relative flex aspect-[9/16] flex-col items-center justify-center gap-4 overflow-hidden rounded-xl bg-gradient-to-b from-zinc-800 to-zinc-900 p-4 text-center">
          <div className="absolute inset-0 animate-pulse bg-gradient-to-tr from-orange-500/5 via-transparent to-orange-500/10" />
          <div className="relative h-16 w-16">
            <svg viewBox="0 0 36 36" className="h-16 w-16 -rotate-90">
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="#3f3f46" strokeWidth="3" />
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="#f97316" strokeWidth="3" strokeDasharray={`${pct} 100`} pathLength={100} strokeLinecap="round" />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center text-sm font-bold">{pct}%</div>
          </div>
          <div className="relative text-sm font-medium text-zinc-200">{p.stage ?? "Queued"}</div>
          <div className="relative text-xs text-zinc-500">Generating your reel… this updates live</div>
        </div>
      )}
      <div className="text-sm font-semibold">{p.topic}</div>
      <div className="text-xs text-zinc-500">{p.format}</div>
      {p.scriptBy && <div className="truncate text-[11px] text-zinc-600" title={p.scriptBy}>script: {p.scriptBy}</div>}
    </div>
  );
}
