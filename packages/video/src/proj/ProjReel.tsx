/**
 * Projectile reels (30° vs 60°, same speed): four formats on one 3D world.
 *   bet    – "kaun zyada door?" countdown, both land on the same spot, then the JEE question
 *   trap   – "60 is double 30, so double height?" the 1:2 trap, then why it is 1:3
 *   trick  – the question with a live 5-second timer, then the topper shortcut (tan²θ) + bonus
 *   bucket – 30° drops into a bucket; at which other angle does it also go in? then the question
 * Timing comes from timeline.json (voice lines + physics event times), built by scripts/proj_audio.py.
 */
import { ThreeCanvas } from "@remotion/three";
import katex from "katex";
import "katex/dist/katex.min.css";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig, type CalculateMetadataFunction } from "remotion";
import { loadFonts } from "../lib/fonts";
import { CAMS, cameraAt, type Cam } from "./cams";
import { BALL, flightTime, SHOW, type BallId } from "./physics";
import { World, type SceneState } from "./Scene";

loadFonts();

export type ProjTimeline = {
  id: string;
  fps: number;
  frames: number;
  total: number;
  lines: { start: number; end: number; cap: string }[];
  ev: Record<string, number>;
};
export type Variant = "fail" | "topper" | "trap" | "bucket";
export type ProjReelProps = { variant: Variant; timeline: ProjTimeline };

export const calculateProjMetadata: CalculateMetadataFunction<ProjReelProps> = ({ props }) => ({ durationInFrames: props.timeline.frames, fps: props.timeline.fps });

const QUESTION = {
  tag: "JEE MAIN 2023 · 31 JAN · SHIFT 2",
  text: "Two bodies are projected from ground with the <b>same speed</b> $40\\ \\mathrm{m\\,s^{-1}}$ at two different angles. They have the <b>same range</b>. If one is projected at $60^\\circ$, the <b>sum of the maximum heights</b> is ____ m. $(g = 10\\ \\mathrm{m\\,s^{-2}})$",
  answer: "80 m",
};

// ------------------------------------------------------------------ helpers
const cl = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ramp = (t: number, a: number | undefined, d = 0.35) => (a === undefined ? 0 : cl((t - a) / d));
/** 0 → 1 with a little overshoot: pop-in */
const pop = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2));
const win = (t: number, a: number | undefined, b: number | undefined, fin = 0.3, fout = 0.25) =>
  a === undefined ? 0 : Math.min(cl((t - a) / fin), b === undefined ? 1 : cl((b - t) / fout));

function math(s: string): string {
  return s
    .split(/(\$[^$]+\$)/g)
    .map((p) => (p.startsWith("$") && p.length > 2 ? katex.renderToString(p.slice(1, -1), { throwOnError: false, output: "html" }) : p))
    .join("");
}

type UI = {
  headline?: { small?: string; main: string; sub?: string; k: number };
  question?: { k: number; answer: number; compact?: boolean };
  formula?: { lines: string[]; k: number; color?: string; top?: boolean };
  stamp?: { text: string; color: string; k: number; strike?: number; under?: string; low?: boolean; high?: boolean };
  watches?: { a: number; b: number; k: number };
  count?: { n: number; k: number };
  timer?: { left: number; k: number; total?: number };
  chips?: { items: string[]; k: number; pick?: number };
  big?: { text: string; k: number; color: string };
  cta?: number;
  flash?: number;
};

type Dir = (t: number, tl: ProjTimeline) => { scene: SceneState; ui: UI };

const idle = (): Omit<SceneState, "camera"> => ({
  balls: { a: { tau: 0, trail: 0 }, b: { tau: 0, trail: 0 } },
  landed: { a: null, b: null },
  pillars: { a: 0, b: 0 },
  arrows: { a: 0, b: 0 },
  angleArcs: 1,
  bucket: false,
  target: 0,
});

/** both balls flying from `launch` (seconds of reel time); returns ball + burst state */
function fly(st: Omit<SceneState, "camera">, t: number, la: number | undefined, lb: number | undefined, stopwatch = false) {
  for (const [id, l] of [["a", la], ["b", lb]] as [BallId, number | undefined][]) {
    if (l === undefined || t < l) continue;
    const tau = t - l;
    st.balls[id] = { tau, trail: 1, stopwatch };
    const T = flightTime(BALL[id].deg);
    st.landed[id] = tau >= T ? tau - T : null;
  }
}
const flashAt = (t: number, ...at: (number | undefined)[]) => Math.max(0, ...at.map((a) => (a === undefined || t < a ? 0 : Math.max(0, 1 - (t - a) / 0.25))));

// ------------------------------------------------------------------ the four directors
const reveal = (t: number, at: number | undefined) => (at === undefined ? 0 : cl((t - at) / 0.35));
const TAG = "JEE MAIN 2023 · PYQ";

const DIRECTORS: Record<Variant, Dir> = {
  // "4 marks gaye": hook → question → 3 s timer → "doosra angle diya hi nahi" → reveal 30° → same spot → heights → 80 m
  fail: (t, tl) => {
    const e = tl.ev, L = tl.lines;
    const st = idle();
    fly(st, t, e.launch, e.launch);
    st.show = { a: reveal(t, L[4]!.start + 0.6), b: 1 };
    st.target = ramp(t, e.landA, 0.4);
    st.pillars = { a: ramp(t, e.pillarA, 1.0), b: ramp(t, e.pillarB, 1.4) };
    const camera = cameraAt(t, [
      [0, CAMS.close],
      [L[4]!.start + 0.3, (s: number): Cam => ({ pos: [3.6 - 0.1 * s, 2.0, 8.4], look: [1.4, 1.4, 0], fov: 44 })],
      [e.launch! - 0.3, CAMS.wide],
      [e.landA! - 0.6, CAMS.target],
      [e.pillarB! - 0.3, CAMS.towers],
      [e.cta!, CAMS.orbit],
    ]);
    const timerAt = e.timer3;
    const ui: UI = {
      headline: t < e.question! ? { small: "JEE MAIN 2023 · 31 JAN", main: "4 MARKS <r>GAYE?</r>", k: win(t, 0.02, e.question! - 0.05, 0.15) } : undefined,
      question: win(t, e.question, L[4]!.start) > 0 ? { k: win(t, e.question, L[4]!.start), answer: 0 } : win(t, e.answer! - 0.2, e.cta) > 0 ? { k: win(t, e.answer! - 0.2, e.cta), answer: ramp(t, e.answer, 0.3), compact: true } : undefined,
      timer: timerAt !== undefined && t >= timerAt && t < timerAt + 3.5 ? { left: Math.max(0, 3 - (t - timerAt)), total: 3, k: win(t, timerAt, timerAt + 3.5) } : undefined,
      stamp: win(t, e.stampQ, L[4]!.start + 0.4) > 0 ? { text: "θ₂ = ?", color: "#fb923c", k: ramp(t, e.stampQ, 0.3), under: "Doosra angle diya hi nahi!", low: true } : win(t, e.landB, L[6]!.start) > 0 ? { text: "SAME SPOT", color: "#facc15", k: ramp(t, e.landB, 0.3), under: `${(34.64 * SHOW.len).toFixed(1)} m · dono`, high: true } : undefined,
      formula: win(t, L[4]!.start + 0.2, e.launch! + 0.6) > 0 ? { lines: ["same $u$, same $R$", "$\\theta_1 + \\theta_2 = 90^\\circ \\Rightarrow \\theta_2 = 30^\\circ$"], k: win(t, L[4]!.start + 0.2, e.launch! + 0.6), top: true, color: "#22d3ee" } : win(t, e.pillarB, e.answer! - 0.2) > 0 ? { lines: ["$H = \\dfrac{u^2 \\sin^2\\theta}{2g}$", "$H_{60} = 60\\ \\mathrm{m},\\ H_{30} = 20\\ \\mathrm{m}$"], k: win(t, e.pillarB, e.answer! - 0.2), top: true } : undefined,
      big: win(t, e.answer, e.cta) > 0 ? { text: "80 m", k: ramp(t, e.answer, 0.35), color: "#4ade80" } : undefined,
      cta: ramp(t, e.cta, 0.4),
      flash: flashAt(t, e.landA, e.landB),
    };
    return { scene: { ...st, camera }, ui };
  },

  // topper: hook → question → 5 s timer → trick (angles add to 90) → heights (1/3) → 80 m
  topper: (t, tl) => {
    const e = tl.ev, L = tl.lines;
    const st = idle();
    fly(st, t, e.launch, e.launch);
    st.show = { a: reveal(t, L[3]!.start + 0.2), b: 1 };
    st.target = ramp(t, e.landA, 0.4);
    st.pillars = { a: ramp(t, e.pillars! + 1.6, 1.0), b: ramp(t, e.pillars, 1.3) };
    const camera = cameraAt(t, [
      [0, CAMS.close],
      [e.launch! - 0.3, CAMS.wide],
      [e.landA! - 0.6, CAMS.target],
      [e.pillars! - 0.3, CAMS.towers],
      [e.cta!, CAMS.orbit],
    ]);
    const tm = e.timer5;
    const ui: UI = {
      headline: t < e.question! ? { small: "TOPPERS: 40 SEC", main: "<y>TRICK</y> DEKHO", k: win(t, 0.02, e.question! - 0.05, 0.15) } : undefined,
      question: win(t, e.question, L[3]!.start) > 0 ? { k: win(t, e.question, L[3]!.start), answer: 0 } : win(t, e.answer! - 0.2, e.cta) > 0 ? { k: win(t, e.answer! - 0.2, e.cta), answer: ramp(t, e.answer, 0.3), compact: true } : undefined,
      timer: tm !== undefined && t >= tm && t < tm + 5.5 ? { left: Math.max(0, 5 - (t - tm)), total: 5, k: win(t, tm, tm + 5.5) } : undefined,
      big: win(t, tm! + 5, L[3]!.start + 0.2) > 0 ? { text: "TIME UP!", k: ramp(t, tm! + 5, 0.25), color: "#f87171" } : win(t, e.answer, e.cta) > 0 ? { text: "80 m", k: ramp(t, e.answer, 0.35), color: "#4ade80" } : undefined,
      formula: win(t, L[3]!.start + 0.2, e.pillars) > 0 ? { lines: ["same $u$ + same $R$", "$\\Rightarrow \\theta_1 + \\theta_2 = 90^\\circ \\Rightarrow 30^\\circ$"], k: win(t, L[3]!.start + 0.2, e.pillars), top: true, color: "#facc15" } : win(t, e.pillars, e.answer! - 0.2) > 0 ? { lines: ["$H \\propto \\sin^2\\theta$", "$H_{30} = \\tfrac13 H_{60} = 20\\ \\mathrm{m}$"], k: win(t, e.pillars, e.answer! - 0.2), top: true } : undefined,
      stamp: win(t, e.landB, e.pillars) > 0 ? { text: "SAME SPOT", color: "#facc15", k: ramp(t, e.landB, 0.3) } : undefined,
      cta: ramp(t, e.cta, 0.4),
      flash: flashAt(t, e.landA, e.landB),
    };
    return { scene: { ...st, camera }, ui };
  },

  // trap: "1 angle diya, 2 chahiye" → question → "120 m? galat" → reveal 30° → same spot → heights → 80 m
  trap: (t, tl) => {
    const e = tl.ev, L = tl.lines;
    const st = idle();
    fly(st, t, e.launch, e.launch);
    st.show = { a: reveal(t, L[3]!.start + 0.5), b: 1 };
    st.target = ramp(t, e.landA, 0.4);
    st.pillars = { a: ramp(t, e.pillarA, 1.0), b: ramp(t, e.pillarB, 1.2) };
    const camera = cameraAt(t, [
      [0, CAMS.close],
      [L[3]!.start + 0.3, (s: number): Cam => ({ pos: [3.6 - 0.1 * s, 2.0, 8.4], look: [1.4, 1.4, 0], fov: 44 })],
      [e.launch! - 0.3, CAMS.wide],
      [e.landA! - 0.6, CAMS.target],
      [e.pillarB! - 0.3, CAMS.towers],
      [e.cta!, CAMS.orbit],
    ]);
    const ui: UI = {
      headline: t < e.question! ? { small: TAG, main: "1 ANGLE… <o>2</o> CHAHIYE", k: win(t, 0.02, e.question! - 0.05, 0.15) } : undefined,
      question: win(t, e.question, L[3]!.start) > 0 ? { k: win(t, e.question, L[3]!.start), answer: 0 } : win(t, e.answer! - 0.2, e.cta) > 0 ? { k: win(t, e.answer! - 0.2, e.cta), answer: ramp(t, e.answer, 0.3), compact: true } : undefined,
      stamp: win(t, e.stamp120, L[3]!.start + 0.2) > 0 ? { text: "120 m ✗", color: "#f87171", k: ramp(t, e.stamp120, 0.3), under: "60° ki height × 2 = GALAT", low: true } : win(t, e.landB, L[5]!.start) > 0 ? { text: "SAME SPOT", color: "#facc15", k: ramp(t, e.landB, 0.3), high: true } : undefined,
      formula: win(t, L[3]!.start + 0.2, e.launch! + 0.6) > 0 ? { lines: ["$\\theta_1 + \\theta_2 = 90^\\circ \\Rightarrow \\theta_2 = 30^\\circ$"], k: win(t, L[3]!.start + 0.2, e.launch! + 0.6), top: true, color: "#22d3ee" } : win(t, e.pillarB, e.answer! - 0.2) > 0 ? { lines: ["$H_{60} = 60\\ \\mathrm{m}$", "$H_{30} = 20\\ \\mathrm{m}$"], k: win(t, e.pillarB, e.answer! - 0.2), top: true } : undefined,
      big: win(t, e.answer, e.cta) > 0 ? { text: "80 m", k: ramp(t, e.answer, 0.35), color: "#4ade80" } : undefined,
      cta: ramp(t, e.cta, 0.4),
      flash: flashAt(t, e.landA, e.landB, e.stamp120),
    };
    return { scene: { ...st, camera }, ui };
  },

  // bucket: hook → question → 60° into the bucket → "kis aur angle pe?" → 30° also in → heights → 80 m
  bucket: (t, tl) => {
    const e = tl.ev, L = tl.lines;
    const st = idle();
    st.bucket = true;
    fly(st, t, e.launchA, e.launchB);
    st.show = { a: e.launchA === undefined ? 0 : reveal(t, e.launchA - 0.45), b: 1 };
    st.pillars = { a: ramp(t, e.pillars! + 1.2, 1.0), b: ramp(t, e.pillars, 1.3) };
    const camera = cameraAt(t, [
      [0, CAMS.close],
      [e.launchB! - 0.2, CAMS.wide],
      [e.landB! - 0.7, CAMS.target],
      [e.guess! - 0.2, (s: number): Cam => ({ pos: [-6 + 0.2 * s, 3.4, 8.5], look: [8, 3.4, 0], fov: 50 })],
      [e.launchA! - 0.2, CAMS.wide],
      [e.landA! - 0.5, CAMS.target],
      [e.pillars! - 0.3, CAMS.towers],
      [e.cta!, CAMS.orbit],
    ]);
    const ui: UI = {
      headline: t < e.question! ? { small: TAG, main: "EK <y>BUCKET</y> SE", k: win(t, 0.02, e.question! - 0.05, 0.15) } : undefined,
      question: win(t, e.question, e.launchB! + 0.2) > 0 ? { k: win(t, e.question, e.launchB! + 0.2), answer: 0 } : win(t, e.answer! - 0.2, e.cta) > 0 ? { k: win(t, e.answer! - 0.2, e.cta), answer: ramp(t, e.answer, 0.3), compact: true } : undefined,
      stamp: win(t, e.landB, e.guess) > 0 ? { text: "ANDAR!", color: "#4ade80", high: true, k: ramp(t, e.landB, 0.25), under: "60° pe" } : win(t, e.landA, e.pillars) > 0 ? { text: "PHIR SE ANDAR!", color: "#4ade80", high: true, k: ramp(t, e.landA, 0.25), under: "30° + 60° = 90° · same range" } : undefined,
      chips: win(t, e.guess, e.launchA! - 0.3) > 0 ? { items: ["30°?", "45°?", "75°?"], k: win(t, e.guess, e.launchA! - 0.3) } : win(t, e.launchA! - 0.3, e.landA) > 0 ? { items: ["30°", "45°?", "75°?"], k: win(t, e.launchA! - 0.3, e.landA), pick: 0 } : undefined,
      formula: win(t, e.pillars, e.answer! - 0.2) > 0 ? { lines: ["$H_{60} = 60\\ \\mathrm{m},\\ H_{30} = 20\\ \\mathrm{m}$"], k: win(t, e.pillars, e.answer! - 0.2), top: true } : undefined,
      big: win(t, e.answer, e.cta) > 0 ? { text: "80 m", k: ramp(t, e.answer, 0.35), color: "#4ade80" } : undefined,
      cta: ramp(t, e.cta, 0.4),
      flash: flashAt(t, e.landA, e.landB),
    };
    return { scene: { ...st, camera }, ui };
  },
};

// ------------------------------------------------------------------ 2D layer
const C = { c: "#22d3ee", o: "#fb923c", y: "#facc15", r: "#f87171", g: "#4ade80" };
/** <c>..</c> cyan, <o> orange, <y> yellow, <r> red */
const rich = (s: string) => s.replace(/<([coyrg])>(.*?)<\/\1>/g, (_m, k: keyof typeof C, v: string) => `<span style="color:${C[k]}">${v}</span>`);

const Headline: React.FC<{ h: NonNullable<UI["headline"]> }> = ({ h }) => {
  const k = pop(h.k);
  return (
    <div style={{ position: "absolute", top: 150, left: 0, right: 0, textAlign: "center", opacity: cl(h.k * 2), transform: `scale(${0.7 + 0.3 * k})` }}>
      {h.small && (
        <div style={{ display: "inline-block", padding: "12px 30px", borderRadius: 999, background: "rgba(255,255,255,0.14)", border: "2px solid rgba(255,255,255,0.35)", fontFamily: "Inter", fontWeight: 800, fontSize: 38, letterSpacing: 4, color: "#fff" }}>{h.small}</div>
      )}
      <div style={{ fontFamily: "Anton", fontSize: 168, lineHeight: 1.05, color: "#fff", marginTop: 18, textShadow: "0 8px 30px rgba(0,0,0,0.75), 0 0 2px #000" }} dangerouslySetInnerHTML={{ __html: rich(h.main) }} />
      {h.sub && <div style={{ fontFamily: "Inter", fontWeight: 900, fontSize: 64, color: "#fff", marginTop: 10, textShadow: "0 6px 24px rgba(0,0,0,0.8)" }} dangerouslySetInnerHTML={{ __html: rich(h.sub) }} />}
    </div>
  );
};

const QuestionCard: React.FC<{ q: NonNullable<UI["question"]> }> = ({ q }) => {
  const k = pop(q.k);
  const compact = q.compact;
  return (
    <div style={{ position: "absolute", top: compact ? 120 : 210, left: 50, right: 50, opacity: cl(q.k * 1.6), transform: `translateY(${(1 - k) * -40}px) scale(${0.92 + 0.08 * k})`, transformOrigin: "top center" }}>
      <div style={{ background: "rgba(8,12,28,0.86)", border: "2px solid rgba(255,255,255,0.18)", borderRadius: 34, padding: compact ? "26px 34px" : "34px 40px", boxShadow: "0 20px 60px rgba(0,0,0,0.5)" }}>
        <div style={{ display: "flex", gap: 14, alignItems: "center", marginBottom: 16 }}>
          <span style={{ background: "#facc15", color: "#111", fontFamily: "Inter", fontWeight: 900, fontSize: 28, padding: "6px 16px", borderRadius: 10, letterSpacing: 1 }}>{QUESTION.tag}</span>
        </div>
        <div style={{ fontFamily: "Inter", fontWeight: 600, fontSize: compact ? 36 : 44, lineHeight: 1.35, color: "#e8ecf6" }} dangerouslySetInnerHTML={{ __html: math(QUESTION.text) }} />
        <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 22 }}>
          <span style={{ fontFamily: "Inter", fontWeight: 800, fontSize: compact ? 34 : 40, color: "#cbd5e1" }}>Answer =</span>
          <span style={{ minWidth: 260, textAlign: "center", padding: "10px 26px", borderRadius: 18, fontFamily: "Anton", fontSize: compact ? 56 : 64, color: q.answer > 0 ? "#fff" : "rgba(255,255,255,0.5)", background: q.answer > 0 ? `rgba(34,197,94,${0.3 + 0.6 * q.answer})` : "rgba(255,255,255,0.07)", border: q.answer > 0 ? "3px solid #4ade80" : "3px dashed rgba(255,255,255,0.35)", transform: `scale(${1 + 0.08 * Math.sin(Math.PI * Math.min(1, q.answer))})` }}>
            {q.answer > 0 ? `✓ ${QUESTION.answer}` : "? m"}
          </span>
        </div>
      </div>
    </div>
  );
};

const Formula: React.FC<{ f: NonNullable<UI["formula"]> }> = ({ f }) => {
  const k = pop(f.k);
  return (
    <div style={{ position: "absolute", top: f.top ? 150 : 990, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: cl(f.k * 1.8), transform: `translateY(${(1 - k) * 40}px) scale(${0.85 + 0.15 * k})` }}>
      <div style={{ background: "rgba(8,12,28,0.84)", border: `3px solid ${f.color ?? "rgba(255,255,255,0.3)"}`, borderRadius: 30, padding: "20px 40px", textAlign: "center", boxShadow: "0 18px 50px rgba(0,0,0,0.5)" }}>
        {f.lines.map((l, i) => (
          <div key={i} style={{ fontSize: 58, color: "#fff", fontFamily: "Inter", fontWeight: 800, lineHeight: 1.45, opacity: cl(f.k * 2 - i * 0.6) }} dangerouslySetInnerHTML={{ __html: math(l) }} />
        ))}
      </div>
    </div>
  );
};

const Stamp: React.FC<{ s: NonNullable<UI["stamp"]> }> = ({ s }) => {
  const k = pop(s.k);
  return (
    <div style={{ position: "absolute", top: s.low ? 1020 : s.high ? 330 : 760, left: 0, right: 0, textAlign: "center", opacity: cl(s.k * 3) }}>
      <div style={{ display: "inline-block", transform: `rotate(-6deg) scale(${1.8 - 0.8 * k})`, border: `10px solid ${s.color}`, borderRadius: 28, padding: "6px 40px", background: "rgba(5,8,18,0.55)" }}>
        <div style={{ fontFamily: "Anton", fontSize: 150, color: s.color, lineHeight: 1.1, textShadow: "0 6px 30px rgba(0,0,0,0.6)" }}>{s.text}</div>
      </div>
      {s.under && <div style={{ marginTop: 26, fontFamily: "Inter", fontWeight: 900, fontSize: 48, color: "#fff", textShadow: "0 4px 20px rgba(0,0,0,0.9)" }}>{s.under}</div>}
    </div>
  );
};

const Big: React.FC<{ b: NonNullable<UI["big"]> }> = ({ b }) => {
  const k = pop(b.k);
  return (
    <div style={{ position: "absolute", top: 1180, left: 0, right: 0, textAlign: "center", opacity: cl(b.k * 2.5), transform: `scale(${0.4 + 0.6 * k})` }}>
      <span style={{ display: "inline-block", padding: "0 56px", borderRadius: 40, background: "rgba(6,10,22,0.82)", border: `5px solid ${b.color}`, fontFamily: "Anton", fontSize: 210, lineHeight: 1.15, color: b.color, textShadow: `0 0 40px ${b.color}66`, boxShadow: `0 0 60px ${b.color}55, 0 20px 50px rgba(0,0,0,0.6)` }}>{b.text}</span>
    </div>
  );
};

const Countdown: React.FC<{ c: NonNullable<UI["count"]> }> = ({ c }) => (
  <div style={{ position: "absolute", top: 520, left: 0, right: 0, textAlign: "center" }}>
    <span style={{ display: "inline-block", fontFamily: "Anton", fontSize: 420, color: "#fff", opacity: 1 - c.k * 0.6, transform: `scale(${1.4 - 0.5 * c.k})`, textShadow: "0 0 60px rgba(250,204,21,0.8), 0 12px 40px rgba(0,0,0,0.8)" }}>{c.n}</span>
  </div>
);

const Timer: React.FC<{ t: NonNullable<UI["timer"]> }> = ({ t }) => {
  const R = 130, P = 2 * Math.PI * R;
  const frac = t.left / (t.total ?? 5);
  const col = t.left > 2 ? "#facc15" : "#f87171";
  return (
    <div style={{ position: "absolute", top: 1010, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: cl(t.k * 2) }}>
      <div style={{ position: "relative", width: 320, height: 320 }}>
        <svg width={320} height={320} style={{ position: "absolute", inset: 0 }}>
          <circle cx={160} cy={160} r={R} fill="rgba(8,12,28,0.85)" stroke="rgba(255,255,255,0.15)" strokeWidth={22} />
          <circle cx={160} cy={160} r={R} fill="none" stroke={col} strokeWidth={22} strokeLinecap="round" strokeDasharray={P} strokeDashoffset={P * (1 - frac)} transform="rotate(-90 160 160)" />
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Anton", fontSize: 170, color: "#fff" }}>{Math.ceil(t.left)}</div>
      </div>
    </div>
  );
};

const Chips: React.FC<{ c: NonNullable<UI["chips"]> }> = ({ c }) => (
  <div style={{ position: "absolute", top: 880, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 30, opacity: cl(c.k * 2) }}>
    {c.items.map((s, i) => {
      const picked = c.pick === i;
      const dim = c.pick !== undefined && !picked;
      return (
        <div key={i} style={{ fontFamily: "Anton", fontSize: 92, padding: "10px 34px", borderRadius: 26, color: picked ? "#111" : "#fff", background: picked ? "#fb923c" : "rgba(8,12,28,0.8)", border: `4px solid ${picked ? "#fff" : "rgba(255,255,255,0.35)"}`, opacity: dim ? 0.3 : 1, transform: `translateY(${(1 - pop(cl(c.k * 1.5 - i * 0.15))) * 60}px) scale(${picked ? 1.12 : 1})` }}>
          {s}
        </div>
      );
    })}
  </div>
);

const Watches: React.FC<{ w: NonNullable<UI["watches"]> }> = ({ w }) => (
  <div style={{ position: "absolute", top: 1010, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 34, opacity: cl(w.k * 2) }}>
    {(["a", "b"] as BallId[]).map((id) => {
      const v = w[id];
      const done = v >= flightTime(BALL[id].deg) - 1e-6;
      return (
        <div key={id} style={{ width: 400, padding: "18px 0 22px", borderRadius: 30, textAlign: "center", background: "rgba(8,12,28,0.88)", border: `4px solid ${BALL[id].color}`, boxShadow: done ? `0 0 40px ${BALL[id].color}` : undefined }}>
          <div style={{ fontFamily: "Inter", fontWeight: 900, fontSize: 40, color: BALL[id].color }}>⏱ {BALL[id].label}</div>
          <div style={{ fontFamily: "Anton", fontSize: 120, color: "#fff", lineHeight: 1.1 }}>{v.toFixed(2)}s</div>
        </div>
      );
    })}
  </div>
);

/** subtitles: the whole line, the word being said lights up yellow */
const Caption: React.FC<{ tl: ProjTimeline; t: number }> = ({ tl, t }) => {
  const line = tl.lines.find((l) => t >= l.start - 0.05 && t <= l.end + 0.25);
  if (!line) return null;
  const words = line.cap.split(/\s+/);
  const total = words.reduce((s, w) => s + w.length + 1, 0);
  const prog = cl((t - line.start) / Math.max(0.3, line.end - line.start));
  let acc = 0;
  const k = cl((t - line.start + 0.05) / 0.15);
  return (
    <div style={{ position: "absolute", top: 1450, left: 60, right: 60, textAlign: "center", opacity: k, transform: `translateY(${(1 - k) * 18}px)` }}>
      <div style={{ display: "inline", fontFamily: "Inter", fontWeight: 900, fontSize: 66, lineHeight: 1.3, color: "#fff", textShadow: "0 4px 0 #000, 0 0 18px rgba(0,0,0,0.9), 3px 3px 0 #000, -3px -3px 0 #000, 3px -3px 0 #000, -3px 3px 0 #000" }}>
        {words.map((w, i) => {
          const a = acc / total;
          acc += w.length + 1;
          const on = prog >= a;
          const now = on && prog < acc / total;
          return (
            <span key={i} style={{ color: now ? "#facc15" : on ? "#ffffff" : "rgba(255,255,255,0.55)", display: "inline-block", transform: now ? "scale(1.08)" : undefined, margin: "0 10px" }}>
              {w}
            </span>
          );
        })}
      </div>
    </div>
  );
};

const Cta: React.FC<{ k: number }> = ({ k }) => {
  if (k <= 0) return null;
  const p = pop(k);
  return (
    <div style={{ position: "absolute", left: 60, right: 60, top: 820, opacity: cl(k * 2), transform: `translateY(${(1 - p) * 80}px)` }}>
      <div style={{ background: "rgba(8,12,28,0.9)", border: "3px solid rgba(250,204,21,0.8)", borderRadius: 40, padding: "40px 40px 46px", textAlign: "center", boxShadow: "0 30px 80px rgba(0,0,0,0.6)" }}>
        <div style={{ fontFamily: "Inter", fontWeight: 800, fontSize: 40, color: "#cbd5e1", letterSpacing: 2 }}>ROZ EK PYQ · 3D MEIN</div>
        <div style={{ fontFamily: "Anton", fontSize: 128, color: "#fff", lineHeight: 1.15, marginTop: 10 }}>
          Comment <span style={{ color: "#facc15" }}>"LINK"</span>
        </div>
        <div style={{ fontFamily: "Inter", fontWeight: 800, fontSize: 44, color: "#fff", marginTop: 8 }}>Full mock paper DM mein 📩</div>
        <div style={{ display: "inline-block", marginTop: 26, padding: "16px 40px", borderRadius: 999, background: "#facc15", color: "#111", fontFamily: "Inter", fontWeight: 900, fontSize: 46 }}>+ Follow @crackjeemains.in</div>
      </div>
    </div>
  );
};

export const ProjReel: React.FC<ProjReelProps> = ({ variant, timeline }) => {
  const frame = useCurrentFrame();
  const { width, height, fps, durationInFrames } = useVideoConfig();
  const t = frame / fps;
  const { scene, ui } = DIRECTORS[variant](t, timeline);
  return (
    <AbsoluteFill style={{ backgroundColor: "#05070f" }}>
      <ThreeCanvas width={width} height={height} linear={false} gl={{ antialias: true, preserveDrawingBuffer: true }}>
        <World st={scene} />
      </ThreeCanvas>
      {/* legibility: dark at the top and bottom */}
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 62%, rgba(0,0,0,0.6) 100%)" }} />
      {ui.flash ? <AbsoluteFill style={{ background: "#fff", opacity: 0.35 * ui.flash }} /> : null}
      {ui.headline && <Headline h={ui.headline} />}
      {ui.question && <QuestionCard q={ui.question} />}
      {ui.count && <Countdown c={ui.count} />}
      {ui.stamp && <Stamp s={ui.stamp} />}
      {ui.chips && <Chips c={ui.chips} />}
      {ui.formula && <Formula f={ui.formula} />}
      {ui.timer && <Timer t={ui.timer} />}
      {ui.big && <Big b={ui.big} />}
      {ui.watches && <Watches w={ui.watches} />}
      <Cta k={ui.cta ?? 0} />
      <Caption tl={timeline} t={t} />
      {/* progress bar + handle */}
      <div style={{ position: "absolute", top: 0, left: 0, height: 10, width: `${(frame / durationInFrames) * 100}%`, background: "linear-gradient(90deg,#22d3ee,#facc15,#fb923c)" }} />
      <div style={{ position: "absolute", top: 40, left: 0, right: 0, textAlign: "center", fontFamily: "Inter", fontWeight: 800, fontSize: 32, color: "rgba(255,255,255,0.85)", letterSpacing: 1 }}>@crackjeemains.in</div>
      <Audio src={staticFile(`proj/${timeline.id}/audio.wav`)} />
    </AbsoluteFill>
  );
};
