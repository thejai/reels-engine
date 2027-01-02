import { db, schema as t } from "@reels/db";
import { desc, eq } from "drizzle-orm";
import { retryFailedPapers, saveJeeSettings } from "../actions";

export const dynamic = "force-dynamic";

export default async function JeeSettings() {
  const [s] = await db.select().from(t.jeeSettings).where(eq(t.jeeSettings.id, 1));
  const papers = await db.select().from(t.jeePapers).orderBy(desc(t.jeePapers.year), t.jeePapers.slug).limit(400);
  const failed = papers.filter((p) => p.status === "failed").length;
  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[1fr_420px] gap-6">
      <section className="panel">
        <h1 className="mb-1 text-2xl font-bold">JEE Mains settings</h1>
        <p className="mb-5 text-sm text-zinc-500">Defaults for every series. A series can override the CTA.</p>
        <form action={saveJeeSettings} className="space-y-4 text-sm">
          <div>
            <label className="label">Account name (shown on every reel)</label>
            <input name="handle" defaultValue={s?.handle ?? "@crackjeemains.in"} className="input" />
          </div>
          <div>
            <label className="label">Ending CTA (spoken + on screen), one sentence on each line, up to 4</label>
            <textarea name="cta" rows={5} defaultValue={s?.cta ?? ""} className="input resize-none" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Comment keyword</label>
              <input name="ctaKeyword" defaultValue={s?.ctaKeyword ?? "LINK"} className="input" />
            </div>
            <div>
              <label className="label">Default min difficulty (1-10)</label>
              <input name="minDifficulty" type="number" min={1} max={10} defaultValue={s?.minDifficulty ?? 8} className="input" />
            </div>
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="enabled" defaultChecked={s?.enabled ?? true} className="accent-violet-500" /> Make series reels automatically every day
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="ingestEnabled" defaultChecked={s?.ingestEnabled ?? true} className="accent-violet-500" /> Keep reading and rating papers in the background
          </label>
          <button className="btn">Save</button>
        </form>
      </section>
      <section className="panel">
        <div className="mb-2 flex items-center justify-between">
          <div className="font-semibold">Papers ({papers.length})</div>
          {failed > 0 && (
            <form action={retryFailedPapers}>
              <button className="text-xs text-amber-300 hover:underline">Retry {failed} failed</button>
            </form>
          )}
        </div>
        <div className="max-h-[70vh] space-y-1 overflow-y-auto pr-1 text-xs">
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
  );
}
