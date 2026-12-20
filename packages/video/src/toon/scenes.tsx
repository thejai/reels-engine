/**
 * Non-character scene families, all drawn in code:
 *  - place:   establishing shot of a real place (drift / rise / zoom), optional crowd + title plate
 *  - map:     schematic map from lat/lon pins, route drawing on, river, labelled pins (map-explainer grammar)
 *  - diagram: 3Blue1Brown / Manim grammar: strokes draw on, cycle, flow, timeline, compare, bars
 *  - kinetic: kinetic type / launch grammar: word slams, big number count-up, highlight bar
 *  - collage: Vox paper-collage grammar: torn photo of the place, halftone, clippings, red marker, highlighter
 * Grammars summarised from the user's reference repos (huashu-art-motion, lemo-opuscar, brag, manim, vox-director),
 * re-implemented here from scratch.
 */
import { interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { seeded } from "../lib/random";
import { shade } from "./color";
import { Crowd, PLACES } from "./places";
import { SetBackdrop, type SetId, type TimeOfDay } from "./sets";
import type { ToonStyle } from "./styles";

export type PlaceScene = { kind: "place"; set: SetId; time: TimeOfDay; label?: string; sublabel?: string; camera?: "drift" | "rise" | "zoom-in" | "zoom-out"; crowd?: boolean };
export type MapPin = { name: string; lat: number; lon: number; note?: string };
export type MapScene = { kind: "map"; title?: string; pins: MapPin[]; route?: boolean; river?: { lat: number; lon: number }[]; riverName?: string; focus?: number };
export type DiagramItem = { label: string; value?: number; note?: string };
export type DiagramScene = { kind: "diagram"; mode: "cycle" | "flow" | "timeline" | "compare" | "bars"; title?: string; items: DiagramItem[]; highlight?: number; breakAt?: number };
export type KineticScene = { kind: "kinetic"; lines: string[]; accent?: number; number?: { value: number; prefix?: string; suffix?: string; label?: string } };
export type CollageScene = { kind: "collage"; set: SetId; time: TimeOfDay; headline: string; date?: string; quote?: string; highlight?: string };

type Ctx = { style: ToonStyle; W: number; H: number };

const draw = (frame: number, start: number, len: number) => interpolate(frame, [start, start + len], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
const dash = (p: number) => ({ pathLength: 1, strokeDasharray: 1, strokeDashoffset: 1 - p });
const isDark = (hex: string) => {
  const n = parseInt(hex.replace("#", "").slice(0, 6), 16);
  return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 < 110;
};
/** Board colours: Manim-ish dark board for the chalk style, paper for the others. */
const board = (style: ToonStyle) => {
  const pal = style.palette;
  const dark = style.id === "chalk" || style.id === "kinetic" || style.id === "pixel" || style.id === "diorama";
  return {
    bg: dark ? (style.id === "kinetic" ? "#0A0A0C" : style.id === "chalk" ? "#16181D" : shade(pal.ink, -0.2)) : pal.paper,
    fg: dark ? "#F4F1EA" : pal.ink,
    a1: style.id === "chalk" ? "#58C4DD" : pal.accent,
    a2: style.id === "chalk" ? "#FFE36E" : pal.gold,
    a3: style.id === "chalk" ? "#83C167" : pal.accent2,
    dark,
  };
};
const FONT = "Inter, 'Noto Sans Devanagari', sans-serif";
const DISPLAY = "Anton, Inter, 'Noto Sans Devanagari', sans-serif";

// ---------------------------------------------------------------- place
export const PlaceShot: React.FC<Ctx & { sc: PlaceScene }> = ({ sc, style, W, H }) => {
  const frame = useCurrentFrame();
  const { durationInFrames: d, fps } = useVideoConfig();
  const t = interpolate(frame, [0, d], [0, 1], { extrapolateRight: "clamp" });
  const cam = sc.camera ?? "drift";
  let zoom = 1.12;
  let cx = W / 2;
  let cy = H / 2;
  if (cam === "drift") { zoom = 1.18; cx = interpolate(t, [0, 1], [W * 0.42, W * 0.58]); }
  if (cam === "rise") { zoom = 1.2; cy = interpolate(t, [0, 1], [H * 0.6, H * 0.4]); }
  if (cam === "zoom-in") zoom = interpolate(t, [0, 1], [1.02, 1.35]);
  if (cam === "zoom-out") zoom = interpolate(t, [0, 1], [1.4, 1.04]);
  const half = (v: number, size: number) => Math.min(size - size / (2 * zoom), Math.max(size / (2 * zoom), v));
  const tx = W / 2 - half(cx, W) * zoom;
  const ty = H / 2 - half(cy, H) * zoom;
  const plate = spring({ frame: frame - 8, fps, config: { damping: 14 } });
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <g transform={`translate(${tx} ${ty}) scale(${zoom})`}>
        <SetBackdrop set={sc.set} time={sc.time} style={style} W={W} H={H} frame={frame} />
        {sc.crowd && <Crowd W={W} y={H * 0.9} n={Math.round(W / 110)} color={shade(style.palette.ink, 0.1)} frame={frame} />}
      </g>
      {sc.label && (
        <g transform={`translate(${W / 2} ${H * (W > H ? 0.8 : 0.66)}) scale(${plate})`} opacity={plate}>
          <rect x={-W * 0.36} y={-70} width={W * 0.72} height={sc.sublabel ? 150 : 110} rx={10} fill={style.palette.paper} stroke={style.palette.ink} strokeWidth={5} />
          <rect x={-W * 0.36} y={-70} width={W * 0.72} height={14} fill={style.palette.accent} />
          <text y={sc.sublabel ? 10 : 18} textAnchor="middle" fontFamily={DISPLAY} fontSize={64} letterSpacing={4} fill={style.palette.ink}>{sc.label.toUpperCase()}</text>
          {sc.sublabel && <text y={60} textAnchor="middle" fontFamily={FONT} fontWeight={600} fontSize={32} fill={shade(style.palette.ink, 0.3)}>{sc.sublabel}</text>}
        </g>
      )}
    </svg>
  );
};

// ---------------------------------------------------------------- map
export const MapShot: React.FC<Ctx & { sc: MapScene }> = ({ sc, style, W, H }) => {
  const frame = useCurrentFrame();
  const { durationInFrames: d, fps } = useVideoConfig();
  const b = board(style);
  const pts = [...sc.pins, ...(sc.river ?? [])];
  const lats = pts.map((p) => p.lat);
  const lons = pts.map((p) => p.lon);
  let [la0, la1, lo0, lo1] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
  const span = Math.max(la1 - la0, lo1 - lo0, 0.06);
  la0 -= span * 0.35; la1 += span * 0.35; lo0 -= span * 0.35; lo1 += span * 0.35;
  const box = { x: W * 0.08, y: H * (W > H ? 0.14 : 0.24), w: W * 0.84, h: H * (W > H ? 0.72 : 0.56) };
  const sx = box.w / (lo1 - lo0);
  const sy = box.h / (la1 - la0);
  const s = Math.min(sx, sy);
  const ox = box.x + (box.w - (lo1 - lo0) * s) / 2;
  const oy = box.y + (box.h - (la1 - la0) * s) / 2;
  const P = (p: { lat: number; lon: number }) => [ox + (p.lon - lo0) * s, oy + (la1 - p.lat) * s] as const;
  const zoomP = sc.focus != null && sc.pins[sc.focus] ? P(sc.pins[sc.focus]!) : null;
  const t = interpolate(frame, [d * 0.45, d], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const zoom = zoomP ? 1 + t * 0.5 : 1.02 + (frame / d) * 0.05;
  const zx = zoomP ? zoomP[0] : W / 2;
  const zy = zoomP ? zoomP[1] : H / 2;
  const routeP = draw(frame, 10, d * 0.5);
  const routeD = sc.pins.map((p, i) => `${i ? "L" : "M"}${P(p)[0]} ${P(p)[1]}`).join(" ");
  const riverD = sc.river?.length ? sc.river.map((p, i) => `${i ? "L" : "M"}${P(p)[0]} ${P(p)[1]}`).join(" ") : null;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <rect width={W} height={H} fill={b.bg} />
      <g transform={`translate(${W / 2} ${H / 2}) scale(${zoom}) translate(${-zx} ${-zy})`}>
        {/* graticule */}
        <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={24} fill={b.dark ? shade(b.bg, 0.08) : shade(style.palette.wall, 0.12)} stroke={b.fg} strokeOpacity={0.2} strokeWidth={4} />
        {Array.from({ length: 9 }, (_, i) => (
          <g key={i} stroke={b.fg} strokeOpacity={0.1} strokeWidth={2}>
            <path d={`M${box.x} ${box.y + (box.h / 8) * i} H${box.x + box.w}`} />
            <path d={`M${box.x + (box.w / 8) * i} ${box.y} V${box.y + box.h}`} />
          </g>
        ))}
        {riverD && (
          <g>
            <path d={riverD} fill="none" stroke="#4FA3D9" strokeWidth={22} strokeLinecap="round" strokeLinejoin="round" {...dash(draw(frame, 0, d * 0.4))} />
            {sc.riverName && sc.river && <text x={P(sc.river[Math.floor(sc.river.length / 2)]!)[0] + 20} y={P(sc.river[Math.floor(sc.river.length / 2)]!)[1] + 50} fontFamily={FONT} fontStyle="italic" fontWeight={700} fontSize={34} fill="#4FA3D9">{sc.riverName}</text>}
          </g>
        )}
        {sc.route !== false && sc.pins.length > 1 && <path d={routeD} fill="none" stroke={b.a1} strokeWidth={8} strokeDasharray="22 16" strokeDashoffset={-frame * 2} opacity={routeP > 0 ? 1 : 0} style={{ clipPath: `inset(0 ${(1 - routeP) * 100}% 0 0)` }} />}
        {sc.pins.map((p, i) => {
          const [x, y] = P(p);
          const pop = spring({ frame: frame - 6 - i * Math.round(d * 0.12), fps, config: { damping: 10 } });
          const hot = sc.focus === i;
          const right = x < W * 0.62;
          return (
            <g key={i} transform={`translate(${x} ${y})`}>
              {hot && <circle r={40 + 20 * Math.abs(Math.sin(frame / 8))} fill={b.a1} opacity={0.25} />}
              <g transform={`scale(${pop})`}>
                <path d="M0 0 C-26 -30 -30 -46 -30 -60 A30 30 0 1 1 30 -60 C30 -46 26 -30 0 0 Z" fill={hot ? b.a1 : b.a2} stroke={b.dark ? "#000" : style.palette.ink} strokeWidth={4} />
                <circle cy={-60} r={11} fill={b.bg} />
                <g transform={`translate(${right ? 44 : -44} -64)`}>
                  <rect x={right ? 0 : -(p.name.length * 22 + 36)} y={-30} width={p.name.length * 22 + 36} height={p.note ? 92 : 56} rx={8} fill={b.dark ? "#F4F1EA" : style.palette.paper} stroke={style.palette.ink} strokeWidth={3} />
                  <text x={right ? 18 : -18} y={8} textAnchor={right ? "start" : "end"} fontFamily={FONT} fontWeight={800} fontSize={36} fill="#1A1A1A">{p.name}</text>
                  {p.note && <text x={right ? 18 : -18} y={48} textAnchor={right ? "start" : "end"} fontFamily={FONT} fontWeight={500} fontSize={26} fill="#444">{p.note}</text>}
                </g>
              </g>
            </g>
          );
        })}
      </g>
      {sc.title && <MapTitle text={sc.title} b={b} W={W} H={H} />}
      {/* compass */}
      <g transform={`translate(${W * 0.88} ${H * (W > H ? 0.86 : 0.86)})`} opacity={0.7}>
        <circle r={34} fill="none" stroke={b.fg} strokeWidth={3} />
        <path d="M0 -30 L9 0 L0 30 L-9 0 Z" fill={b.a1} />
        <text y={-42} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={22} fill={b.fg}>N</text>
      </g>
    </svg>
  );
};
const MapTitle: React.FC<{ text: string; b: ReturnType<typeof board>; W: number; H: number }> = ({ text, b, W, H }) => (
  <g transform={`translate(${W * 0.08} ${H * (W > H ? 0.08 : 0.2)})`}>
    <rect width={Math.min(W * 0.84, text.length * 30 + 50)} height={64} fill={b.a1} />
    <text x={24} y={46} fontFamily={DISPLAY} fontSize={44} letterSpacing={2} fill="#fff">{text.toUpperCase()}</text>
  </g>
);

// ---------------------------------------------------------------- diagram (Manim grammar)
export const DiagramShot: React.FC<Ctx & { sc: DiagramScene }> = ({ sc, style, W, H }) => {
  const frame = useCurrentFrame();
  const { durationInFrames: d, fps } = useVideoConfig();
  const b = board(style);
  const items = sc.items.slice(0, 7);
  const n = Math.max(1, items.length);
  const step = Math.max(4, Math.round((d * 0.6) / n));
  const vertical = H > W;
  const cy0 = H * (vertical ? 0.54 : 0.55);
  const fs = vertical ? 40 : 36;
  const pop = (i: number) => spring({ frame: frame - 6 - i * step, fps, config: { damping: 12 } });
  const hot = (i: number) => sc.highlight === i && frame > 6 + n * step;
  const title = sc.title ? (
    <text x={W / 2} y={H * (vertical ? 0.24 : 0.12)} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={vertical ? 56 : 50} fill={b.fg} opacity={draw(frame, 0, 8)}>{sc.title}</text>
  ) : null;
  const label = (x: number, y: number, it: DiagramItem, i: number, w = 300) => (
    <g transform={`translate(${x} ${y}) scale(${pop(i)})`}>
      <rect x={-w / 2} y={-44} width={w} height={it.note ? 112 : 88} rx={18} fill={hot(i) ? b.a2 : b.dark ? shade(b.bg, 0.12) : "#fff"} stroke={hot(i) ? b.a2 : b.a1} strokeWidth={5} />
      <text y={8} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={fs} fill={hot(i) ? "#111" : b.fg}>{it.label}</text>
      {it.note && <text y={52} textAnchor="middle" fontFamily={FONT} fontWeight={500} fontSize={fs * 0.62} fill={hot(i) ? "#222" : shade(b.fg, b.dark ? -0.3 : 0.4)}>{it.note}</text>}
    </g>
  );
  let body: React.ReactNode = null;
  if (sc.mode === "cycle") {
    const R = Math.min(W, H) * (vertical ? 0.32 : 0.3);
    const ang = (i: number) => -Math.PI / 2 + (i / n) * Math.PI * 2;
    const spin = frame * 0.004;
    const broken = sc.breakAt != null && frame > d * 0.6;
    body = (
      <g>
        <circle cx={W / 2} cy={cy0} r={R} fill="none" stroke={b.fg} strokeOpacity={0.25} strokeWidth={4} />
        {items.map((_, i) => {
          const a0 = ang(i) + 0.32;
          const a1 = ang(i + 1) - 0.32;
          const p = draw(frame, 6 + i * step, step);
          const cut = broken && sc.breakAt === i;
          return (
            <g key={i} opacity={cut ? 0.15 : 1}>
              <path d={`M${W / 2 + R * Math.cos(a0)} ${cy0 + R * Math.sin(a0)} A${R} ${R} 0 0 1 ${W / 2 + R * Math.cos(a1)} ${cy0 + R * Math.sin(a1)}`} fill="none" stroke={b.a1} strokeWidth={10} strokeLinecap="round" {...dash(p)} />
              <circle cx={W / 2 + R * Math.cos(a1)} cy={cy0 + R * Math.sin(a1)} r={12 * p} fill={b.a1} />
            </g>
          );
        })}
        {broken && sc.breakAt != null && (() => {
          const a = (ang(sc.breakAt) + ang(sc.breakAt + 1)) / 2;
          const s = spring({ frame: frame - d * 0.6, fps, config: { damping: 9 } });
          return (
            <g transform={`translate(${W / 2 + R * Math.cos(a)} ${cy0 + R * Math.sin(a)}) scale(${s})`}>
              <circle r={46} fill={b.a2} />
              <text y={18} textAnchor="middle" fontFamily={DISPLAY} fontSize={52} fill="#111">✕</text>
            </g>
          );
        })()}
        <g transform={`rotate(${spin * 57} ${W / 2} ${cy0})`} opacity={0.4}>
          {Array.from({ length: 3 }, (_, k) => <circle key={k} cx={W / 2 + R * Math.cos(k * 2.1)} cy={cy0 + R * Math.sin(k * 2.1)} r={6} fill={b.a2} />)}
        </g>
        {items.map((it, i) => label(W / 2 + R * Math.cos(ang(i)), cy0 + R * Math.sin(ang(i)), it, i, Math.min(W * 0.4, it.label.length * fs * 0.62 + 60)))}
      </g>
    );
  } else if (sc.mode === "flow" || sc.mode === "timeline") {
    const tl = sc.mode === "timeline";
    const gap = vertical ? (H * 0.56) / n : (W * 0.8) / n;
    const pos = (i: number) => (vertical ? [W / 2, H * 0.34 + gap * (i + 0.5)] : [W * 0.1 + gap * (i + 0.5), cy0]) as [number, number];
    body = (
      <g>
        {tl && <path d={vertical ? `M${W * 0.2} ${H * 0.32} V${H * 0.92}` : `M${W * 0.06} ${cy0} H${W * 0.94}`} stroke={b.fg} strokeOpacity={0.35} strokeWidth={6} {...dash(draw(frame, 0, d * 0.5))} />}
        {items.map((it, i) => {
          const [x, y] = pos(i);
          const [nx, ny] = pos(i + 1);
          const p = draw(frame, 6 + i * step + step * 0.6, step * 0.5);
          const lx = tl && vertical ? W * 0.56 : x;
          return (
            <g key={i}>
              {!tl && i < n - 1 && <path d={vertical ? `M${x} ${y + 50} V${ny - 50}` : `M${x + gap * 0.36} ${y} H${nx - gap * 0.36}`} stroke={b.a1} strokeWidth={8} markerEnd="url(#arr)" {...dash(p)} />}
              {tl && <circle cx={vertical ? W * 0.2 : x} cy={vertical ? y : y} r={16 * pop(i)} fill={hot(i) ? b.a2 : b.a1} />}
              {tl && it.value != null && <text x={vertical ? W * 0.2 - 30 : x} y={vertical ? y + 12 : y - 80} textAnchor={vertical ? "end" : "middle"} fontFamily={DISPLAY} fontSize={vertical ? 40 : 44} fill={b.a2} opacity={pop(i)}>{it.value}</text>}
              {label(tl && vertical ? lx : x, tl && !vertical ? y + 110 : y, it, i, Math.min(vertical ? W * 0.62 : gap * 0.9, it.label.length * fs * 0.62 + 60))}
            </g>
          );
        })}
      </g>
    );
  } else if (sc.mode === "compare") {
    const [l, r] = [items[0], items[1]];
    body = (
      <g>
        <path d={`M${W / 2} ${H * 0.34} V${H * 0.84}`} stroke={b.fg} strokeOpacity={0.3} strokeWidth={4} {...dash(draw(frame, 0, 10))} />
        <text x={W / 2} y={cy0 + 20} textAnchor="middle" fontFamily={DISPLAY} fontSize={64} fill={b.a2} opacity={draw(frame, 10, 6)}>VS</text>
        {l && label(W * 0.26, cy0 - 120, l, 0, W * 0.4)}
        {r && label(W * 0.74, cy0 - 120, r, 1, W * 0.4)}
        {items.slice(2).map((it, i) => label(i % 2 ? W * 0.74 : W * 0.26, cy0 + 80 + Math.floor(i / 2) * 140, it, i + 2, W * 0.4))}
      </g>
    );
  } else {
    // bars
    const max = Math.max(1, ...items.map((i) => i.value ?? 0));
    const top = H * (vertical ? 0.34 : 0.22);
    const bh = (H * (vertical ? 0.5 : 0.62)) / n;
    body = (
      <g>
        <path d={`M${W * 0.12} ${top - 20} V${top + bh * n}`} stroke={b.fg} strokeWidth={4} {...dash(draw(frame, 0, 8))} />
        {items.map((it, i) => {
          const g = interpolate(pop(i), [0, 1], [0, 1]);
          const w = (W * 0.62 * (it.value ?? 0)) / max;
          const y = top + i * bh;
          return (
            <g key={i}>
              <text x={W * 0.14} y={y + bh * 0.3} fontFamily={FONT} fontWeight={700} fontSize={fs * 0.8} fill={b.fg}>{it.label}</text>
              <rect x={W * 0.12} y={y + bh * 0.38} width={w * g} height={bh * 0.4} rx={8} fill={hot(i) ? b.a2 : b.a1} />
              <text x={W * 0.12 + w * g + 16} y={y + bh * 0.68} fontFamily={DISPLAY} fontSize={fs} fill={b.fg}>{Math.round((it.value ?? 0) * g).toLocaleString("en-IN")}</text>
            </g>
          );
        })}
      </g>
    );
  }
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0 L10 5 L0 10 Z" fill={b.a1} /></marker>
        <pattern id="grid" width={60} height={60} patternUnits="userSpaceOnUse"><path d="M60 0 H0 V60" fill="none" stroke={b.fg} strokeOpacity={0.06} strokeWidth={2} /></pattern>
      </defs>
      <rect width={W} height={H} fill={b.bg} />
      <rect width={W} height={H} fill="url(#grid)" />
      {title}
      {body}
    </svg>
  );
};

// ---------------------------------------------------------------- kinetic type (launch grammar)
export const KineticShot: React.FC<Ctx & { sc: KineticScene }> = ({ sc, style, W, H }) => {
  const frame = useCurrentFrame();
  const { durationInFrames: d, fps } = useVideoConfig();
  const b = board(style);
  const lines = sc.lines.slice(0, 4);
  const per = Math.max(5, Math.round((d * 0.55) / Math.max(1, lines.length + (sc.number ? 1 : 0))));
  const vertical = H > W;
  const fsBase = vertical ? 150 : 130;
  const blockH = lines.length * fsBase * 1.02 + (sc.number ? fsBase * 1.8 : 0);
  let y = H / 2 - blockH / 2 + fsBase * 0.85;
  const out: React.ReactNode[] = [];
  lines.forEach((ln, i) => {
    const s = spring({ frame: frame - i * per, fps, config: { damping: 13, stiffness: 220 } });
    const fs = Math.min(fsBase, (W * 0.86) / Math.max(1, ln.length * 0.48));
    const acc = sc.accent === i;
    out.push(
      <g key={i} transform={`translate(${W / 2} ${y}) scale(${interpolate(s, [0, 1], [1.6, 1])})`} opacity={s}>
        {acc && <rect x={-(ln.length * fs * 0.26) - 20} y={-fs * 0.78} width={ln.length * fs * 0.52 + 40} height={fs * 0.95} fill={b.a1} transform={`scale(${draw(frame, i * per + 4, 6)} 1)`} />}
        <text textAnchor="middle" fontFamily={DISPLAY} fontSize={fs} letterSpacing={1} fill={acc ? "#fff" : b.fg}>{ln.toUpperCase()}</text>
      </g>,
    );
    y += fsBase * 1.02;
  });
  if (sc.number) {
    const i = lines.length;
    const p = interpolate(frame, [i * per, i * per + per * 2], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (x) => 1 - Math.pow(1 - x, 3) });
    const v = sc.number.value * p;
    const txt = `${sc.number.prefix ?? ""}${Number.isInteger(sc.number.value) ? Math.round(v).toLocaleString("en-IN") : v.toFixed(1)}${sc.number.suffix ?? ""}`;
    out.push(
      <g key="n" transform={`translate(${W / 2} ${y + fsBase * 0.6})`} opacity={p > 0 ? 1 : 0}>
        <text textAnchor="middle" fontFamily={DISPLAY} fontSize={fsBase * 1.5} fill={b.a2}>{txt}</text>
        {sc.number.label && <text y={fsBase * 0.6} textAnchor="middle" fontFamily={FONT} fontWeight={700} fontSize={fsBase * 0.3} fill={b.fg} opacity={0.8}>{sc.number.label}</text>}
      </g>,
    );
  }
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <rect width={W} height={H} fill={b.bg} />
      {/* moving background bars */}
      {Array.from({ length: 6 }, (_, i) => (
        <rect key={i} x={((seeded(i) * W + frame * (3 + i)) % (W * 1.4)) - W * 0.2} y={seeded(i + 9) * H} width={W * 0.5} height={6} fill={i % 2 ? b.a1 : b.a2} opacity={0.18} />
      ))}
      {out}
    </svg>
  );
};

// ---------------------------------------------------------------- collage (Vox paper grammar)
export const CollageShot: React.FC<Ctx & { sc: CollageScene }> = ({ sc, style, W, H }) => {
  const frame = useCurrentFrame();
  const { durationInFrames: d, fps } = useVideoConfig();
  const vertical = H > W;
  const paper = "#EFE6D2";
  const red = "#E0372B";
  const photoW = W * (vertical ? 0.86 : 0.56);
  const photoH = photoW * (vertical ? 0.78 : 0.62);
  const px = vertical ? (W - photoW) / 2 : W * 0.06;
  const py = vertical ? H * 0.36 : H * 0.18;
  const torn = (x: number, y: number, w: number, h: number, seed: number) => {
    const pts: string[] = [];
    const n = 18;
    for (let i = 0; i <= n; i++) pts.push(`${x + (w * i) / n} ${y + (seeded(seed + i) - 0.5) * 16}`);
    for (let i = 0; i <= n; i++) pts.push(`${x + w + (seeded(seed + 40 + i) - 0.5) * 16} ${y + (h * i) / n}`);
    for (let i = n; i >= 0; i--) pts.push(`${x + (w * i) / n} ${y + h + (seeded(seed + 80 + i) - 0.5) * 16}`);
    for (let i = n; i >= 0; i--) pts.push(`${x + (seeded(seed + 120 + i) - 0.5) * 16} ${y + (h * i) / n}`);
    return `M${pts.join(" L")} Z`;
  };
  const slide = spring({ frame, fps, config: { damping: 15 } });
  const clip = spring({ frame: frame - 10, fps, config: { damping: 12 } });
  const circleP = draw(frame, d * 0.35, d * 0.25);
  const hiP = draw(frame, d * 0.5, d * 0.2);
  const t = frame / d;
  const scale = photoW / W;
  const hasPhoto = (PLACES as readonly string[]).includes(sc.set);
  if (!hasPhoto) {
    // no real place to show: a big newspaper clipping + the quote card
    return (
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <defs>
          <pattern id="paperTex" width={256} height={256} patternUnits="userSpaceOnUse"><image href={staticFile("textures/paper.png")} width={256} height={256} /></pattern>
          <pattern id="halftone" width={12} height={12} patternUnits="userSpaceOnUse"><circle cx={6} cy={6} r={2.6} fill="#000" opacity={0.14} /></pattern>
        </defs>
        <rect width={W} height={H} fill={paper} />
        <rect width={W} height={H} fill="url(#paperTex)" opacity={0.16} style={{ mixBlendMode: "multiply" }} />
        <g transform={`translate(${W * 0.08} ${H * (vertical ? 0.26 : 0.16)}) rotate(-1.5) scale(${0.9 + slide * 0.1})`} opacity={slide}>
          <rect x={8} y={10} width={W * 0.84} height={vertical ? H * 0.2 : H * 0.42} fill="#000" opacity={0.18} />
          <rect width={W * 0.84} height={vertical ? H * 0.2 : H * 0.42} fill="#FFFDF7" />
          <rect width={W * 0.84} height={vertical ? H * 0.2 : H * 0.42} fill="url(#halftone)" />
          {sc.date && <text x={36} y={64} fontFamily="Georgia, serif" fontStyle="italic" fontSize={34} fill="#666">{sc.date}</text>}
          <path d={`M36 ${sc.date ? 84 : 40} H${W * 0.84 - 36}`} stroke="#111" strokeWidth={3} />
          <foreignObject x={36} y={sc.date ? 100 : 56} width={W * 0.84 - 72} height={(vertical ? H * 0.2 : H * 0.42) - 120}>
            <div style={{ fontFamily: "Georgia, 'Noto Serif Devanagari', serif", fontWeight: 700, fontSize: vertical ? 72 : 64, lineHeight: 1.05, color: "#111" }}>{sc.headline}</div>
          </foreignObject>
        </g>
        <path d={`M${W * 0.12} ${H * (vertical ? 0.5 : 0.62)} q${W * 0.3} 14 ${W * 0.62} -4`} fill="none" stroke={red} strokeWidth={9} strokeLinecap="round" {...dash(draw(frame, 10, 10))} />
        {sc.quote && (
          <g transform={`translate(${W * 0.12} ${H * (vertical ? 0.54 : 0.68)}) rotate(1)`} opacity={draw(frame, d * 0.2, 8)}>
            <rect x={6} y={8} width={W * 0.76} height={vertical ? 230 : 220} fill="#000" opacity={0.18} />
            <rect width={W * 0.76} height={vertical ? 230 : 220} fill="#fff" />
            <foreignObject x={30} y={26} width={W * 0.76 - 60} height={vertical ? 260 : 180}>
              <div style={{ fontFamily: "Georgia, 'Noto Serif Devanagari', serif", fontSize: vertical ? 46 : 40, lineHeight: 1.3, color: "#222" }}>{highlightText(sc.quote, sc.highlight, hiP)}</div>
            </foreignObject>
          </g>
        )}
      </svg>
    );
  }
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <defs>
        <pattern id="paperTex" width={256} height={256} patternUnits="userSpaceOnUse"><image href={staticFile("textures/paper.png")} width={256} height={256} /></pattern>
        <pattern id="halftone" width={12} height={12} patternUnits="userSpaceOnUse"><circle cx={6} cy={6} r={2.6} fill="#000" opacity={0.18} /></pattern>
        <clipPath id="photoClip"><path d={torn(px, py, photoW, photoH, 3)} /></clipPath>
      </defs>
      <rect width={W} height={H} fill={paper} />
      <rect width={W} height={H} fill="url(#paperTex)" opacity={0.16} style={{ mixBlendMode: "multiply" }} />
      {/* torn photo of the place */}
      <g transform={`translate(0 ${(1 - slide) * H * 0.2}) rotate(${-1.5} ${W / 2} ${H / 2})`}>
        <path d={torn(px - 4, py, photoW + 20, photoH + 24, 9)} fill="#000" opacity={0.18} />
        <path d={torn(px - 10, py - 10, photoW + 20, photoH + 20, 9)} fill="#FBF7EE" />
        <g clipPath="url(#photoClip)">
          <g transform={`translate(${px - (W * scale * 0.05) - t * 20} ${py - (H * scale - photoH) * 0.62}) scale(${scale * 1.1})`}>
            <SetBackdrop set={sc.set} time={sc.time} style={style} W={W} H={H} frame={frame} />
          </g>
          <rect x={px} y={py} width={photoW} height={photoH} fill="#C9A86A" opacity={0.22} style={{ mixBlendMode: "multiply" }} />
          <rect x={px} y={py} width={photoW} height={photoH} fill="url(#halftone)" />
        </g>
        {/* tape */}
        <rect x={px + photoW * 0.4} y={py - 30} width={140} height={44} fill="#F4E7A1" opacity={0.85} transform={`rotate(-4 ${px + photoW * 0.4} ${py})`} />
      </g>
      {/* red marker circle on the photo */}
      <ellipse cx={px + photoW * 0.62} cy={py + photoH * 0.4} rx={photoW * 0.2} ry={photoH * 0.18} fill="none" stroke={red} strokeWidth={9} strokeLinecap="round" transform={`rotate(-8 ${px + photoW * 0.62} ${py + photoH * 0.4})`} {...dash(circleP)} />
      {/* headline clipping */}
      <g transform={`translate(${vertical ? W * 0.07 : W * 0.6} ${vertical ? H * 0.2 : H * 0.18}) rotate(${vertical ? 1.5 : 2}) scale(${clip})`}>
        <rect x={6} y={8} width={vertical ? W * 0.86 : W * 0.34} height={vertical ? 170 : 300} fill="#000" opacity={0.18} />
        <rect width={vertical ? W * 0.86 : W * 0.34} height={vertical ? 170 : 300} fill="#FFFDF7" />
        {sc.date && <text x={24} y={44} fontFamily="Georgia, serif" fontStyle="italic" fontSize={28} fill="#666">{sc.date}</text>}
        <foreignObject x={20} y={sc.date ? 54 : 20} width={(vertical ? W * 0.86 : W * 0.34) - 40} height={vertical ? 120 : 260}>
          <div style={{ fontFamily: "Georgia, 'Noto Serif Devanagari', serif", fontWeight: 700, fontSize: vertical ? 46 : 44, lineHeight: 1.08, color: "#111" }}>{sc.headline}</div>
        </foreignObject>
      </g>
      {/* quote with highlighter */}
      {sc.quote && (
        <g transform={`translate(${vertical ? W * 0.1 : W * 0.6} ${vertical ? py + photoH + 70 : H * 0.62}) rotate(-1)`} opacity={draw(frame, d * 0.25, 8)}>
          <rect x={6} y={8} width={vertical ? W * 0.8 : W * 0.34} height={vertical ? 170 : 260} fill="#000" opacity={0.18} />
          <rect width={vertical ? W * 0.8 : W * 0.34} height={vertical ? 170 : 260} fill="#fff" />
          <foreignObject x={24} y={20} width={(vertical ? W * 0.8 : W * 0.34) - 48} height={vertical ? 200 : 230}>
            <div style={{ fontFamily: "Georgia, 'Noto Serif Devanagari', serif", fontSize: 36, lineHeight: 1.3, color: "#222" }}>
              {highlightText(sc.quote, sc.highlight, hiP)}
            </div>
          </foreignObject>
        </g>
      )}
      {/* red underline arrow */}
      <path d={`M${W * 0.12} ${vertical ? H * 0.325 : H * 0.12} q${W * 0.3} 14 ${W * 0.62} -4`} fill="none" stroke={red} strokeWidth={8} strokeLinecap="round" {...dash(draw(frame, 12, 10))} />
    </svg>
  );
};

const highlightText = (q: string, h: string | undefined, p: number) => {
  if (!h || !q.toLowerCase().includes(h.toLowerCase())) return q;
  const i = q.toLowerCase().indexOf(h.toLowerCase());
  return (
    <>
      {q.slice(0, i)}
      <span style={{ backgroundImage: "linear-gradient(#FFE14D, #FFE14D)", backgroundRepeat: "no-repeat", backgroundSize: `${p * 100}% 70%`, backgroundPosition: "0 80%", fontWeight: 700 }}>{q.slice(i, i + h.length)}</span>
      {q.slice(i + h.length)}
    </>
  );
};

void isDark;
