"use client";
import { useState, useTransition } from "react";
import { approveStoryboard, redrawScene, regenerateStoryboard, type StoryShot } from "./actions";

const OPT = {
  backdrop: ["house-front", "house-front-day", "shrine", "village-night", "sunrise", "river-ghat", "moon-cloud", "temple-night", "sky"],
  action: ["none", "place-diya", "light-diya", "offer-bhog", "chant-mala", "sweep", "bathe", "aarti", "arghya", "deity-enter", "coins", "ring-bell", "tie-kalava"],
  deity: ["none", "hanuman", "shiva", "krishna", "ram", "ganesha", "lakshmi", "durga", "sai"],
  deityAt: ["cloud", "bubble", "arch", "moon"],
  devotee: ["none", "kneel", "pray-close", "meditate", "sleep", "wash", "offer", "walk"],
  devoteeLook: ["male", "female", "elder"],
  scroll: ["none", "hand", "fly", "two-hands"],
  camera: ["push", "pull", "drift", "close", "rise"],
} as const;

const LABEL: Record<string, string> = {
  "house-front": "House door (evening)", "house-front-day": "House door (day)", shrine: "Puja room / arch", "village-night": "Village at night", sunrise: "Sunrise",
  "river-ghat": "River ghat (dawn)", "moon-cloud": "Moon + clouds", "temple-night": "Temple at night", sky: "Night sky",
  "place-diya": "Places a diya at the door", "light-diya": "Lights a diya (close-up)", "offer-bhog": "Offers bhog", "chant-mala": "Mala, counts to 108", sweep: "Sweeps the house",
  bathe: "Takes a bath", aarti: "Aarti thali", arghya: "Water to the sun", "deity-enter": "Deity walks in (footprints)", coins: "Coins pour in (barkat)", "ring-bell": "Rings the bell", "tie-kalava": "Ties kalava",
  cloud: "on a cloud", bubble: "in a dream bubble", arch: "in the arch", moon: "against the moon", hand: "Save-reel scroll (hand)", fly: "Scroll flies away", "two-hands": "Scroll in two hands",
};

const secs = (s: StoryShot) => Math.max(1.2, (s.say || s.vo).split(/\s+/).filter(Boolean).length / 2.8);

type VoiceOpt = { id: string; name: string; note: string; mine: boolean; lang: string };

export function Storyboard({ id, format, initial, voices = [], voiceId: initialVoice = "" }: { id: string; format: string; initial: StoryShot[]; voices?: VoiceOpt[]; voiceId?: string }) {
  const [shots, setShots] = useState<StoryShot[]>(initial);
  const [voiceId, setVoiceId] = useState(initialVoice);
  const jee = format === "jee";
  const [busy, start] = useTransition();
  const [redrawing, setRedrawing] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const devotional = format === "devotional";
  const total = shots.reduce((a, s) => a + secs(s), 0);
  const upd = (i: number, patch: Partial<StoryShot>) => setShots((xs) => xs.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const updScene = (i: number, key: string, value: unknown) => setShots((xs) => xs.map((x, k) => (k === i ? { ...x, scene: { ...(x.scene ?? {}), [key]: value } } : x)));
  // JEE: edit the formula lines / banner text shown on screen
  const updOverlay = (i: number, j: number, patch: Record<string, unknown>) =>
    setShots((xs) => xs.map((x, k) => (k === i ? { ...x, overlays: (x.overlays ?? []).map((o, n) => (n === j ? { ...o, ...patch } : o)) } : x)));
  const remove = (i: number) => setShots((xs) => xs.filter((_, k) => k !== i));
  const addAfter = (i: number) => setShots((xs) => [...xs.slice(0, i + 1), { ...xs[i]!, vo: "", say: "", visual: "" }, ...xs.slice(i + 1)]);
  const redraw = async (i: number) => {
    const s = shots[i]!;
    if (!s.visual?.trim()) return setErr("Describe what should be on screen first.");
    setErr(null);
    setRedrawing(i);
    try {
      const scene = await redrawScene({ description: s.visual, vo: s.vo, format });
      upd(i, { scene });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setRedrawing(null);
    }
  };
  const Sel = ({ i, k, opts }: { i: number; k: string; opts: readonly string[] }) => (
    <select value={String(shots[i]!.scene?.[k] ?? opts[0])} onChange={(e) => updScene(i, k, e.target.value)} className="input !py-1.5 text-xs">
      {opts.map((o) => (
        <option key={o} value={o}>
          {LABEL[o] ?? o}
        </option>
      ))}
    </select>
  );

  return (
    <div className="space-y-4">
      <div className="panel flex items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-300">{jee ? "Edit & re-render" : "Storyboard · step 2 of 3"}</div>
          <div className="mt-1 text-sm text-zinc-300">
            Read every line and the scene that goes with it. Fix any wording (a mantra, a name) or how it should be <b>said</b>, change the scene, then approve.
          </div>
          <div className="mt-1 text-xs text-zinc-500">
            {shots.length} shots · about {Math.round(total)} s · a new picture every {(total / Math.max(1, shots.length)).toFixed(1)} s
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" disabled={busy} onClick={() => start(() => regenerateStoryboard(id))} className="btn-ghost rounded-xl border border-white/15 px-4 py-2.5 text-sm">
            ↻ Rewrite
          </button>
          <button type="button" disabled={busy} onClick={() => start(() => approveStoryboard(id, shots, voiceId || undefined))} className="btn px-5 py-2.5">
            {busy ? "Sending…" : "✓ Approve & render"}
          </button>
        </div>
      </div>
      {err && <div className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">{err}</div>}
      {voices.length > 0 && (
        <div className="panel">
          <label className="label">Narrator voice</label>
          <select value={voiceId} onChange={(e) => setVoiceId(e.target.value)} className="input max-w-md">
            <option value="">Keep the current voice</option>
            {voices.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} · {v.mine ? "your voice" : v.note || v.lang}
              </option>
            ))}
          </select>
          {jee && <p className="mt-2 text-xs text-zinc-500">Re-render keeps the same 3D scene; it re-records the voice with your edits and renders again (~10 min).</p>}
        </div>
      )}
      {shots.map((s, i) => (
        <div key={i} className="panel grid grid-cols-[36px_1fr_1fr] gap-4">
          <div className="pt-1 text-center text-sm font-bold text-zinc-500">
            {String(i + 1).padStart(2, "0")}
            <div className="mt-1 text-[10px] font-normal">{secs(s).toFixed(1)}s</div>
          </div>
          <div className="space-y-2">
            <label className="label">Voice-over / caption</label>
            <textarea value={s.vo} onChange={(e) => upd(i, { vo: e.target.value })} rows={2} className="input resize-none text-base" />
            <div className="grid grid-cols-[1fr_140px] gap-2">
              <input value={s.say ?? ""} onChange={(e) => upd(i, { say: e.target.value })} className="input text-xs" placeholder="Say it as… (only if the voice should pronounce it differently)" />
              <input value={s.caption.punch} onChange={(e) => upd(i, { caption: { ...s.caption, punch: e.target.value } })} className="input text-xs" placeholder="Key word" title="Word shown in saffron" />
            </div>
          </div>
          <div className="space-y-2">
            <label className="label">{jee ? "On screen" : "Scene"}</label>
            <div className={`flex gap-2 ${jee ? "hidden" : ""}`}>
              <textarea value={s.visual ?? ""} onChange={(e) => upd(i, { visual: e.target.value })} rows={2} className="input resize-none text-sm" placeholder="Describe what we should see, e.g. a woman places a ghee diya at the main door at dusk" />
              <button type="button" onClick={() => redraw(i)} disabled={redrawing !== null} className="btn-ghost shrink-0 rounded-xl border border-white/15 px-3 text-xs" title="Rebuild the scene from this description">
                {redrawing === i ? "…" : "Redraw"}
              </button>
            </div>
            {jee ? (
              <div className="space-y-2">
                {(s.overlays ?? []).map((o, j) =>
                  o.kind === "formula" ? (
                    <div key={j}>
                      <div className="text-[10px] uppercase tracking-wider text-zinc-500">Formula lines (LaTeX, one per line)</div>
                      <textarea value={(o.lines ?? []).join("\n")} onChange={(e) => updOverlay(i, j, { lines: e.target.value.split("\n") })} rows={Math.max(2, (o.lines ?? []).length)} className="input resize-none font-mono text-xs" />
                    </div>
                  ) : o.kind === "trap" || o.kind === "stat" ? (
                    <div key={j}>
                      <div className="text-[10px] uppercase tracking-wider text-zinc-500">{o.kind === "trap" ? "Trap banner" : "Hook banner"}</div>
                      <input value={o.text ?? ""} onChange={(e) => updOverlay(i, j, { text: e.target.value })} className="input text-xs" />
                    </div>
                  ) : (
                    <span key={j} className="mr-1 inline-block rounded bg-white/5 px-2 py-0.5 text-[11px] text-zinc-400">
                      {o.kind}
                      {o.kind === "timer" ? ` ${o.seconds ?? 5}s` : ""}
                    </span>
                  ),
                )}
              </div>
            ) : devotional && s.scene?.kind === "devotional" ? (
              <div className="grid grid-cols-3 gap-2">
                <Sel i={i} k="backdrop" opts={OPT.backdrop} />
                <Sel i={i} k="action" opts={OPT.action} />
                <Sel i={i} k="camera" opts={OPT.camera} />
                <Sel i={i} k="deity" opts={OPT.deity} />
                <Sel i={i} k="deityAt" opts={OPT.deityAt} />
                <Sel i={i} k="devotee" opts={OPT.devotee} />
                <Sel i={i} k="devoteeLook" opts={OPT.devoteeLook} />
                <Sel i={i} k="scroll" opts={OPT.scroll} />
              </div>
            ) : (
              <div className="text-xs text-zinc-500">
                {String(s.scene?.kind ?? "")}
                {s.scene?.set ? ` · ${String(s.scene.set)}` : ""}
                {s.scene?.action ? ` · ${String(s.scene.action)}` : ""}
              </div>
            )}
            <div className="flex gap-3 text-xs text-zinc-500">
              <button type="button" onClick={() => addAfter(i)} className="hover:text-white">+ line after</button>
              <button type="button" onClick={() => remove(i)} className="hover:text-red-300">delete</button>
            </div>
          </div>
        </div>
      ))}
      <div className="flex justify-end">
        <button type="button" disabled={busy} onClick={() => start(() => approveStoryboard(id, shots, voiceId || undefined))} className="btn px-6 py-3">
          {busy ? "Sending…" : "✓ Approve & render"}
        </button>
      </div>
    </div>
  );
}
