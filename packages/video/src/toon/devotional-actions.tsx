/**
 * Devotional ACTIONS: the things upay / vidhi scripts actually describe, animated over the shot so
 * the picture keeps changing (a diya being placed at the door and catching flame, a mala counting
 * to 108, Lakshmi ji walking in through the door leaving golden footprints, coins pouring in...).
 * Plus two more places: the outside of a house (door, toran, rangoli, threshold) and a river ghat.
 */
import { interpolate, spring, useVideoConfig } from "remotion";
import { seeded } from "../lib/random";
import { Deity, type DeityId, Sun } from "./devotional";

export const BHAKTI_ACTIONS = ["none", "place-diya", "light-diya", "offer-bhog", "chant-mala", "sweep", "bathe", "aarti", "arghya", "deity-enter", "coins", "ring-bell", "tie-kalava"] as const;
export type BhaktiAction = (typeof BHAKTI_ACTIONS)[number];

const K = { skin: "#B07A4E", saree: "#C2452D", sareeAlt: "#E0569B", gold: "#F2B33D", cream: "#F6E7C8", wood: "#7A3A1E", ink: "#2A1626", navy: "#142E4D", red: "#C0392B" };

const Flame: React.FC<{ x: number; y: number; s: number; frame: number; on: number }> = ({ x, y, s, frame, on }) =>
  on <= 0 ? null : (
    <g transform={`translate(${x} ${y}) scale(${s * on})`}>
      <circle cy={-30} r={90} fill="url(#diyaGlow)" opacity={0.9} />
      <path d="M0 -60 Q18 -26 0 -4 Q-18 -26 0 -60" fill="#FFD23A" transform={`rotate(${Math.sin(frame / 4) * 7} 0 -4)`} />
      <path d="M0 -40 Q8 -22 0 -10 Q-8 -22 0 -40" fill="#FFF3C0" />
    </g>
  );

const DiyaBowl: React.FC<{ x: number; y: number; s: number }> = ({ x, y, s }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-48 0 Q0 38 48 0 Z" fill="#C9783A" stroke="#8E4E22" strokeWidth={3} />
    <path d="M40 -2 q14 -8 20 -2" stroke="#8E4E22" strokeWidth={4} fill="none" />
  </g>
);

/** Woman/man kneeling in profile, facing right; `reach` 0..1 stretches the arm forward-down. */
const Kneeler: React.FC<{ x: number; y: number; s: number; female?: boolean; reach?: number; frame: number }> = ({ x, y, s, female = true, reach = 0, frame }) => {
  const cloth = female ? K.saree : "#B8733E";
  const b = Math.sin(frame / 18) * 2;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-80 0 Q-90 -50 -30 -56 L60 -56 Q86 -30 76 0 Z" fill={female ? "#8E2A1E" : "#E9A23B"} />
      <path d={`M-56 -50 Q-74 ${-196 + b} -6 ${-210 + b} Q56 -204 44 -50 Z`} fill={cloth} />
      {female && <path d={`M-58 -60 Q-70 ${-200 + b} -10 ${-250 + b} Q40 -262 46 -230 Q10 -236 -20 -190 Q-40 -120 -30 -50 Z`} fill={K.gold} opacity={0.85} />}
      <g transform={`translate(14 ${b})`}>
        <rect x={-14} y={-236} width={28} height={30} fill={K.skin} />
        <ellipse cx={0} cy={-272} rx={40} ry={46} fill={K.skin} />
        <path d="M34 -276 q10 10 4 18 l-6 -2" fill={K.skin} />
        {female ? <path d="M-46 -268 Q-50 -330 4 -324 Q44 -318 40 -290 Q10 -300 -20 -270 Q-34 -230 -40 -210 Z" fill={K.gold} /> : <path d="M-44 -284 Q-38 -326 6 -320 Q40 -314 42 -288 Q20 -308 -24 -296 Z" fill="#2A1A14" />}
        <path d="M14 -272 q8 4 16 0" stroke={K.ink} strokeWidth={3} fill="none" />
        <circle cx={22} cy={-296} r={4} fill={K.red} />
      </g>
      {/* arm: from shoulder (30,-180) towards (30+ 120*reach, -120 + 110*reach) */}
      <path d={`M24 -186 Q${70 + reach * 40} ${-170 + reach * 30} ${70 + reach * 90} ${-120 + reach * 100}`} stroke={cloth} strokeWidth={28} strokeLinecap="round" fill="none" />
      <circle cx={70 + reach * 90} cy={-120 + reach * 100} r={16} fill={K.skin} />
    </g>
  );
};

// ------------------------------------------------------------------ places
export const HouseFront: React.FC<{ W: number; H: number; frame: number; night: boolean }> = ({ W, H, frame, night }) => {
  const gy = H * 0.78;
  const dx = W * 0.58;
  const dw = Math.min(W * 0.26, H * 0.15);
  const dh = H * 0.24;
  const wall = night ? "#6B3E5E" : "#E8B86B";
  return (
    <g>
      <rect width={W} height={H} fill={night ? "url(#bkSky)" : "url(#bkDawn)"} />
      {/* facade */}
      <rect x={W * 0.12} y={gy - H * 0.42} width={W * 0.88} height={H * 0.42} fill={wall} />
      <path d={`M${W * 0.08} ${gy - H * 0.42} H${W} V${gy - H * 0.45} H${W * 0.08} Z`} fill={night ? "#4A2A46" : "#C9783A"} />
      {/* windows with jali glow */}
      {[0.25, 0.88].map((k, i) => (
        <g key={i}>
          <path d={`M${W * k - 60} ${gy - H * 0.2} V${gy - H * 0.31} Q${W * k} ${gy - H * 0.36} ${W * k + 60} ${gy - H * 0.31} V${gy - H * 0.2} Z`} fill={night ? "#FFC45A" : "#5A2E1E"} opacity={night ? 0.85 : 1} />
          {Array.from({ length: 4 }, (_, j) => <path key={j} d={`M${W * k - 60 + j * 40} ${gy - H * 0.2} V${gy - H * 0.33}`} stroke={night ? "#B07A22" : "#3A1E12"} strokeWidth={4} />)}
        </g>
      ))}
      {/* door + frame */}
      <rect x={dx - dw / 2 - 26} y={gy - dh - 26} width={dw + 52} height={dh + 26} fill="#8E4E22" />
      <rect x={dx - dw / 2} y={gy - dh} width={dw / 2 - 3} height={dh} fill="#5A2A14" stroke="#3A1A0C" strokeWidth={3} />
      <rect x={dx + 3} y={gy - dh} width={dw / 2 - 3} height={dh} fill="#5A2A14" stroke="#3A1A0C" strokeWidth={3} />
      {[0.3, 0.6].map((k) => [-1, 1].map((side) => <rect key={`${k}${side}`} x={dx + side * dw * 0.25 - 26} y={gy - dh + dh * k - 30} width={52} height={60} fill="none" stroke="#B07A22" strokeWidth={4} />))}
      <circle cx={dx - 14} cy={gy - dh * 0.45} r={7} fill={K.gold} />
      <circle cx={dx + 14} cy={gy - dh * 0.45} r={7} fill={K.gold} />
      {/* toran: mango leaves + marigold */}
      <path d={`M${dx - dw / 2 - 26} ${gy - dh - 20} Q${dx} ${gy - dh + 14} ${dx + dw / 2 + 26} ${gy - dh - 20}`} stroke="#F2A93B" strokeWidth={14} fill="none" strokeDasharray="12 6" />
      {Array.from({ length: 9 }, (_, i) => {
        const x = dx - dw / 2 + (dw / 8) * i;
        const y = gy - dh - 8 + Math.sin((i / 8) * Math.PI) * 18;
        return <path key={i} transform={`rotate(${Math.sin(frame / 20 + i) * 4} ${x} ${y})`} d={`M${x} ${y} q-10 22 0 46 q10 -24 0 -46`} fill="#3F7A3A" />;
      })}
      {/* step / threshold */}
      <rect x={dx - dw / 2 - 60} y={gy - 10} width={dw + 120} height={26} fill="#C9A06A" stroke="#8E6A3A" strokeWidth={3} />
      {/* ground + rangoli */}
      <rect y={gy + 16} width={W} height={H - gy} fill={night ? "#2E1E3E" : "#B58A54"} />
      <g transform={`translate(${dx} ${gy + H * 0.08})`}>
        {Array.from({ length: 12 }, (_, i) => <ellipse key={i} rx={70} ry={24} transform={`rotate(${i * 30}) translate(46 0)`} fill={["#E2483A", "#F2A93B", "#E0569B", "#3F9A6A"][i % 4]} opacity={0.9} />)}
        <circle r={34} fill="#FFF3D0" />
        <circle r={16} fill="#E2483A" />
      </g>
      {/* tulsi + lamp post */}
      <g transform={`translate(${W * 0.2} ${gy + 10})`}>
        <path d="M-50 0 L-58 -80 H58 L50 0 Z" fill="#C0612B" stroke="#7A3A1E" strokeWidth={3} />
        {Array.from({ length: 9 }, (_, i) => <ellipse key={i} cx={-34 + (i % 3) * 34} cy={-96 - Math.floor(i / 3) * 24} rx={14} ry={9} fill="#4E8A52" />)}
      </g>
    </g>
  );
};

export const RiverGhat: React.FC<{ W: number; H: number; frame: number }> = ({ W, H, frame }) => {
  const gy = H * 0.78;
  return (
    <g>
      <rect width={W} height={H} fill="url(#bkDawn)" />
      <Sun x={W * 0.62} y={H * 0.5} r={W * 0.13} frame={frame} />
      <rect y={H * 0.55} width={W} height={gy - H * 0.55} fill="#C2503A" opacity={0.85} />
      <rect y={H * 0.55} width={W} height={gy - H * 0.55} fill="#3A5A8C" opacity={0.6} />
      {Array.from({ length: 12 }, (_, i) => {
        const y = H * 0.57 + seeded(i) * (gy - H * 0.6);
        const x = ((seeded(i + 5) * W + frame * 0.8) % (W * 1.2)) - W * 0.1;
        return <path key={i} d={`M${x} ${y} q30 -8 60 0`} stroke="#FFD9A0" strokeWidth={4} fill="none" opacity={0.6} />;
      })}
      {Array.from({ length: 4 }, (_, i) => <rect key={i} y={gy + i * 40} width={W} height={40} fill={["#C9A06A", "#B88F5C", "#A87F4E", "#987040"][i]} />)}
      <rect y={gy + 160} width={W} height={H} fill="#7A5A36" />
    </g>
  );
};

// ------------------------------------------------------------------ actions
export const ActionLayer: React.FC<{ action: BhaktiAction; deity: DeityId; W: number; H: number; frame: number; u: number }> = ({ action, deity, W, H, frame, u }) => {
  const { durationInFrames: d, fps } = useVideoConfig();
  const p = Math.min(1, frame / Math.max(1, d - 6));
  const gy = H * 0.78;
  const dx = W * 0.58;
  switch (action) {
    case "place-diya": {
      // kneels at the threshold; the diya travels from her hands to the step, then catches flame
      const reach = interpolate(p, [0.1, 0.45], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
      const lit = spring({ frame: frame - Math.round(d * 0.5), fps, config: { damping: 10 } });
      const hx = W * 0.3 + (70 + reach * 90) * u;
      const hy = gy + (-120 + reach * 100) * u;
      const tx = dx - 80 * u;
      const ty = gy - 12;
      const x = interpolate(reach, [0, 1], [hx, tx]);
      const y = interpolate(reach, [0, 1], [hy, ty]);
      return (
        <g>
          <Kneeler x={W * 0.3} y={gy + 14} s={u} reach={reach} frame={frame} />
          <DiyaBowl x={x} y={y} s={u * 0.9} />
          <Flame x={x} y={y - 4 * u} s={u} frame={frame} on={lit} />
          {lit > 0.5 && Array.from({ length: 10 }, (_, i) => <circle key={i} cx={x + Math.cos(i) * 80 * u * lit} cy={y - 60 * u - Math.sin(i * 1.3) * 60 * u * lit} r={4 * u} fill="#FFE6A0" opacity={1 - (frame - d * 0.5) / (d * 0.6)} />)}
        </g>
      );
    }
    case "light-diya": {
      // close-up: a hand brings a lit batti to the diya; the flame catches and blooms
      const bring = interpolate(p, [0.05, 0.45], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
      const lit = spring({ frame: frame - Math.round(d * 0.45), fps, config: { damping: 9 } });
      const cx = W / 2;
      const cy = H * 0.62;
      return (
        <g>
          <rect width={W} height={H} fill="#000" opacity={0.45} />
          <circle cx={cx} cy={cy - 120 * u} r={W * 0.45 * lit} fill="url(#diyaGlow)" opacity={0.8} />
          <DiyaBowl x={cx} y={cy} s={u * 3.2} />
          <Flame x={cx} y={cy - 14 * u} s={u * 3} frame={frame} on={lit} />
          <g transform={`translate(${interpolate(bring, [0, 1], [W * 1.05, cx + 140 * u])} ${interpolate(bring, [0, 1], [cy - 420 * u, cy - 120 * u])}) rotate(-35)`}>
            <rect x={-8 * u} y={0} width={16 * u} height={260 * u} rx={6 * u} fill="#F6E7C8" />
            <Flame x={0} y={4 * u} s={u * 0.9} frame={frame} on={1 - lit * 0.6} />
            <path d={`M-40 ${200 * u} q40 -40 80 0 v120 h-80 Z`} fill={K.skin} transform={`scale(${u * 1.6}) translate(0 ${-60})`} />
          </g>
        </g>
      );
    }
    case "offer-bhog": {
      const set = spring({ frame: frame - 4, fps, config: { damping: 14 } });
      const x = W * 0.5;
      const y = gy - 10;
      return (
        <g>
          <Kneeler x={W * 0.22} y={gy + 14} s={u} reach={set} frame={frame} />
          <g transform={`translate(${x} ${y - (1 - set) * 80 * u}) scale(${u * 1.3})`}>
            <ellipse cx={0} cy={0} rx={110} ry={26} fill={K.gold} stroke="#B9851E" strokeWidth={4} />
            <path d="M-50 -6 Q0 40 50 -6 Z" fill="#F6EEDC" stroke="#C9B48A" strokeWidth={3} />
            <ellipse cx={0} cy={-8} rx={48} ry={12} fill="#FBF2DC" />
            {[-14, 6, 20].map((k) => <circle key={k} cx={k} cy={-10} r={4} fill="#C0392B" />)}
            {[0, 1, 2].map((i) => <path key={i} d={`M${-20 + i * 20} -24 q-10 -20 0 -40 q10 -20 0 -40`} stroke="#FFF" strokeWidth={4} fill="none" opacity={0.5 * Math.abs(Math.sin(frame / 12 + i))} />)}
            <circle cx={84} cy={-14} r={14} fill="#F2A93B" />
            <circle cx={-84} cy={-14} r={14} fill="#E2483A" />
          </g>
        </g>
      );
    }
    case "chant-mala": {
      // close-up of hands turning a mala, with a 1 -> 108 counter
      const n = Math.max(1, Math.round(interpolate(p, [0, 0.9], [1, 108], { extrapolateRight: "clamp" })));
      const cx = W / 2;
      const cy = H * 0.6;
      const R = W * 0.26;
      const spin = frame * 2.2;
      return (
        <g>
          <rect width={W} height={H} fill="#000" opacity={0.4} />
          <g transform={`rotate(${spin} ${cx} ${cy})`}>
            {Array.from({ length: 54 }, (_, i) => {
              const a = (i / 54) * Math.PI * 2;
              return <circle key={i} cx={cx + Math.cos(a) * R} cy={cy + Math.sin(a) * R * 0.55} r={13 * u} fill={i === 0 ? K.red : "#8B3A1E"} stroke="#5A2410" strokeWidth={2} />;
            })}
          </g>
          <path d={`M${cx - R - 30 * u} ${cy + 40 * u} q${60 * u} ${-120 * u} ${160 * u} ${-40 * u} l${-20 * u} ${80 * u} Z`} fill={K.skin} stroke="#8E5A36" strokeWidth={3} />
          <path d={`M${cx + R + 30 * u} ${cy + 40 * u} q${-60 * u} ${-120 * u} ${-160 * u} ${-40 * u} l${20 * u} ${80 * u} Z`} fill={K.skin} stroke="#8E5A36" strokeWidth={3} />
          <g transform={`translate(${cx} ${H * 0.46})`}>
            <circle r={90 * u} fill="#2A1A3E" stroke={K.gold} strokeWidth={6} />
            <text y={24 * u} textAnchor="middle" fontFamily="Anton, Inter" fontSize={78 * u} fill={K.gold}>{n}</text>
          </g>
        </g>
      );
    }
    case "sweep": {
      const sx = interpolate(p, [0, 1], [W * 0.62, W * 0.3]);
      const swing = Math.sin(frame / 5) * 14;
      return (
        <g>
          <g transform={`translate(${sx} ${gy + 12})`}>
            <g transform={`scale(${u})`}>
              <rect x={-36} y={-220} width={72} height={150} rx={30} fill={K.saree} />
              <path d="M-36 -80 L-60 0 H60 L36 -80 Z" fill="#8E2A1E" />
              <ellipse cx={0} cy={-262} rx={38} ry={44} fill={K.skin} />
              <path d="M-44 -260 Q-46 -318 4 -314 Q42 -308 40 -280 Q8 -294 -20 -262 Z" fill={K.gold} />
              <g transform={`rotate(${-40 + swing} -30 -140)`}>
                <rect x={-34} y={-150} width={8} height={130} fill="#8B5A2B" />
                <path d="M-52 -24 L-10 -24 L-2 40 L-60 40 Z" fill="#D9B46A" />
              </g>
            </g>
          </g>
          {Array.from({ length: 14 }, (_, i) => {
            const k = ((frame * 0.03 + seeded(i)) % 1);
            return <circle key={i} cx={sx - 140 * u - k * 200 * u} cy={gy + 10 - k * 60 * u + seeded(i + 3) * 20} r={(3 + seeded(i + 9) * 4) * u} fill="#C9A06A" opacity={1 - k} />;
          })}
          {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${W * (0.66 + i * 0.05)} ${gy - 30 - (i % 2) * 40} l6 -16 l6 16 l16 6 l-16 6 l-6 16 l-6 -16 l-16 -6 Z`} fill="#FFF3D0" opacity={Math.abs(Math.sin(frame / 8 + i))} />)}
        </g>
      );
    }
    case "bathe": {
      const pour = Math.abs(Math.sin(frame / 10));
      const x = W * 0.45;
      return (
        <g>
          <g transform={`translate(${x} ${gy + 10}) scale(${u})`}>
            <path d="M-60 0 Q-70 -60 -40 -70 H40 Q70 -60 60 0 Z" fill="#E9A23B" />
            <path d="M-46 -66 Q-60 -200 0 -210 Q60 -200 46 -66 Z" fill={K.skin} />
            <ellipse cx={0} cy={-262} rx={40} ry={46} fill={K.skin} />
            <path d="M-44 -280 Q-38 -322 6 -316 Q40 -310 42 -284 Z" fill="#2A1A14" />
            <path d="M30 -200 Q70 -280 40 -330" stroke={K.skin} strokeWidth={26} strokeLinecap="round" fill="none" />
            <g transform={`translate(30 -340) rotate(${120 + pour * 20})`}>
              <path d="M-30 0 Q-36 44 0 50 Q36 44 30 0 Z" fill="#C9963A" stroke="#8E6A22" strokeWidth={3} />
            </g>
            {Array.from({ length: 16 }, (_, i) => <circle key={i} cx={-30 + seeded(i) * 80} cy={-320 + ((frame * 8 + i * 40) % 300)} r={5} fill="#9FD3F0" opacity={0.8} />)}
          </g>
        </g>
      );
    }
    case "aarti": {
      const a = frame / 9;
      const cx = W * 0.5;
      const cy = H * 0.5;
      const r = W * 0.16;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r * 0.6;
      return (
        <g>
          {Array.from({ length: 12 }, (_, i) => <circle key={i} cx={cx + Math.cos(a - i * 0.12) * r} cy={cy + Math.sin(a - i * 0.12) * r * 0.6 - 40 * u} r={(18 - i) * u} fill="#FFC45A" opacity={(12 - i) / 24} />)}
          <g transform={`translate(${x} ${y})`}>
            <ellipse rx={90 * u} ry={20 * u} fill={K.gold} stroke="#B9851E" strokeWidth={3} />
            <DiyaBowl x={0} y={-6 * u} s={u} />
            <Flame x={0} y={-10 * u} s={u} frame={frame} on={1} />
            <circle cx={-50 * u} cy={-4 * u} r={10 * u} fill="#E2483A" />
            <circle cx={50 * u} cy={-4 * u} r={10 * u} fill="#F2A93B" />
          </g>
        </g>
      );
    }
    case "arghya": {
      const x = W * 0.3;
      return (
        <g>
          <g transform={`translate(${x} ${H * 0.86}) scale(${u})`}>
            <path d="M-46 0 Q-60 -200 0 -210 Q60 -200 46 0 Z" fill={K.skin} />
            <ellipse cx={0} cy={-262} rx={40} ry={46} fill={K.skin} />
            <path d="M-44 -280 Q-38 -322 6 -316 Q40 -310 42 -284 Z" fill="#2A1A14" />
            <path d="M20 -190 Q80 -260 120 -330 M-10 -190 Q60 -260 96 -330" stroke={K.skin} strokeWidth={24} strokeLinecap="round" fill="none" />
            <g transform="translate(110 -350) rotate(-30)">
              <path d="M-30 0 Q-36 44 0 50 Q36 44 30 0 Z" fill="#C9963A" stroke="#8E6A22" strokeWidth={3} />
            </g>
          </g>
          <path d={`M${x + 150 * u} ${H * 0.86 - 360 * u} Q${x + 220 * u} ${H * 0.7} ${x + 200 * u} ${H * 0.8}`} stroke="#9FD3F0" strokeWidth={10 * u} strokeDasharray={`${20 * u} ${10 * u}`} strokeDashoffset={-frame * 3} fill="none" />
        </g>
      );
    }
    case "deity-enter": {
      // the deity glides out of the doorway towards the viewer; golden footprints appear step by step
      const t = interpolate(p, [0, 0.75], [0, 1], { extrapolateRight: "clamp" });
      const x = interpolate(t, [0, 1], [dx, W * 0.42]);
      const y = interpolate(t, [0, 1], [gy - 10, gy + H * 0.12]);
      const s = interpolate(t, [0, 1], [0.55, 0.95]) * u;
      const steps = Math.floor(t * 8);
      return (
        <g>
          {Array.from({ length: steps }, (_, i) => {
            const k = (i + 0.5) / 8;
            const fx = interpolate(k, [0, 1], [dx, W * 0.42]) + (i % 2 ? 22 : -22) * u;
            const fy = interpolate(k, [0, 1], [gy + 6, gy + H * 0.12]);
            return (
              <g key={i} transform={`translate(${fx} ${fy}) scale(${u * (0.6 + k * 0.5)})`}>
                <ellipse rx={14} ry={22} fill="#E2483A" opacity={0.85} />
                {[-10, -4, 2, 8, 13].map((tx, j) => <circle key={j} cx={tx} cy={-28 + Math.abs(tx) * 0.3} r={4} fill="#E2483A" />)}
              </g>
            );
          })}
          <circle cx={x} cy={y - 200 * s} r={260 * s} fill="url(#diyaGlow)" opacity={0.7} />
          {deity !== "none" && <Deity id={deity} x={x} y={y} s={s} frame={frame} bless={t} />}
          {deity === "lakshmi" && Array.from({ length: 10 }, (_, i) => <circle key={i} cx={x + 40 * s + i * 6 * s} cy={y - 180 * s + ((frame * 6 + i * 30) % 220) * s} r={9 * s} fill={K.gold} stroke="#B9851E" strokeWidth={2} />)}
        </g>
      );
    }
    case "coins": {
      // coins pour into a brass pot: barkat
      const x = W * 0.5;
      const y = gy;
      const level = interpolate(p, [0, 1], [0, 1]);
      return (
        <g>
          {Array.from({ length: 26 }, (_, i) => {
            const k = ((frame / 34 + seeded(i)) % 1);
            return <ellipse key={i} cx={x + (seeded(i + 4) - 0.5) * 300 * u * (1 - k)} cy={H * 0.2 + k * (y - H * 0.28)} rx={18 * u} ry={18 * u * Math.abs(Math.cos(frame / 5 + i))} fill={K.gold} stroke="#B9851E" strokeWidth={3} />;
          })}
          <g transform={`translate(${x} ${y}) scale(${u * 1.4})`}>
            <ellipse cx={0} cy={-70} rx={110} ry={90} fill="#C9963A" stroke="#8E6A22" strokeWidth={5} />
            <rect x={-60} y={-176} width={120} height={30} fill="#C9963A" stroke="#8E6A22" strokeWidth={5} />
            <ellipse cx={0} cy={-176} rx={64} ry={16} fill="#3A2A12" />
            {Array.from({ length: Math.round(level * 12) }, (_, i) => <ellipse key={i} cx={-40 + (i % 5) * 20} cy={-180 - Math.floor(i / 5) * 10} rx={14} ry={6} fill={K.gold} stroke="#B9851E" strokeWidth={2} />)}
            <path d="M-80 -60 Q0 -30 80 -60" stroke={K.red} strokeWidth={8} fill="none" />
            <text y={-50} textAnchor="middle" fontSize={44} fill={K.red} fontFamily="'Noto Sans Devanagari', serif" fontWeight={700}>शुभ</text>
          </g>
        </g>
      );
    }
    case "ring-bell": {
      const sw = Math.sin(frame / 4) * 22;
      return (
        <g transform={`translate(${W * 0.5} ${H * 0.3}) scale(${u * 2})`}>
          <path d="M0 -160 V-90" stroke={K.gold} strokeWidth={8} />
          <g transform={`rotate(${sw} 0 -90)`}>
            <path d="M-60 40 Q-60 -90 0 -90 Q60 -90 60 40 Z" fill={K.gold} stroke="#B9851E" strokeWidth={4} />
            <circle cy={56} r={14} fill="#B9851E" />
          </g>
          {[1, 2, 3].map((i) => <path key={i} d={`M${70 + i * 16} -40 q12 30 0 60 M${-70 - i * 16} -40 q-12 30 0 60`} stroke="#FFF3D0" strokeWidth={4} fill="none" opacity={Math.abs(Math.sin(frame / 4 + i))} />)}
        </g>
      );
    }
    case "tie-kalava": {
      const wrap = interpolate(p, [0.1, 0.8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
      const cx = W / 2;
      const cy = H * 0.6;
      return (
        <g>
          <rect width={W} height={H} fill="#000" opacity={0.35} />
          <rect x={cx - 360 * u} y={cy - 70 * u} width={720 * u} height={140 * u} rx={70 * u} fill={K.skin} stroke="#8E5A36" strokeWidth={4} />
          {Array.from({ length: Math.round(wrap * 5) }, (_, i) => <rect key={i} x={cx - 40 * u + i * 16 * u} y={cy - 74 * u} width={10 * u} height={148 * u} fill={i % 2 ? "#F2C230" : K.red} />)}
        </g>
      );
    }
    default:
      return null;
  }
};
