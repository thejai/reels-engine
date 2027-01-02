"use client";
import { useState, useTransition } from "react";
import { createSeries, ideateSeriesAction } from "../../actions";

const EXAMPLES = [
  "Crack JEE Mains in 30 days: every day the hardest question of one chapter",
  "Day N of solving the hardest Physics problem of JEE Main",
  "Maths ke 30 din: JEE Main ke sabse tricky maths sawaal, visually",
  "Chemistry traps: questions where toppers also make mistakes",
];
const COLORS = ["#8b5cf6", "#f97316", "#22c55e", "#3b82f6", "#ef4444", "#eab308"];
const today = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

export function NewSeriesForm() {
  const [brief, setBrief] = useState("");
  const [idea, setIdea] = useState<Record<string, unknown> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const v = (k: string, d = "") => String(idea?.[k] ?? d);
  return (
    <div className="space-y-5">
      <section className="panel space-y-3">
        <label className="label">Brief</label>
        <textarea value={brief} onChange={(e) => setBrief(e.target.value)} rows={3} className="input resize-none text-base" placeholder="e.g. Crack JEE Mains in 30 days: one very hard question a day, physics on odd days, maths on even days" />
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((x) => (
            <button key={x} type="button" onClick={() => setBrief(x)} className="chip text-left text-xs">
              {x}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={busy || brief.trim().length < 6}
          onClick={() =>
            start(async () => {
              setErr(null);
              try {
                setIdea((await ideateSeriesAction(brief)) as unknown as Record<string, unknown>);
              } catch (e) {
                setErr(e instanceof Error ? e.message : String(e));
              }
            })
          }
          className="btn"
        >
          {busy ? "Thinking…" : idea ? "↻ New idea" : "✦ Generate the idea"}
        </button>
        {err && <div className="text-sm text-red-300">{err}</div>}
      </section>

      {idea && (
        <form action={createSeries} className="panel grid grid-cols-2 gap-4 text-sm">
          <input type="hidden" name="brief" value={brief} />
          <div>
            <label className="label">Series name (dashboard)</label>
            <input name="name" defaultValue={v("name")} className="input" />
          </div>
          <div>
            <label className="label">On-screen title</label>
            <input name="title" defaultValue={v("title")} className="input" />
          </div>
          <div className="col-span-2">
            <label className="label">Main hook</label>
            <input name="hook" defaultValue={v("hook")} className="input" />
          </div>
          <div className="col-span-2">
            <label className="label">Hook lines (one per line, rotated day to day)</label>
            <textarea name="hooks" rows={5} defaultValue={((idea.hooks as string[]) ?? []).join("\n")} className="input resize-none" />
          </div>
          <label className="col-span-2 flex items-center gap-2">
            <input type="checkbox" name="dayCounter" defaultChecked={idea.dayCounter !== false} className="accent-violet-500" /> Open each reel with &quot;Day N of {String(idea.totalDays ?? 30)}&quot;
          </label>
          <div className="col-span-2">
            <label className="label">Angle</label>
            <textarea name="angle" rows={2} defaultValue={v("angle")} className="input resize-none" />
          </div>
          <div>
            <label className="label">Subject</label>
            <select name="subject" defaultValue={v("subject", "all")} className="input">
              <option value="all">All subjects</option>
              <option value="physics">Physics</option>
              <option value="chemistry">Chemistry</option>
              <option value="maths">Maths</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Days</label>
              <input name="totalDays" type="number" min={1} max={365} defaultValue={Number(idea.totalDays ?? 30)} className="input" />
            </div>
            <div>
              <label className="label">Min difficulty</label>
              <input name="minDifficulty" type="number" min={5} max={10} defaultValue={Number(idea.minDifficulty ?? 8)} className="input" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Start date</label>
              <input name="startDate" type="date" defaultValue={today()} className="input" />
            </div>
            <div>
              <label className="label">Daily time (IST)</label>
              <input name="dailyAt" type="time" defaultValue="06:00" className="input" />
            </div>
          </div>
          <div>
            <label className="label">Colour</label>
            <div className="flex gap-2">
              {COLORS.map((c, i) => (
                <label key={c} className="cursor-pointer">
                  <input type="radio" name="color" value={c} defaultChecked={i === 0} className="peer sr-only" />
                  <span className="block h-8 w-8 rounded-full ring-white peer-checked:ring-2" style={{ background: c }} />
                </label>
              ))}
            </div>
          </div>
          <div className="col-span-2">
            <label className="label">Hashtags</label>
            <input name="hashtags" defaultValue={((idea.hashtags as string[]) ?? []).join(" ")} className="input" />
          </div>
          <div className="col-span-2">
            <label className="label">Caption style</label>
            <input name="captionStyle" defaultValue={v("captionStyle")} className="input" />
          </div>
          <div className="col-span-2">
            <label className="label">Day themes (one per line, optional)</label>
            <textarea name="dayThemes" rows={4} defaultValue={((idea.dayThemes as string[]) ?? []).join("\n")} className="input resize-none" />
          </div>
          <div className="col-span-2">
            <label className="label">CTA for this series (optional, otherwise the default)</label>
            <input name="cta" className="input" placeholder="Comment LINK करो, पूरा mock paper भेजेंगे" />
          </div>
          <div className="col-span-2 flex justify-end">
            <button className="btn px-6">Create series</button>
          </div>
        </form>
      )}
    </div>
  );
}
