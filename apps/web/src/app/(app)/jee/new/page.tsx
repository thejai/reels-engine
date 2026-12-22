import generator from "@reels/generator2/generator.json";
import { NewReelForm } from "./NewReelForm";

export default function NewJeeReel() {
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6">
        <div className="flex items-center gap-3">
          <h1 className="text-3xl font-bold">{generator.name}</h1>
          <span className="rounded-md bg-emerald-500/15 px-2 py-1 text-xs font-semibold text-emerald-300">Recommended</span>
        </div>
        <p className="mt-2 max-w-2xl text-sm text-zinc-400">Paste a JEE question. It is solved twice, turned into one clear concept, and drawn in {generator.patterns.length} patterns. You pick a pattern, then the reel and its Instagram caption are made.</p>
      </div>
      <NewReelForm />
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
