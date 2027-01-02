import { currentAccount } from "@/lib/account";
import { fmtDate, fmtNum } from "@/lib/format";
import { postsWithMetrics } from "@/lib/queries";
import { FORMATS } from "@reels/ai/formats";

const GRAD: Record<string, string> = {
  "3d-cartoon-story": "from-orange-700 to-red-900",
  "infographic-explainer": "from-amber-200 to-rose-300",
  "flat-vector-science": "from-teal-800 to-slate-900",
  "pixel-cutaway-timelapse": "from-rose-400 to-amber-700",
};

export default async function Gallery() {
  const { account } = await currentAccount();
  if (!account) return null;
  const posts = await postsWithMetrics(account.id);
  return (
    <div className="space-y-6">
      <h1 className="h1">Gallery</h1>
      <div className="grid max-w-3xl grid-cols-3 gap-1">
        {posts.map((p) => (
          <a key={p.id} href={p.permalink ?? "#"} target="_blank" className={`group relative aspect-[9/16] overflow-hidden bg-gradient-to-br ${GRAD[p.format ?? ""] ?? "from-zinc-700 to-zinc-900"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={FORMATS.find((f) => f.id === p.format)?.preview} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70 transition group-hover:scale-105" />
            <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/70 to-transparent p-3 text-sm font-bold drop-shadow">{p.caption}</div>
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/50 p-2 text-xs">
              <span>▶ {fmtNum(p.m.views ?? 0)}</span>
              <span>{fmtDate(p.publishedAt)}</span>
            </div>
            <div className="absolute inset-0 hidden items-center justify-center bg-black/60 text-xs group-hover:flex">
              {p.format} · ♥ {fmtNum(p.m.likes ?? 0)} · ↗ {fmtNum(p.m.shares ?? 0)}
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
