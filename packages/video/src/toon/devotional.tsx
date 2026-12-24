/**
 * Devotional ("bhakti") kit, reverse-engineered from the user's Hanuman-ji reference reel:
 * indigo night sky + full moon, navy ground with a thin gold horizon, golden arch shrine windows,
 * a side-profile devotee (sleeping on a charpai, kneeling in namaste, meditating), the deity on
 * cream clouds / in a scalloped thought-bubble / inside the arch / against a giant moon,
 * a folk-pattern scroll held up by a hand, diyas, a dotted saffron border, and sunrise scenes.
 * All drawn in code.
 */
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { seeded } from "../lib/random";
import { ActionLayer, type BhaktiAction, HouseFront, RiverGhat } from "./devotional-actions";

export const DEITIES = ["hanuman", "shiva", "krishna", "ram", "ganesha", "lakshmi", "durga", "sai", "none"] as const;
export type DeityId = (typeof DEITIES)[number];
export const BHAKTI_BACKDROPS = ["village-night", "shrine", "sunrise", "moon-cloud", "temple-night", "sky", "house-front", "house-front-day", "river-ghat"] as const;
export type BhaktiBackdrop = (typeof BHAKTI_BACKDROPS)[number];
export const DEVOTEE_ACTIONS = ["none", "sleep", "kneel", "meditate", "pray-close", "wash", "offer", "walk"] as const;
export type DevoteeAction = (typeof DEVOTEE_ACTIONS)[number];

export type DevotionalScene = {
  kind: "devotional";
  backdrop: BhaktiBackdrop;
  devotee: DevoteeAction;
  /** devotee look: male / female */
  devoteeLook?: "male" | "female" | "elder";
  deity: DeityId;
  /** where the deity appears */
  deityAt?: "cloud" | "bubble" | "arch" | "moon" | "beside";
  /** a second, smaller figure on a cloud (a messenger / attendant) */
  attendant?: boolean;
  /** the "save this reel" scroll held up by a hand, or flying away, or held in both hands */
  scroll?: "none" | "hand" | "fly" | "two-hands";
  props?: ("diya" | "kalash" | "lota" | "mala" | "bell" | "lotus" | "murtis" | "flowers" | "shivling" | "jal" | "tulsi" | "shankh")[];
  /** sun or moon in the arch / sky */
  light?: "moon" | "sun";
  /** what HAPPENS during the shot (a diya placed and lit, a mala counting to 108, the deity entering...) */
  action?: BhaktiAction;
  /** camera move; consecutive shots should alternate so the frame never feels still */
  camera?: "push" | "pull" | "drift" | "close" | "rise";
};

const C = {
  skyTop: "#221231",
  skyMid: "#2C1A40",
  navy: "#142E4D",
  hill: "#1C3358",
  hill2: "#24406B",
  gold: "#F2B33D",
  saffron: "#E8742A",
  red: "#C0392B",
  cream: "#F6E7C8",
  ink: "#2A1626",
  wood: "#7A2E1E",
  skin: "#B07A4E",
  floor: "#3C234B",
};

const twinkle = (frame: number, i: number) => 0.35 + 0.65 * Math.abs(Math.sin(frame / 22 + i * 1.7));

const Stars: React.FC<{ W: number; H: number; frame: number; n?: number; top?: number }> = ({ W, H, frame, n = 46, top = 0.62 }) => (
  <g>
    {Array.from({ length: n }, (_, i) => {
      const x = seeded(i + 11) * W;
      const y = seeded(i + 77) * H * top;
      const r = 1.6 + seeded(i + 5) * 2.6;
      return i % 7 === 0 ? (
        <path key={i} d={`M${x} ${y - r * 3} L${x + r * 0.8} ${y} L${x} ${y + r * 3} L${x - r * 0.8} ${y} Z M${x - r * 3} ${y} L${x} ${y + r * 0.8} L${x + r * 3} ${y} L${x} ${y - r * 0.8} Z`} fill="#FFF3D0" opacity={twinkle(frame, i)} />
      ) : (
        <circle key={i} cx={x} cy={y} r={r} fill="#FFF3D0" opacity={twinkle(frame, i) * 0.8} />
      );
    })}
  </g>
);

export const Moon: React.FC<{ x: number; y: number; r: number; frame: number }> = ({ x, y, r, frame }) => (
  <g>
    <circle cx={x} cy={y} r={r * 1.9} fill="url(#moonGlow)" opacity={0.55 + 0.1 * Math.sin(frame / 20)} />
    <circle cx={x} cy={y} r={r} fill="#F7EAC0" />
    <circle cx={x - r * 0.3} cy={y - r * 0.2} r={r * 0.16} fill="#E8D7A6" />
    <circle cx={x + r * 0.35} cy={y + r * 0.25} r={r * 0.12} fill="#E8D7A6" />
    <circle cx={x + r * 0.1} cy={y - r * 0.45} r={r * 0.08} fill="#E8D7A6" />
  </g>
);

export const Sun: React.FC<{ x: number; y: number; r: number; frame: number }> = ({ x, y, r, frame }) => (
  <g>
    <circle cx={x} cy={y} r={r * 2.4} fill="url(#sunGlow)" opacity={0.85} />
    <g transform={`rotate(${frame * 0.15} ${x} ${y})`}>
      {Array.from({ length: 28 }, (_, i) => {
        const a = (i / 28) * Math.PI * 2;
        return <path key={i} d={`M${x + Math.cos(a - 0.06) * r * 1.02} ${y + Math.sin(a - 0.06) * r * 1.02} L${x + Math.cos(a) * r * 1.22} ${y + Math.sin(a) * r * 1.22} L${x + Math.cos(a + 0.06) * r * 1.02} ${y + Math.sin(a + 0.06) * r * 1.02} Z`} fill="#F7B733" />;
      })}
    </g>
    <circle cx={x} cy={y} r={r} fill="#F9C43A" stroke="#E79A22" strokeWidth={r * 0.05} />
  </g>
);

export const Cloud: React.FC<{ x: number; y: number; s: number }> = ({ x, y, s }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-150 30 Q-170 -10 -120 -20 Q-110 -70 -50 -55 Q-20 -95 35 -70 Q90 -90 105 -40 Q160 -40 155 10 Q160 40 120 40 L-120 40 Q-160 45 -150 30 Z" fill={C.cream} stroke="#E2CFA5" strokeWidth={4} />
    <path d="M-120 40 Q-60 25 0 40 Q60 25 120 40" fill="none" stroke="#E2CFA5" strokeWidth={4} />
  </g>
);

const Defs: React.FC = () => (
  <defs>
    <linearGradient id="bkSky" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stopColor={C.skyTop} />
      <stop offset="1" stopColor={C.skyMid} />
    </linearGradient>
    <linearGradient id="bkDawn" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stopColor="#2E1731" />
      <stop offset="0.45" stopColor="#7A2A3F" />
      <stop offset="0.75" stopColor="#C2503A" />
      <stop offset="1" stopColor="#E98C3E" />
    </linearGradient>
    <linearGradient id="archIn" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stopColor="#2A1F55" />
      <stop offset="1" stopColor="#5B3F86" />
    </linearGradient>
    <linearGradient id="archDawn" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stopColor="#7A2A3F" />
      <stop offset="1" stopColor="#F29A3E" />
    </linearGradient>
    <radialGradient id="moonGlow">
      <stop offset="0.45" stopColor="#FFF1C4" stopOpacity={0.55} />
      <stop offset="1" stopColor="#FFF1C4" stopOpacity={0} />
    </radialGradient>
    <radialGradient id="sunGlow">
      <stop offset="0.3" stopColor="#FFD166" stopOpacity={0.9} />
      <stop offset="1" stopColor="#FF7A3A" stopOpacity={0} />
    </radialGradient>
    <radialGradient id="diyaGlow">
      <stop offset="0" stopColor="#FFC45A" stopOpacity={0.75} />
      <stop offset="1" stopColor="#FFC45A" stopOpacity={0} />
    </radialGradient>
    <pattern id="bubbleSky" width={60} height={60} patternUnits="userSpaceOnUse">
      <rect width={60} height={60} fill="#22346A" />
      <circle cx={12} cy={18} r={2} fill="#FFF3D0" opacity={0.7} />
      <circle cx={44} cy={40} r={1.6} fill="#FFF3D0" opacity={0.6} />
    </pattern>
  </defs>
);

// ------------------------------------------------------------------ backdrops
const Backdrop: React.FC<{ b: BhaktiBackdrop; W: number; H: number; frame: number; light: "moon" | "sun" }> = ({ b, W, H, frame, light }) => {
  const gy = H * 0.78;
  if (b === "house-front" || b === "house-front-day") return <HouseFront W={W} H={H} frame={frame} night={b === "house-front"} />;
  if (b === "river-ghat") return <RiverGhat W={W} H={H} frame={frame} />;
  if (b === "sunrise") {
    return (
      <g>
        <rect width={W} height={H} fill="url(#bkDawn)" />
        <Sun x={W * 0.5} y={H * 0.6} r={W * 0.2} frame={frame} />
        <path d={`M0 ${H * 0.68} Q${W * 0.25} ${H * 0.62} ${W * 0.5} ${H * 0.67} T${W} ${H * 0.64} V${H} H0 Z`} fill="#6B2747" />
        <path d={`M0 ${H * 0.74} Q${W * 0.3} ${H * 0.7} ${W * 0.6} ${H * 0.75} T${W} ${H * 0.73} V${H} H0 Z`} fill="#4D2044" />
        <rect y={H * 0.82} width={W} height={H * 0.18} fill="#3A1838" />
      </g>
    );
  }
  if (b === "shrine") {
    const ax = W * 0.62;
    const aw = W * 0.34;
    const top = H * 0.25;
    const base = H * 0.64;
    return (
      <g>
        <rect width={W} height={H} fill="url(#bkSky)" />
        <Stars W={W} H={H} frame={frame} n={24} top={0.3} />
        {/* back wall + arch window */}
        <rect y={H * 0.2} width={W} height={H * 0.6} fill="#251638" />
        <path d={`M${ax - aw / 2} ${base} V${top + aw * 0.5} A${aw / 2} ${aw / 2} 0 0 1 ${ax + aw / 2} ${top + aw * 0.5} V${base} Z`} fill={light === "sun" ? "url(#archDawn)" : "url(#archIn)"} stroke={C.gold} strokeWidth={8} />
        {light === "sun" ? <Sun x={ax} y={top + aw * 0.75} r={aw * 0.26} frame={frame} /> : <Moon x={ax} y={top + aw * 0.6} r={aw * 0.2} frame={frame} />}
        {/* zigzag bunting line + navy dado + floor */}
        <rect y={base} width={W} height={gy - base} fill={C.navy} />
        <path d={`M0 ${base} ${Array.from({ length: Math.ceil(W / 28) + 1 }, (_, i) => `L${i * 28 + 14} ${base - 14} L${(i + 1) * 28} ${base}`).join(" ")}`} fill={C.red} />
        <rect y={gy} width={W} height={H - gy} fill={C.floor} />
        <path d={`M0 ${gy} H${W}`} stroke={C.gold} strokeWidth={4} />
        {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${i * W * 0.14} ${gy + 10} l${-W * 0.05} ${H - gy}`} stroke="#4A2C5E" strokeWidth={3} />)}
      </g>
    );
  }
  // night: village / moon-cloud / temple / sky
  return (
    <g>
      <rect width={W} height={H} fill="url(#bkSky)" />
      <Stars W={W} H={H} frame={frame} />
      {b !== "moon-cloud" && <Moon x={W * 0.78} y={H * 0.07} r={W * 0.065} frame={frame} />}
      {b === "moon-cloud" && <Moon x={W * 0.5} y={H * 0.56} r={W * 0.3} frame={frame} />}
      <path d={`M0 ${gy - H * 0.06} Q${W * 0.2} ${gy - H * 0.1} ${W * 0.45} ${gy - H * 0.07} T${W} ${gy - H * 0.08} V${gy} H0 Z`} fill={C.hill} />
      {b === "village-night" && (
        <g>
          {[
            [0.12, 1],
            [0.34, 0.7],
          ].map(([x, s], i) => (
            <g key={i} transform={`translate(${W * x!} ${gy - H * 0.05}) scale(${s! * (W / 1080)})`}>
              <rect x={-50} y={-70} width={100} height={70} fill="#F2D27A" />
              <path d="M-70 -66 L0 -128 L70 -66 Z" fill="#E0A93A" stroke="#B07A22" strokeWidth={4} />
              <rect x={-14} y={-40} width={28} height={40} fill="#B0412E" />
            </g>
          ))}
          {[0.78, 0.9].map((x, i) => (
            <g key={i} transform={`translate(${W * x} ${gy - H * 0.06})`}>
              <rect x={-8} y={-10} width={16} height={H * 0.06} fill="#5A3A24" />
              <circle cx={0} cy={-H * 0.03} r={W * 0.06} fill="#3F7A4A" />
              <circle cx={-W * 0.04} cy={-H * 0.015} r={W * 0.045} fill="#4E8A52" />
              <circle cx={W * 0.03} cy={-H * 0.05} r={W * 0.04} fill="#5A9A5A" />
              {[0, 1, 2].map((k) => <circle key={k} cx={-W * 0.03 + k * W * 0.03} cy={-H * 0.03 + (k % 2) * 20} r={6} fill="#E2483A" />)}
            </g>
          ))}
        </g>
      )}
      {b === "temple-night" && (
        <g transform={`translate(${W * 0.75} ${gy})`}>
          <path d={`M${-W * 0.12} 0 V${-H * 0.06} H${-W * 0.07} Q${-W * 0.06} ${-H * 0.16} 0 ${-H * 0.2} Q${W * 0.06} ${-H * 0.16} ${W * 0.07} ${-H * 0.06} H${W * 0.12} V0 Z`} fill="#1A1530" />
          <path d={`M0 ${-H * 0.2} V${-H * 0.25} l${W * 0.05} ${H * 0.012} l${-W * 0.05} ${H * 0.012}`} stroke="#1A1530" strokeWidth={5} fill={C.saffron} />
          {[-0.08, 0.08].map((k) => <circle key={k} cx={W * k} cy={-H * 0.03} r={6} fill="#FFC45A" opacity={twinkle(frame, k * 10)} />)}
        </g>
      )}
      <rect y={gy} width={W} height={H - gy} fill={C.navy} />
      <path d={`M0 ${gy} H${W}`} stroke={C.gold} strokeWidth={4} />
      {Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${seeded(i + 4) * W} ${gy + 40 + seeded(i + 9) * (H - gy - 80)} h${30 + seeded(i) * 40}`} stroke="#2C4A78" strokeWidth={4} strokeLinecap="round" />)}
    </g>
  );
};

// ------------------------------------------------------------------ devotee (side profile)
const Devotee: React.FC<{ action: DevoteeAction; look: "male" | "female" | "elder"; x: number; y: number; s: number; frame: number }> = ({ action, look, x, y, s, frame }) => {
  const shirt = look === "female" ? "#C2452D" : look === "elder" ? "#E9DCC0" : "#B8733E";
  const hair = look === "elder" ? "#D9D4CA" : "#2A1A14";
  const breathe = Math.sin(frame / 18) * 2;
  if (action === "none") return null;
  if (action === "sleep") {
    return (
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        {/* charpai + quilt */}
        <rect x={-260} y={-40} width={520} height={22} fill={C.wood} />
        {[-240, 230].map((lx) => <rect key={lx} x={lx} y={-20} width={14} height={70} fill={C.wood} />)}
        <ellipse cx={-205} cy={-62} rx={46} ry={24} fill="#C0392B" />
        <circle cx={-200} cy={-84} r={38} fill={C.skin} />
        <path d="M-238 -92 Q-210 -132 -168 -100 Q-190 -112 -210 -98 Z" fill={hair} />
        <path d="M-208 -82 q8 5 16 0" stroke={C.ink} strokeWidth={3} fill="none" />
        <path d={`M-170 -46 Q-150 ${-110 + breathe} -40 ${-98 + breathe} Q120 -104 230 -58 L230 -40 L-170 -40 Z`} fill="#F6EEDC" stroke="#E2D3B5" strokeWidth={4} />
        {Array.from({ length: 7 }, (_, i) => <path key={i} d={`M${-120 + i * 50} -88 v36`} stroke="#D2452E" strokeWidth={5} strokeDasharray="6 6" />)}
        {/* zzz */}
        {[0, 1, 2].map((i) => {
          const p = ((frame / 30 + i * 0.33) % 1);
          return <text key={i} x={-180 + p * 60} y={-140 - p * 90} fontSize={30 + i * 6} fill="#FFF3D0" opacity={1 - p} fontFamily="Inter" fontWeight={800}>z</text>;
        })}
      </g>
    );
  }
  if (action === "pray-close") {
    // bust, eyes closed, hands joined
    return (
      <g transform={`translate(${x} ${y}) scale(${s * 1.6})`}>
        <path d={`M-110 0 Q-120 -150 -20 -170 Q80 -160 90 0 Z`} fill={shirt} />
        <path d="M-10 -170 q-10 30 0 60" stroke={C.gold} strokeWidth={8} fill="none" />
        <rect x={-30} y={-210} width={40} height={50} fill={C.skin} />
        <ellipse cx={-5} cy={-262} rx={62} ry={70} fill={C.skin} />
        <path d="M50 -270 q14 14 6 26 l-8 -2" fill={C.skin} />
        <path d="M-70 -280 Q-60 -345 10 -332 Q60 -322 62 -282 Q30 -318 -40 -296 Z" fill={hair} />
        <circle cx={-44} cy={-338} r={24} fill={hair} />
        <path d="M18 -262 q12 6 24 0" stroke={C.ink} strokeWidth={4} fill="none" />
        <path d="M20 -228 q10 6 18 0" stroke="#7A3A2A" strokeWidth={4} fill="none" />
        <circle cx={28} cy={-300} r={5} fill={C.red} />
        {/* joined hands */}
        <path d={`M40 -40 Q70 -120 96 ${-170 + breathe} Q108 -150 92 -40 Z`} fill={C.skin} stroke="#8E5A36" strokeWidth={3} />
        {/* soft "chant" waves */}
        {[0, 1, 2].map((i) => <path key={i} d={`M${90 + i * 16} -250 q8 12 0 24`} stroke="#FFF3D0" strokeWidth={3} fill="none" opacity={twinkle(frame, i)} />)}
      </g>
    );
  }
  const kneel = action === "kneel" || action === "offer" || action === "wash";
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {/* cushion */}
      <ellipse cx={0} cy={-14} rx={kneel ? 96 : 110} ry={24} fill={C.cream} stroke="#E2CFA5" strokeWidth={4} />
      {kneel ? (
        <g>
          <path d="M-70 -20 Q-80 -60 -30 -62 L60 -62 Q80 -40 70 -20 Z" fill="#E9A23B" />
          <path d={`M-50 -60 Q-70 ${-190 + breathe} -10 ${-205 + breathe} Q50 -200 40 -60 Z`} fill={shirt} />
        </g>
      ) : (
        <g>
          <path d="M-100 -20 Q-60 -70 0 -60 Q60 -70 100 -20 Z" fill="#E9A23B" />
          <path d={`M-48 -50 Q-60 ${-190 + breathe} 0 ${-205 + breathe} Q60 -190 48 -50 Z`} fill={shirt} />
        </g>
      )}
      {/* head */}
      <g transform={`translate(${kneel ? 14 : 0} ${breathe})`}>
        <rect x={-14} y={-232} width={28} height={30} fill={C.skin} />
        <ellipse cx={0} cy={-268} rx={40} ry={46} fill={C.skin} />
        <path d="M34 -272 q10 10 4 18 l-6 -2" fill={C.skin} />
        <path d="M-44 -280 Q-38 -322 6 -316 Q40 -310 42 -284 Q20 -304 -24 -292 Z" fill={hair} />
        <circle cx={-30} cy={-318} r={16} fill={hair} />
        <path d="M14 -268 q8 4 16 0" stroke={C.ink} strokeWidth={3} fill="none" />
        <circle cx={22} cy={-292} r={3.5} fill={C.red} />
      </g>
      {/* arms */}
      {action === "meditate" && <path d="M-40 -150 Q-90 -90 -70 -50 M40 -150 Q90 -90 70 -50" stroke={shirt} strokeWidth={30} strokeLinecap="round" fill="none" />}
      {(action === "kneel" || action === "walk") && <path d={`M40 -70 Q60 -130 74 ${-178 + breathe} Q86 -160 70 -70 Z`} fill={C.skin} stroke="#8E5A36" strokeWidth={3} />}
      {action === "wash" && (
        <g>
          <path d="M30 -150 Q90 -110 120 -40" stroke={shirt} strokeWidth={28} strokeLinecap="round" fill="none" />
          <ellipse cx={130} cy={-10} rx={70} ry={10} fill="#5FA8D3" opacity={0.6} />
          {[0, 1, 2].map((i) => <circle key={i} cx={120 + i * 14} cy={-40 + ((frame + i * 9) % 26)} r={4} fill="#9FD3F0" />)}
        </g>
      )}
      {action === "offer" && <path d="M30 -150 Q110 -150 140 -120" stroke={shirt} strokeWidth={28} strokeLinecap="round" fill="none" />}
    </g>
  );
};

// ------------------------------------------------------------------ deities (respectful, flat, simple)
type DeityLook = { skin: string; dhoti: string; crown: "mukut" | "jata" | "peacock" | "turban" | "none"; attr: "gada" | "trishul" | "flute" | "bow" | "lotus" | "modak" | "none"; head?: "monkey" | "elephant"; halo: string; sash?: string };
const LOOKS: Record<Exclude<DeityId, "none">, DeityLook> = {
  hanuman: { skin: "#D9622B", dhoti: "#E9A23B", crown: "mukut", attr: "gada", head: "monkey", halo: C.cream, sash: "#C0392B" },
  shiva: { skin: "#7FA3C8", dhoti: "#B9844E", crown: "jata", attr: "trishul", halo: "#2A3D6B" },
  krishna: { skin: "#3F6FB5", dhoti: "#F2C230", crown: "peacock", attr: "flute", halo: C.cream },
  ram: { skin: "#4E7FA6", dhoti: "#F2C230", crown: "mukut", attr: "bow", halo: C.cream },
  ganesha: { skin: "#E59A6B", dhoti: "#E2483A", crown: "mukut", attr: "modak", head: "elephant", halo: C.cream },
  lakshmi: { skin: "#E8B48A", dhoti: "#C2185B", crown: "mukut", attr: "lotus", halo: "#F7D774" },
  durga: { skin: "#E8B48A", dhoti: "#C0392B", crown: "mukut", attr: "trishul", halo: "#F7D774" },
  sai: { skin: "#C8946A", dhoti: "#F4F1EA", crown: "turban", attr: "none", halo: C.cream },
};

const Crown: React.FC<{ kind: DeityLook["crown"]; frame: number }> = ({ kind, frame }) => {
  if (kind === "mukut") return <path d="M-38 -318 L-42 -360 L-22 -338 L0 -372 L22 -338 L42 -360 L38 -318 Z" fill={C.gold} stroke="#B9851E" strokeWidth={3} />;
  if (kind === "jata")
    return (
      <g>
        <ellipse cx={0} cy={-352} rx={30} ry={30} fill="#2A1A14" />
        <path d="M14 -380 a22 22 0 1 0 22 24 a16 16 0 1 1 -22 -24 Z" fill="#F7EAC0" />
        <path d="M-6 -380 q-20 -30 6 -46" stroke="#7FB8E0" strokeWidth={6} fill="none" />
      </g>
    );
  if (kind === "peacock")
    return (
      <g>
        <path d="M-36 -318 L-30 -350 L30 -350 L36 -318 Z" fill={C.gold} />
        <g transform={`rotate(${10 + Math.sin(frame / 15) * 4} 20 -350)`}>
          <ellipse cx={30} cy={-396} rx={14} ry={40} fill="#2E8B57" />
          <ellipse cx={30} cy={-410} rx={9} ry={14} fill="#1E5FA8" />
          <circle cx={30} cy={-412} r={5} fill="#F2C230" />
        </g>
      </g>
    );
  if (kind === "turban") return <path d="M-44 -300 Q-50 -360 0 -364 Q50 -360 44 -300 Q0 -320 -44 -300 Z" fill="#E8742A" />;
  return null;
};

const Attr: React.FC<{ kind: DeityLook["attr"] }> = ({ kind }) => {
  if (kind === "gada")
    return (
      <g>
        <rect x={54} y={-330} width={12} height={250} rx={6} fill="#C9962E" />
        <circle cx={60} cy={-342} r={34} fill={C.gold} stroke="#B9851E" strokeWidth={4} />
        {[0, 1, 2, 3].map((i) => <circle key={i} cx={60 + Math.cos(i * 1.57) * 18} cy={-342 + Math.sin(i * 1.57) * 18} r={5} fill="#B9851E" />)}
      </g>
    );
  if (kind === "trishul")
    return (
      <g>
        <rect x={58} y={-380} width={8} height={330} fill="#8E8E9A" />
        <path d="M40 -380 Q40 -420 62 -440 Q84 -420 84 -380 M62 -440 V-380" stroke="#B8BCC8" strokeWidth={8} fill="none" />
      </g>
    );
  if (kind === "flute") return <rect x={-10} y={-216} width={130} height={12} rx={6} fill="#B9851E" transform="rotate(-20 0 -210)" />;
  if (kind === "bow") return <path d="M70 -360 Q130 -220 70 -80" stroke="#8B5A2B" strokeWidth={10} fill="none" />;
  if (kind === "lotus")
    return (
      <g transform="translate(60 -190)">
        {[-50, -20, 20, 50].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 10 Q-14 -16 0 -40 Q14 -16 0 10" fill="#F7A1C4" stroke="#C2185B" strokeWidth={2} />)}
      </g>
    );
  if (kind === "modak") return <path d="M50 -190 q20 -40 40 0 q-20 12 -40 0 Z" fill="#F6E7C8" stroke="#C9962E" strokeWidth={3} />;
  return null;
};

export const Deity: React.FC<{ id: Exclude<DeityId, "none">; x: number; y: number; s: number; frame: number; bless?: number }> = ({ id, x, y, s, frame, bless = 0 }) => {
  const L = LOOKS[id];
  const float = Math.sin(frame / 24) * 6;
  return (
    <g transform={`translate(${x} ${y + float}) scale(${s})`}>
      {/* halo disc behind the head */}
      <circle cx={0} cy={-280} r={70} fill={L.halo} stroke={C.gold} strokeWidth={5} />
      {Array.from({ length: 18 }, (_, i) => <circle key={i} cx={Math.cos((i / 18) * Math.PI * 2) * 62} cy={-280 + Math.sin((i / 18) * Math.PI * 2) * 62} r={3.5} fill="#E2B04A" />)}
      {/* tail (hanuman) */}
      {L.head === "monkey" && <path d="M-30 -110 Q-120 -120 -110 -230 Q-100 -300 -40 -290" stroke="#C94A22" strokeWidth={16} fill="none" strokeLinecap="round" />}
      {/* legs + dhoti */}
      <rect x={-34} y={-70} width={24} height={70} fill={L.skin} />
      <rect x={10} y={-70} width={24} height={70} fill={L.skin} />
      <path d="M-46 -140 H46 L40 -60 H-40 Z" fill={L.dhoti} />
      <path d="M-10 -140 L-6 -40 L6 -40 L10 -140 Z" fill={L.sash ?? "#C0392B"} />
      {/* torso */}
      <path d="M-44 -140 Q-50 -220 0 -228 Q50 -220 44 -140 Z" fill={L.skin} />
      <path d="M-30 -216 Q0 -188 30 -216" stroke={C.gold} strokeWidth={6} fill="none" />
      {/* arms: left on chest (blessing), right holds the attribute */}
      <path d={`M-40 -210 Q-80 -170 ${-50 + bless * 20} ${-150 - bless * 40}`} stroke={L.skin} strokeWidth={22} strokeLinecap="round" fill="none" />
      <circle cx={-50 + bless * 20} cy={-150 - bless * 40} r={14} fill={L.skin} />
      <path d="M40 -210 Q70 -180 60 -150" stroke={L.skin} strokeWidth={22} strokeLinecap="round" fill="none" />
      <Attr kind={L.attr} />
      {/* head */}
      {L.head === "elephant" ? (
        <g>
          <ellipse cx={-52} cy={-270} rx={34} ry={44} fill={shadeHex(L.skin, -0.08)} />
          <ellipse cx={52} cy={-270} rx={34} ry={44} fill={shadeHex(L.skin, -0.08)} />
          <ellipse cx={0} cy={-276} rx={46} ry={50} fill={L.skin} />
          <path d="M0 -250 Q-6 -200 20 -186" stroke={L.skin} strokeWidth={20} fill="none" strokeLinecap="round" />
          <circle cx={-16} cy={-284} r={5} fill={C.ink} />
          <circle cx={16} cy={-284} r={5} fill={C.ink} />
        </g>
      ) : (
        <g>
          <rect x={-12} y={-244} width={24} height={20} fill={L.skin} />
          <ellipse cx={0} cy={-278} rx={40} ry={44} fill={L.skin} />
          {L.head === "monkey" && <ellipse cx={0} cy={-262} rx={28} ry={22} fill="#F2C9A0" />}
          <path d="M-18 -284 q8 -6 14 0 M6 -284 q8 -6 14 0" stroke={C.ink} strokeWidth={3.5} fill="none" />
          <path d="M-10 -258 q10 8 20 0" stroke={C.ink} strokeWidth={3} fill="none" />
          <path d="M0 -312 v10" stroke={C.red} strokeWidth={5} />
        </g>
      )}
      <Crown kind={L.crown} frame={frame} />
    </g>
  );
};

const shadeHex = (hex: string, amt: number) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + 255 * amt)));
  return `#${[f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};

/** Scalloped "dream / thought" bubble with stars inside. */
const Bubble: React.FC<{ x: number; y: number; r: number; children?: React.ReactNode; pop: number }> = ({ x, y, r, children, pop }) => (
  <g transform={`translate(${x} ${y}) scale(${pop})`}>
    {Array.from({ length: 20 }, (_, i) => {
      const a = (i / 20) * Math.PI * 2;
      return <circle key={i} cx={Math.cos(a) * r * 1.08} cy={Math.sin(a) * r * 1.08} r={r * 0.13} fill={C.cream} />;
    })}
    <circle r={r * 1.04} fill={C.cream} />
    <circle r={r * 0.92} fill="url(#bubbleSky)" />
    <clipPath id="bubbleClip">
      <circle r={r * 0.92} />
    </clipPath>
    <g clipPath="url(#bubbleClip)">{children}</g>
  </g>
);

const Scroll: React.FC<{ x: number; y: number; s: number; rot: number }> = ({ x, y, s, rot }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <rect x={-120} y={-170} width={240} height={330} fill="#FBF4E2" stroke={C.gold} strokeWidth={6} />
    <rect x={-100} y={-150} width={200} height={290} fill="none" stroke={C.red} strokeWidth={3} />
    {Array.from({ length: 30 }, (_, i) => {
      const cx = -70 + (i % 5) * 35;
      const cy = -120 + Math.floor(i / 5) * 42;
      return i === 12 ? <g key={i}><circle cx={cx} cy={cy} r={16} fill="none" stroke={C.gold} strokeWidth={4} /><circle cx={cx} cy={cy} r={8} fill={C.red} /></g> : <path key={i} d={`M${cx} ${cy - 8} l6 8 l-6 8 l-6 -8 Z`} fill={[C.red, "#2E8B57", "#1E5FA8", C.gold][i % 4]} />;
    })}
    <rect x={-140} y={-186} width={280} height={22} rx={11} fill={C.gold} />
    <path d="M60 160 v60 l14 -12 l14 12 v-60 Z" fill={C.gold} />
  </g>
);

const Hand: React.FC<{ x: number; y: number; s: number; rot: number; skin?: string }> = ({ x, y, s, rot, skin = C.skin }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <path d="M-40 260 L-30 0 Q-40 -60 -20 -70 L-14 -120 Q-4 -132 6 -120 L10 -80 L18 -130 Q28 -140 36 -128 L34 -70 L46 -110 Q56 -118 62 -106 L54 -40 Q70 -60 80 -50 Q86 -40 70 -10 L40 40 L40 260 Z" fill={skin} stroke="#8E5A36" strokeWidth={4} />
    <path d="M-36 220 H40" stroke={C.gold} strokeWidth={10} />
    <path d="M-36 236 H40" stroke={C.red} strokeWidth={6} />
  </g>
);

const Diya: React.FC<{ x: number; y: number; s: number; frame: number }> = ({ x, y, s, frame }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <circle cy={-30} r={90} fill="url(#diyaGlow)" opacity={0.8 + 0.2 * Math.sin(frame / 5)} />
    <path d="M-44 0 Q0 34 44 0 Z" fill="#C9783A" stroke="#8E4E22" strokeWidth={3} />
    <path d={`M0 -48 Q14 -22 0 -4 Q-14 -22 0 -48`} fill="#FFD23A" transform={`rotate(${Math.sin(frame / 4) * 6} 0 -4)`} />
  </g>
);

const Murtis: React.FC<{ x: number; y: number; s: number }> = ({ x, y, s }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {[
      ["#4E7FA6", "#F2C230"],
      ["#E8B48A", "#C0392B"],
      ["#4E8A6A", "#F2C230"],
    ].map(([sk, dh], i) => (
      <g key={i} transform={`translate(${(i - 1) * 60} 0)`}>
        <rect x={-18} y={-80} width={36} height={80} rx={10} fill={dh} />
        <circle cy={-100} r={18} fill={sk} />
        <path d="M-14 -116 L-12 -136 L0 -126 L12 -136 L14 -116 Z" fill={C.gold} />
      </g>
    ))}
    <rect x={-110} y={0} width={220} height={16} fill={C.gold} />
  </g>
);

// ------------------------------------------------------------------ the shot
export const DevotionalShot: React.FC<{ sc: DevotionalScene; W: number; H: number }> = ({ sc, W, H }) => {
  const frame = useCurrentFrame();
  const { durationInFrames: d, fps } = useVideoConfig();
  const u = Math.min(W / 1080, H / 1920) * (W > H ? 1.4 : 1);
  const gy = H * 0.78;
  const t = frame / d;
  // camera: every shot moves, and moves differently from its neighbour
  const cam = sc.camera ?? "push";
  const ease = (x: number) => 1 - Math.pow(1 - x, 2);
  const zoom = cam === "push" ? 1 + 0.16 * ease(t) : cam === "pull" ? 1.2 - 0.18 * ease(t) : cam === "close" ? 1.34 + 0.08 * t : cam === "rise" ? 1.12 : 1.1;
  const camX = cam === "drift" ? interpolate(t, [0, 1], [-W * 0.04, W * 0.04]) : 0;
  const camY = cam === "rise" ? interpolate(ease(t), [0, 1], [H * 0.05, -H * 0.03]) : cam === "close" ? -H * 0.1 : 0;
  const pop = spring({ frame: frame - 8, fps, config: { damping: 13 } });
  const light = sc.light ?? (sc.backdrop === "sunrise" ? "sun" : "moon");
  const deity = sc.deity !== "none" && sc.action !== "deity-enter" ? sc.deity : null;
  const at = sc.deityAt ?? "cloud";
  const devX = sc.backdrop === "shrine" ? W * 0.3 : at === "cloud" || at === "beside" ? W * 0.3 : W * 0.24;
  const props = sc.props ?? [];
  const scrollMode = sc.scroll ?? "none";
  const bless = spring({ frame: frame - d * 0.4, fps, config: { damping: 14 } });

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <Defs />
      <g transform={`translate(${W / 2 + camX} ${H / 2 + camY}) scale(${zoom}) translate(${-W / 2} ${-H / 2})`}>
        <Backdrop b={sc.backdrop} W={W} H={H} frame={frame} light={light} />
        {/* murtis / diya inside the shrine arch */}
        {sc.backdrop === "shrine" && props.includes("murtis") && <Murtis x={W * 0.62} y={H * 0.62} s={u * 0.9} />}
        {sc.backdrop === "shrine" && props.includes("murtis") && <Diya x={W * 0.48} y={H * 0.62} s={u * 0.5} frame={frame} />}

        {/* deity */}
        {deity && at === "cloud" && (
          <g opacity={pop}>
            {sc.attendant && (
              <g>
                <Cloud x={W * 0.27} y={gy - H * 0.02} s={u * 0.85} />
                <Deity id={deity} x={W * 0.27} y={gy - H * 0.035} s={u * 0.6} frame={frame + 30} />
              </g>
            )}
            <Cloud x={W * 0.68} y={gy} s={u * 1.05} />
            <Deity id={deity} x={W * 0.68} y={gy - H * 0.02} s={u * 1.05} frame={frame} bless={bless} />
          </g>
        )}
        {deity && at === "moon" && (
          <g opacity={pop}>
            <Cloud x={W * 0.4} y={gy + H * 0.02} s={u * 1.1} />
            <Cloud x={W * 0.62} y={gy - H * 0.01} s={u * 1.2} />
            <Deity id={deity} x={W * 0.56} y={gy - H * 0.03} s={u * 1.0} frame={frame} bless={bless} />
          </g>
        )}
        {deity && at === "arch" && (
          <g opacity={pop}>
            <Deity id={deity} x={W * 0.62} y={H * 0.63} s={u * 0.55} frame={frame} />
          </g>
        )}

        {/* devotee (actions with their own figure replace it) */}
        {sc.action && ["place-diya", "offer-bhog", "sweep", "bathe", "arghya"].includes(sc.action) ? null : sc.devotee === "sleep" ? (
          <Devotee action="sleep" look={sc.devoteeLook ?? "male"} x={W * 0.32} y={gy} s={u * 0.95} frame={frame} />
        ) : sc.devotee === "pray-close" ? (
          <Devotee action="pray-close" look={sc.devoteeLook ?? "male"} x={W * 0.3} y={H * 1.02} s={u} frame={frame} />
        ) : sc.devotee !== "none" ? (
          <g>
            {sc.backdrop === "shrine" && (
              <g>
                <rect x={devX - 180 * u} y={gy - 70 * u} width={380 * u} height={22 * u} fill={C.wood} />
                {[-170, 180].map((lx) => <rect key={lx} x={devX + lx * u} y={gy - 50 * u} width={14 * u} height={60 * u} fill={C.wood} />)}
              </g>
            )}
            {(at === "cloud" || at === "moon") && deity && sc.backdrop !== "shrine" && <Cloud x={devX} y={gy + 10 * u} s={u * 0.9} />}
            <Devotee action={sc.devotee} look={sc.devoteeLook ?? "male"} x={devX} y={sc.backdrop === "shrine" ? gy - 70 * u : gy} s={u * 0.95} frame={frame} />
          </g>
        ) : null}

        {/* dream / thought bubble with the deity inside */}
        {deity && at === "bubble" && (
          <g>
            {[0, 1, 2].map((i) => {
              const p = spring({ frame: frame - 4 - i * 5, fps, config: { damping: 12 } });
              const bx = (sc.devotee === "sleep" ? W * 0.18 : devX + 60 * u) + i * 40 * u;
              const by = (sc.devotee === "sleep" ? gy - 160 * u : gy - 300 * u) - i * 50 * u;
              return <circle key={i} cx={bx} cy={by} r={(10 + i * 6) * u * p} fill={C.cream} />;
            })}
            <Bubble x={W * (sc.devotee === "sleep" ? 0.5 : 0.66)} y={H * (sc.devotee === "sleep" ? 0.42 : 0.47)} r={W * 0.18} pop={spring({ frame: frame - 14, fps, config: { damping: 12 } })}>
              <Deity id={deity} x={0} y={W * 0.16} s={u * 0.62} frame={frame} />
            </Bubble>
          </g>
        )}

        {/* props on the ground */}
        {props.includes("shivling") && (
          <g transform={`translate(${W * 0.62} ${gy - 4}) scale(${u * 1.1})`}>
            {/* jalhari (base with spout) */}
            <path d="M-130 0 Q-140 -40 -100 -46 H100 Q150 -50 210 -40 Q220 -30 200 -24 H110 Q130 -6 120 0 Z" fill="#3A3A44" stroke="#22222A" strokeWidth={4} />
            <ellipse cx={0} cy={-46} rx={100} ry={18} fill="#4A4A56" />
            {/* lingam */}
            <path d="M-46 -46 V-150 Q-46 -200 0 -200 Q46 -200 46 -150 V-46 Z" fill="#2E2E38" stroke="#1C1C24" strokeWidth={4} />
            {[0, 1, 2].map((i) => <path key={i} d={`M-30 ${-150 + i * 12} Q0 ${-158 + i * 12} 30 ${-150 + i * 12}`} stroke="#F4F1EA" strokeWidth={5} fill="none" />)}
            <circle cx={0} cy={-138} r={6} fill={C.red} />
            {/* bel leaves + flowers */}
            {[-40, 0, 40].map((a, i) => <path key={i} transform={`translate(${-10 + i * 12} -196) rotate(${a})`} d="M0 0 Q-12 -22 0 -40 Q12 -22 0 0" fill="#4E8A52" stroke="#2F5E34" strokeWidth={2} />)}
            <circle cx={-60} cy={-52} r={10} fill="#F2A93B" />
            <circle cx={60} cy={-52} r={10} fill="#E2483A" />
          </g>
        )}
        {props.includes("jal") && (
          <g>
            <g transform={`translate(${W * 0.62 + 70 * u} ${gy - 330 * u}) rotate(-35) scale(${u})`}>
              <path d="M-40 0 Q-50 60 0 70 Q50 60 40 0 Z" fill="#C9783A" stroke="#8E4E22" strokeWidth={3} />
              <ellipse cx={0} cy={0} rx={42} ry={10} fill="#B06A30" />
            </g>
            <path d={`M${W * 0.62 + 40 * u} ${gy - 300 * u} Q${W * 0.62 + 10 * u} ${gy - 260 * u} ${W * 0.62} ${gy - 205 * u}`} stroke="#9FD3F0" strokeWidth={8 * u} fill="none" strokeDasharray={`${18 * u} ${8 * u}`} strokeDashoffset={-frame * 3} opacity={0.9} />
          </g>
        )}
        {props.includes("tulsi") && (
          <g transform={`translate(${W * 0.84} ${gy - 4}) scale(${u})`}>
            <path d="M-60 0 L-70 -90 H70 L60 0 Z" fill="#C0612B" stroke="#7A3A1E" strokeWidth={4} />
            {Array.from({ length: 9 }, (_, i) => <ellipse key={i} cx={-40 + (i % 3) * 40} cy={-110 - Math.floor(i / 3) * 28} rx={16} ry={10} fill="#4E8A52" />)}
          </g>
        )}
        {props.includes("shankh") && (
          <g transform={`translate(${W * 0.16} ${gy - 20 * u}) scale(${u})`}>
            <path d="M-60 0 Q-70 -50 -10 -60 Q60 -60 70 -20 Q40 -10 20 10 Q-20 20 -60 0 Z" fill="#F6EEDC" stroke="#C9B48A" strokeWidth={4} />
            <path d="M-30 -30 Q10 -44 40 -24" stroke="#C9B48A" strokeWidth={4} fill="none" />
          </g>
        )}
        {props.includes("diya") && <Diya x={W * 0.84} y={gy - 4} s={u * 0.7} frame={frame} />}
        {props.includes("kalash") && (
          <g transform={`translate(${W * 0.52} ${gy - 6}) scale(${u})`}>
            <ellipse cx={0} cy={-50} rx={52} ry={50} fill="#E0A93A" stroke="#B07A22" strokeWidth={4} />
            <rect x={-26} y={-112} width={52} height={22} fill="#E0A93A" />
            {[-30, 0, 30].map((a) => <path key={a} transform={`rotate(${a} 0 -112)`} d="M0 -112 q-14 -40 0 -70 q14 30 0 70" fill="#4E8A52" />)}
            <circle cy={-150} r={20} fill="#B9662E" />
          </g>
        )}
        {props.includes("lotus") && (
          <g transform={`translate(${W * 0.82} ${gy + 60 * u}) scale(${u})`}>
            {[-60, -30, 0, 30, 60].map((a) => <path key={a} transform={`rotate(${a} 0 20)`} d="M0 20 Q-20 -14 0 -50 Q20 -14 0 20" fill="#F7A1C4" stroke="#C2185B" strokeWidth={2} />)}
          </g>
        )}
        {props.includes("bell") && (
          <g transform={`translate(${W * 0.85} ${H * 0.3}) rotate(${Math.sin(frame / 6) * 14}) scale(${u})`}>
            <path d="M0 -120 V-60" stroke={C.gold} strokeWidth={6} />
            <path d="M-50 40 Q-50 -66 0 -66 Q50 -66 50 40 Z" fill={C.gold} stroke="#B9851E" strokeWidth={4} />
            <circle cy={52} r={12} fill="#B9851E" />
          </g>
        )}
        {props.includes("mala") && <circle cx={devX + 70 * u} cy={gy - 120 * u} r={34 * u} fill="none" stroke="#8B3A1E" strokeWidth={10 * u} strokeDasharray={`${8 * u} ${5 * u}`} />}
        {props.includes("flowers") &&
          Array.from({ length: 14 }, (_, i) => {
            const fy = ((frame * (1.5 + seeded(i) * 1.5) + seeded(i + 3) * H) % (H * 0.8)) + H * 0.05;
            return <circle key={i} cx={seeded(i + 20) * W + Math.sin(frame / 10 + i) * 20} cy={fy} r={10 * u} fill={i % 2 ? "#F2A93B" : "#E2483A"} opacity={0.85} />;
          })}

        {sc.action && sc.action !== "none" && <ActionLayer action={sc.action} deity={sc.deity} W={W} H={H} frame={frame} u={u} />}

        {/* the "save this reel" scroll */}
        {scrollMode === "hand" && (
          <g>
            <Scroll x={W * 0.52} y={H * 0.46 - (1 - pop) * 80} s={u * 1.05} rot={-4 + Math.sin(frame / 20) * 2} />
            <Hand x={W * 0.56} y={H * 0.6} s={u} rot={-6} />
            <Diya x={W * 0.16} y={H * 0.72} s={u * 0.55} frame={frame} />
          </g>
        )}
        {scrollMode === "fly" && (
          <g>
            <Scroll x={interpolate(t, [0, 1], [W * 0.45, W * 0.75])} y={interpolate(t, [0, 1], [H * 0.5, H * 0.3])} s={u * interpolate(t, [0, 1], [0.8, 0.45])} rot={interpolate(t, [0, 1], [-10, 25])} />
            {Array.from({ length: 8 }, (_, i) => <circle key={i} cx={interpolate(t, [0, 1], [W * 0.4, W * 0.7]) - i * 26 * u} cy={interpolate(t, [0, 1], [H * 0.55, H * 0.36]) + i * 14 * u} r={4 * u} fill="#FFF3D0" opacity={1 - i / 8} />)}
            <Hand x={W * 0.2} y={H * 0.9} s={u} rot={30} />
          </g>
        )}
        {scrollMode === "two-hands" && (
          <g>
            <g transform={`translate(${W / 2} ${H * 0.66 + (1 - pop) * 60}) rotate(90) scale(${u * 1.15})`}>
              <Scroll x={0} y={0} s={1} rot={0} />
            </g>
            <Hand x={W * 0.2} y={H * 0.8} s={u * 0.95} rot={-14} />
            <Hand x={W * 0.8} y={H * 0.8} s={u * 0.95} rot={14} skin={C.skin} />
          </g>
        )}
      </g>
    </svg>
  );
};

/** Folk border: thin saffron double line with tiny cream diamonds and red corner dots. */
export const BhaktiBorder: React.FC<{ W: number; H: number }> = ({ W, H }) => {
  const m = Math.min(W, H) * 0.022;
  const per = 2 * (W + H - 4 * m);
  const n = Math.round(per / 34);
  const pt = (p: number): [number, number] => {
    const w = W - 2 * m;
    const h = H - 2 * m;
    if (p < w) return [m + p, m];
    if (p < w + h) return [W - m, m + p - w];
    if (p < 2 * w + h) return [W - m - (p - w - h), H - m];
    return [m, H - m - (p - 2 * w - h)];
  };
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
      <rect x={m - 6} y={m - 6} width={W - 2 * m + 12} height={H - 2 * m + 12} fill="none" stroke="#C0612B" strokeWidth={4} />
      <rect x={m + 6} y={m + 6} width={W - 2 * m - 12} height={H - 2 * m - 12} fill="none" stroke="#E8A13A" strokeWidth={3} />
      {Array.from({ length: n }, (_, i) => {
        const [x, y] = pt((i / n) * per);
        return <path key={i} d={`M${x} ${y - 5} l5 5 l-5 5 l-5 -5 Z`} fill="#FFF3D0" />;
      })}
      {[
        [m, m],
        [W - m, m],
        [m, H - m],
        [W - m, H - m],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={9} fill="#D2452E" stroke="#F2B33D" strokeWidth={3} />
      ))}
    </svg>
  );
};

/**
 * Devotional captions: the spoken line itself in Devanagari, shown a phrase (≤7 words) at a time,
 * white, with the key word in saffron-gold, centred near the top. Gentle fade, no word slams.
 */
export const BhaktiCaption: React.FC<{ vo: string; emphasis: string; words: { text: string; start: number }[]; W: number; H: number }> = ({ vo, emphasis, words, W, H }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // show what was WRITTEN (ॐ श्रीं), timed by what was SPOKEN (ओम् श्रीम्)
  const toks = vo.split(/\s+/).filter(Boolean);
  const times = toks.map((_, i) => (words.length ? (words[Math.min(words.length - 1, Math.floor((i * words.length) / toks.length))]?.start ?? 0) : i * 0.38));
  // break into phrases at punctuation or every ~6 words
  const phrases: number[][] = [];
  let cur: number[] = [];
  toks.forEach((tk, i) => {
    cur.push(i);
    if (/[,।.!?;:]$/.test(tk) || cur.length >= 6) {
      phrases.push(cur);
      cur = [];
    }
  });
  if (cur.length) phrases.push(cur);
  const now = frame / fps;
  let pi = 0;
  phrases.forEach((p, i) => {
    if ((times[p[0]!] ?? 0) <= now + 0.05) pi = i;
  });
  const phrase = phrases[pi] ?? [];
  const since = now - (times[phrase[0] ?? 0] ?? 0);
  const op = Math.min(1, since * 6 + 0.2);
  const emph = emphasis.replace(/[,।.!?"“”]/g, "").trim();
  const size = Math.round((W > H ? 0.032 : 0.052) * Math.min(W, H * 0.5625) * (W > H ? 1.6 : 1));
  return (
    <>
    {/* soft shade at the top so the line always reads, whatever is behind it */}
    <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: H * 0.3, background: "linear-gradient(rgba(20,10,30,0.55), rgba(20,10,30,0))", pointerEvents: "none" }} />
    <div style={{ position: "absolute", left: W * 0.09, right: W * 0.09, top: H * (W > H ? 0.08 : 0.135), textAlign: "center", opacity: op, transform: `translateY(${(1 - op) * 8}px)` }}>
      <span style={{ fontFamily: "'Noto Sans Devanagari', 'Mukta', Inter, sans-serif", fontWeight: 600, fontSize: size, lineHeight: 1.45, color: "#FFF6E3", textShadow: "0 3px 12px rgba(0,0,0,0.45)" }}>
        {phrase.map((i) => {
          const w = toks[i]!;
          const hit = emph && w.replace(/[,।.!?"“”]/g, "") === emph;
          return (
            <span key={i} style={{ color: hit ? "#F2A93B" : undefined }}>
              {w}{" "}
            </span>
          );
        })}
      </span>
    </div>
    </>
  );
};
