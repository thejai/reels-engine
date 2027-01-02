import { asset } from "../../lib/asset";
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { SceneFlat } from "../../engine/types";
import { seeded } from "../../lib/random";

const C = {
  bg: "#1f3b45",
  bg2: "#163039",
  floor: "#6b4630",
  hoodie: "#e0a22a",
  jeans: "#2f56a8",
  shoe: "#e2483a",
  skin: "#f0b48a",
  hair: "#6b3b1f",
  desk: "#a66a3c",
  glass: "#bfe6ff",
  xray: "#0d1b22",
  blood: "#e2483a",
  brain: "#e7a0b0",
};
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Dark teal room with a dotted wall and wooden floor (zhscience-style). */
const Room: React.FC<{ children: React.ReactNode; zoom?: number; origin?: string }> = ({ children, zoom = 1, origin = "50% 60%" }) => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse at 40% 30%, ${C.bg} 0%, ${C.bg2} 80%)` }}>
    <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, transform: `scale(${zoom})`, transformOrigin: origin }}>
      <defs>
        <pattern id="dots" width="36" height="36" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="2" fill="rgba(255,255,255,0.05)" />
        </pattern>
        <pattern id="planks" width="1080" height="60" patternUnits="userSpaceOnUse">
          <rect width="1080" height="60" fill={C.floor} />
          <rect y="57" width="1080" height="3" fill="rgba(0,0,0,0.25)" />
        </pattern>
      </defs>
      <rect width="1080" height="1500" fill="url(#dots)" />
      <rect y="1500" width="1080" height="420" fill="url(#planks)" />
      <rect y="1492" width="1080" height="12" fill="#e9e1d4" />
      {children}
    </svg>
  </AbsoluteFill>
);

/** Side-view person at a desk. Poses animate legs/arms; x-ray reveals brain, legs or gut. */
const Person: React.FC<{ pose: Extract<SceneFlat, { kind: "fv-person" }>["pose"]; xray: string; frame: number; d: number }> = ({ pose, xray, frame, d }) => {
  const jig = pose === "jiggle" ? Math.sin(frame * 1.6) * 10 : 0;
  const slump = pose === "slump" ? interpolate(frame, [0, d * 0.6], [0, 1], clamp) : 0;
  const drink = pose === "drink" ? Math.sin(Math.min(1, frame / (d * 0.7)) * Math.PI) : 0;
  const reveal = xray !== "none" ? interpolate(frame, [4, 16], [0, 1], clamp) : 0;
  const flow = (n: number, path: (u: number) => [number, number]) =>
    Array.from({ length: n }, (_, i) => {
      const u = (seeded(i) + frame * 0.012 * (1 + seeded(i + 9))) % 1;
      const [x, y] = path(u);
      return <circle key={i} cx={x} cy={y} r={5} fill="#ffd27a" opacity={reveal} />;
    });
  return (
    <g transform={`translate(0 ${slump * 30})`}>
      {/* desk, laptop, glass */}
      <rect x="640" y="1060" width="420" height="26" rx="6" fill={C.desk} />
      <rect x="1000" y="1086" width="22" height="410" fill={C.desk} />
      <rect x="820" y="930" width="170" height="130" rx="10" fill="#d9e8ef" transform="skewX(-8)" />
      <rect x="836" y="946" width="138" height="98" rx="6" fill="#f6fbff" transform="skewX(-8)" />
      <g transform={`translate(${720 - drink * 80} ${960 - drink * 150}) rotate(${-drink * 35})`}>
        <rect width="64" height="100" rx="6" fill={C.glass} opacity={0.8} />
        <rect y="30" width="64" height="70" rx="6" fill="#8fd0f5" opacity={0.9} />
      </g>
      {/* chair */}
      <rect x="250" y="1150" width="260" height="22" rx="6" fill="#8a5a36" />
      <rect x="250" y="760" width="22" height="740" rx="6" fill="#8a5a36" />
      <rect x="488" y="1172" width="20" height="330" fill="#8a5a36" />
      {/* legs (thigh + shin), jiggling */}
      <path d={`M300 1140 L560 1150 L${575 + jig} 1460`} stroke={C.jeans} strokeWidth="92" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <ellipse cx={600 + jig} cy="1475" rx="72" ry="26" fill={C.shoe} />
      <rect x={545 + jig} y="1468" width="110" height="12" rx="6" fill="#f4efe9" />
      {/* torso hoodie, slumping forward */}
      <g transform={`rotate(${slump * 14} 330 1140)`}>
        <path d="M250 1150 C230 960 260 820 330 790 C420 760 470 830 470 960 L470 1150 Z" fill={C.hoodie} />
        {/* arm reaching the desk / glass */}
        <path d={`M420 860 C500 930 ${600 - drink * 60} ${1010 - drink * 120} ${700 - drink * 70} ${1030 - drink * 150}`} stroke={C.hoodie} strokeWidth="64" fill="none" strokeLinecap="round" />
        <circle cx={712 - drink * 70} cy={1032 - drink * 150} r="30" fill={C.skin} />
        {/* head */}
        <g transform={`translate(360 640) rotate(${slump * 18})`}>
          <rect x="-28" y="80" width="56" height="70" fill={C.skin} />
          <ellipse cx="0" cy="40" rx="105" ry="118" fill={C.skin} />
          <path d="M-105 30 C-110 -80 60 -110 100 -20 C70 -50 -10 -40 -40 0 C-60 30 -80 40 -105 30 Z" fill={C.hair} />
          <ellipse cx="62" cy="38" rx="9" ry={pose === "slump" ? 2 : 11} fill="#2a1a12" />
          <path d="M70 100 Q88 96 96 86" stroke="#9a4a3a" strokeWidth="6" fill="none" strokeLinecap="round" />
          <ellipse cx="-58" cy="52" rx="20" ry="28" fill="#e49a72" />
          {xray === "brain" && (
            <g opacity={reveal}>
              <ellipse cx="0" cy="30" rx="98" ry="110" fill={C.xray} opacity="0.85" />
              <path d="M-70 10 C-80 -60 50 -80 75 -10 C95 40 50 80 0 70 C-50 75 -75 50 -70 10 Z" fill={C.brain} />
              <path d="M-40 -20 Q-10 0 -30 30 M10 -40 Q30 -10 10 20 M40 -10 Q60 20 40 40" stroke="#c46a85" strokeWidth="6" fill="none" />
              <circle cx={Math.sin(frame / 5) * 40} cy={Math.cos(frame / 7) * 25} r={10} fill="#fff" opacity={0.5 + Math.sin(frame / 3) * 0.4} />
            </g>
          )}
        </g>
        {xray === "gut" && (
          <g opacity={reveal}>
            <path d="M270 1140 C250 980 280 860 335 830 C410 805 455 860 455 970 L455 1140 Z" fill={C.xray} opacity="0.85" />
            <path d="M300 1000 C340 960 400 980 420 1020 C380 1060 330 1050 300 1000 Z M310 1060 q30 30 60 0 q30 -30 60 0 q-30 40 -60 30 q-40 10 -60 -30" fill="#e98a6a" />
            {flow(14, (u) => [320 + u * 110, 1010 + Math.sin(u * 12) * 30])}
          </g>
        )}
      </g>
      {xray === "legs" && (
        <g opacity={reveal}>
          <path d={`M300 1140 L560 1150 L${575 + jig} 1460`} stroke={C.xray} strokeWidth="78" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity="0.85" />
          <path d={`M300 1140 L560 1150 L${575 + jig} 1460`} stroke={C.blood} strokeWidth="16" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {flow(16, (u) => (u < 0.5 ? [300 + u * 2 * 260, 1140 + u * 20] : [560 + (u - 0.5) * 2 * (15 + jig), 1150 + (u - 0.5) * 2 * 310]))}
        </g>
      )}
    </g>
  );
};

const Obj: React.FC<{ object: Extract<SceneFlat, { kind: "fv-object" }>["object"]; frame: number }> = ({ object, frame }) => {
  const s = spring({ frame, fps: 30, config: { damping: 12 } });
  return (
    <g transform={`translate(540 980) scale(${0.6 + s * 0.4})`}>
      {object === "glass" && (
        <g>
          <rect x="-120" y="-200" width="240" height="380" rx="18" fill={C.glass} opacity="0.7" />
          <rect x="-120" y={-200 + 140 - Math.sin(frame / 20) * 10} width="240" height={240 + Math.sin(frame / 20) * 10} rx="18" fill="#7fc6ef" />
          {Array.from({ length: 10 }, (_, i) => <circle key={i} cx={-90 + seeded(i) * 180} cy={150 - ((frame * 3 + i * 40) % 300)} r={6 + seeded(i + 1) * 6} fill="#fff" opacity="0.7" />)}
        </g>
      )}
      {object === "clock" && (
        <g>
          <circle r="230" fill="#f6efe2" stroke="#d9a441" strokeWidth="18" />
          {Array.from({ length: 12 }, (_, i) => <rect key={i} x="-5" y="-210" width="10" height="34" fill="#333" transform={`rotate(${i * 30})`} />)}
          <rect x="-8" y="-150" width="16" height="150" rx="8" fill="#222" transform={`rotate(${frame * 6})`} />
          <rect x="-10" y="-100" width="20" height="100" rx="8" fill="#222" transform={`rotate(${120 + frame * 0.5})`} />
          <path d={`M0 0 L0 -220 A220 220 0 0 1 ${220 * Math.sin(Math.min(frame, 60) / 60)} ${-220 * Math.cos(Math.min(frame, 60) / 60)} Z`} fill="#4ade80" opacity="0.35" />
        </g>
      )}
      {object === "brain" && (
        <g>
          <path d="M-230 0 C-250 -170 120 -230 210 -60 C270 70 140 200 0 180 C-140 200 -230 120 -230 0 Z" fill={C.brain} />
          <path d="M-150 -60 Q-80 0 -130 70 M-20 -130 Q40 -60 -10 20 M90 -70 Q150 0 100 90" stroke="#c46a85" strokeWidth="14" fill="none" strokeLinecap="round" />
          {Array.from({ length: 8 }, (_, i) => <circle key={i} cx={-160 + seeded(i) * 320} cy={-120 + seeded(i + 4) * 240} r={10} fill="#fff7c2" opacity={0.3 + 0.7 * Math.abs(Math.sin(frame / 6 + i))} />)}
        </g>
      )}
      {object === "plate" && (
        <g>
          <ellipse rx="300" ry="120" fill="#e9eef2" />
          <ellipse rx="230" ry="86" fill="#f8fafb" />
          <ellipse cx="-90" cy="-10" rx="80" ry="34" fill="#e2b97a" />
          <ellipse cx="60" cy="-20" rx="60" ry="26" fill="#e0a630" />
          <ellipse cx="120" cy="25" rx="50" ry="22" fill="#4f9a3c" />
        </g>
      )}
      {object === "phone" && (
        <g>
          <rect x="-150" y="-280" width="300" height="560" rx="40" fill="#111" />
          <rect x="-130" y="-250" width="260" height="500" rx="24" fill="#2a5b8f" />
          <rect x="-110" y={-200 + ((frame * 4) % 120)} width="220" height="120" rx="14" fill="#9fd0ff" />
        </g>
      )}
    </g>
  );
};

export const FlatScene: React.FC<{ spec: SceneFlat }> = ({ spec }) => {
  const frame = useCurrentFrame();
  const { durationInFrames: d } = useVideoConfig();
  const push = interpolate(frame, [0, d], [1.04, 1.12], clamp);
  switch (spec.kind) {
    case "fv-person":
      return (
        <Room zoom={spec.xray && spec.xray !== "none" ? push + 0.12 : push} origin={spec.xray === "brain" ? "35% 35%" : spec.xray === "legs" ? "45% 70%" : "45% 60%"}>
          <Person pose={spec.pose} xray={spec.xray ?? "none"} frame={frame} d={d} />
        </Room>
      );
    case "fv-object":
      return (
        <Room zoom={push}>
          <rect x="0" y="1180" width="1080" height="26" fill={C.desk} />
          <Obj object={spec.object} frame={frame} />
          {spec.label && (
            <text x="540" y="1400" textAnchor="middle" fill="#fff" fontFamily="Inter" fontWeight="800" fontSize="54">{spec.label}</text>
          )}
        </Room>
      );
    case "fv-stat": {
      const s = spring({ frame, fps: 30, config: { damping: 11 } });
      return (
        <Room>
          <text x="540" y="1000" textAnchor="middle" fill="#ffd27a" fontFamily="Inter" fontWeight="900" fontSize={260 * (0.6 + s * 0.4)}>{spec.value}</text>
          <text x="540" y="1130" textAnchor="middle" fill="#fff" fontFamily="Inter" fontWeight="700" fontSize="52" opacity={s}>{spec.label}</text>
        </Room>
      );
    }
    case "fv-product": {
      const s = spring({ frame, fps: 30, config: { damping: 13 } });
      return (
        <Room zoom={push}>
          <rect x="0" y="1180" width="1080" height="26" fill={C.desk} />
          <foreignObject x="300" y={560 + (1 - s) * 300} width="280" height="640">
            <Img src={asset(spec.productImage)} style={{ height: 620, filter: "drop-shadow(0 30px 30px rgba(0,0,0,0.45))" }} />
          </foreignObject>
          <g transform="translate(700 930)">
            <rect width="180" height="250" rx="14" fill={C.glass} opacity="0.7" />
            <rect y="70" width="180" height="180" rx="14" fill="#a77ddb" opacity={interpolate(frame, [10, 40], [0.2, 0.9], clamp)} />
            {Array.from({ length: 14 }, (_, i) => <circle key={i} cx={20 + seeded(i) * 140} cy={240 - ((frame * 4 + i * 30) % 190)} r={4 + seeded(i + 2) * 5} fill="#fff" opacity="0.8" />)}
          </g>
        </Room>
      );
    }
    case "fv-cta":
      return (
        <Room zoom={push}>
          <Person pose="sit" xray="none" frame={frame} d={d} />
        </Room>
      );
  }
};

/** zhscience-style caption: small centered words, the spoken word turns bold and white. */
export const FlatCaption: React.FC<{ text: string; words: { start: number }[]; fps: number }> = ({ text, words, fps }) => {
  const frame = useCurrentFrame();
  const t = frame / fps;
  const tokens = text.split(/\s+/).filter(Boolean);
  // map caption words onto spoken words proportionally
  const timeOf = (i: number) => words[Math.min(words.length - 1, Math.floor((i / tokens.length) * words.length))]?.start ?? (i * 0.3);
  const shown = tokens.filter((_, i) => timeOf(i) <= t + 0.05);
  const current = shown.length - 1;
  return (
    <div style={{ position: "absolute", top: 170, left: 90, right: 90, textAlign: "center", fontFamily: "Inter", fontSize: 52, lineHeight: 1.25, color: "rgba(255,255,255,0.75)" }}>
      {shown.map((w, i) => (
        <span key={i} style={{ fontWeight: i === current ? 800 : 500, color: i === current ? "#fff" : undefined }}>
          {w}{" "}
        </span>
      ))}
    </div>
  );
};
