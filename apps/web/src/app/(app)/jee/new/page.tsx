import generator from "@reels/generator2/generator.json";
import { SeriesProgress } from "@/components/jee/SeriesProgress";
import { seriesBoards } from "@/lib/jee";
import { NewReelForm } from "./NewReelForm";

export const dynamic = "force-dynamic";

export default async function NewJeeReel({ searchParams }: { searchParams: Promise<{ series?: string }> }) {
  const { series: wanted } = await searchParams;
  const boards = await seriesBoards();
  const first = boards.find((b) => b.id === wanted)?.id ?? "";
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6">
        <div className="flex items-center gap-3">
          <h1 className="text-3xl font-bold">{generator.name}</h1>
          <span className="rounded-md bg-emerald-500/15 px-2 py-1 text-xs font-semibold text-emerald-300">Recommended</span>
        </div>
        <p className="mt-2 max-w-2xl text-sm text-zinc-400">Paste a JEE question. It is solved twice, turned into one clear concept, and drawn in up to {generator.patterns.length} patterns. The concept decides how long the reel is. You pick a pattern, then the reel and its Instagram caption are made.</p>
      </div>
      <NewReelForm series={boards.map((b) => ({ id: b.id, name: b.name, nextFree: b.nextFree, totalDays: b.totalDays, progress: <SeriesProgress board={b} /> }))} initial={first} />
      <div className="mt-6 grid grid-cols-5 gap-3">
        {generator.patterns.map((p, i) => (
          <div key={p.id} className="card !p-4">
            <div className="text-sm font-semibold">
              {i + 1}. {p.name}
            </div>
            <div className="mt-1 text-xs text-zinc-400">{p.look}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
