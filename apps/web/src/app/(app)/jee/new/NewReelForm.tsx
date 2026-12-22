"use client";
import { useState, useTransition, type ReactNode } from "react";
import { createGen2, readPhoto } from "./actions";

/** Phone photos are several MB: shrink to 1600 px so upload and reading stay quick. */
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  let q = 0.85;
  let url = c.toDataURL("image/jpeg", q);
  // server actions accept 1 MB
  while (url.length > 900_000 && q > 0.3) url = c.toDataURL("image/jpeg", (q -= 0.15));
  return url;
}

type SeriesChoice = { id: string; name: string; nextFree: number | null; totalDays: number; progress: ReactNode };

export function NewReelForm({ series, initial }: { series: SeriesChoice[]; initial: string }) {
  const [seriesId, setSeriesId] = useState(initial);
  const chosen = series.find((s) => s.id === seriesId);
  const [text, setText] = useState("");
  const [options, setOptions] = useState(["", "", "", ""]);
  const [answer, setAnswer] = useState("");
  const [subject, setSubject] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [reading, startRead] = useTransition();
  const [sending, startSend] = useTransition();

  const onPhoto = (f: File | undefined) => {
    if (!f) return;
    setErr(null);
    startRead(async () => {
      try {
        const r = await readPhoto(await shrink(f));
        if ("error" in r) return setErr(r.error);
        setText(r.text);
        setOptions([0, 1, 2, 3].map((i) => r.options[i] ?? ""));
        setAnswer(r.answer);
      } catch {
        setErr("Could not open this photo. Use a JPG or PNG.");
      }
    });
  };
  const send = () => {
    setErr(null);
    startSend(async () => {
      const r = await createGen2({ text, options, answer, subject, seriesId });
      if (r?.error) setErr(r.error);
    });
  };

  return (
    <div className="space-y-6">
    <section className="panel space-y-4">
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="label !mb-0" htmlFor="q">
            Question
          </label>
          <label className={`btn-ghost cursor-pointer text-xs ${reading ? "pointer-events-none opacity-60" : ""}`}>
            {reading ? "Reading the photo…" : "Read from a photo"}
            <input type="file" accept="image/*" className="sr-only" disabled={reading} onChange={(e) => (onPhoto(e.target.files?.[0]), (e.target.value = ""))} />
          </label>
        </div>
        <textarea id="q" value={text} onChange={(e) => setText(e.target.value)} rows={5} className="input resize-y text-base" placeholder="Paste the question here. Maths can be plain text or LaTeX between $ signs." />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {options.map((o, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-5 text-sm font-bold text-zinc-400">{"ABCD"[i]}</span>
            <input aria-label={`Option ${"ABCD"[i]}`} value={o} onChange={(e) => setOptions(options.map((x, k) => (k === i ? e.target.value : x)))} className="input" placeholder={i ? "" : "Leave all empty for a numerical question"} />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="a">
            Correct answer, if you know it
          </label>
          <input id="a" value={answer} onChange={(e) => setAnswer(e.target.value)} className="input" placeholder="B, or 2.5 (optional)" />
        </div>
        <div>
          <label className="label" htmlFor="s">
            Subject
          </label>
          <select id="s" value={subject} onChange={(e) => setSubject(e.target.value)} className="input">
            <option value="">Find it automatically</option>
            <option value="physics">Physics</option>
            <option value="chemistry">Chemistry</option>
            <option value="maths">Maths</option>
          </select>
        </div>
      </div>
      {series.length > 0 && (
        <div>
          <label className="label" htmlFor="sr">
            Add to a series
          </label>
          <select id="sr" value={seriesId} onChange={(e) => setSeriesId(e.target.value)} className="input">
            <option value="">No series, a single reel</option>
            {series.map((s) => (
              <option key={s.id} value={s.id} disabled={!s.nextFree}>
                {s.name} · {s.nextFree ? `Day ${s.nextFree} of ${s.totalDays}` : "full"}
              </option>
            ))}
          </select>
        </div>
      )}
      {err && (
        <div role="alert" className="text-sm text-red-300">
          {err}
        </div>
      )}
      <button type="button" className="btn px-6" disabled={sending || reading || text.trim().length < 10} onClick={send}>
        {sending ? "Sending…" : "Solve and show me the patterns"}
      </button>
    </section>
    {chosen?.progress}
    </div>
  );
}
