import { asset } from "../../lib/asset";
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { SceneInfo } from "../../engine/types";
import { seeded } from "../../lib/random";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const SAREES = ["#e94b6a", "#7b5cd6", "#f08a24", "#2aa3a3", "#e0b21e", "#d6336c"];
const RED = "#e0262f";
const NAVY = "#1b2235";

const Paper: React.FC<{ children: React.ReactNode; tint?: string }> = ({ children, tint = "#f6e9dc" }) => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 40%, #fff8f0 0%, ${tint} 85%)` }}>{children}</AbsoluteFill>
);

/** Small woman-in-saree icon. */
const Woman: React.FC<{ x: number; y: number; s: number; color: string; on: boolean }> = ({ x, y, s, color, on }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} opacity={on ? 1 : 0.22}>
    <circle cx="0" cy="-58" r="13" fill="#b9795a" />
    <path d="M-13 -66 Q0 -84 13 -66 Q12 -50 9 -46 L-9 -46 Q-12 -50 -13 -66 Z" fill="#2a1a12" />
    <path d="M-16 -44 L16 -44 L22 0 L-22 0 Z" fill={color} />
    <path d="M-22 0 L22 0 L26 40 L-26 40 Z" fill={on ? color : "#999"} opacity={0.85} />
    <path d="M-16 -44 L20 -10" stroke="#ffd27a" strokeWidth="5" />
  </g>
);

const Label: React.FC<{ text: string; x: number; y: number; dark?: boolean; delay?: number }> = ({ text, x, y, dark = true, delay = 0 }) => {
  const f = useCurrentFrame();
  const s = spring({ frame: f - delay, fps: 30, config: { damping: 12 } });
  return (
    <div style={{ position: "absolute", left: x, top: y, transform: `translate(-50%,-50%) scale(${s})`, background: dark ? NAVY : "#fff", color: dark ? "#fff" : NAVY, fontFamily: "Inter", fontWeight: 800, fontSize: 36, padding: "10px 22px", borderRadius: 10, boxShadow: "0 6px 18px rgba(0,0,0,0.25)", textTransform: "uppercase", whiteSpace: "nowrap" }}>
      {text}
    </div>
  );
};

export const InfoScene: React.FC<{ spec: SceneInfo }> = ({ spec }) => {
  const frame = useCurrentFrame();
  const { durationInFrames: d } = useVideoConfig();
  switch (spec.kind) {
    case "ig-crowd": {
      const cols = 10;
      const rows = 12;
      const onCount = Math.round(interpolate(frame, [6, Math.min(d - 6, 40)], [0, (spec.percent / 100) * cols * rows], clamp));
      const pct = Math.round(interpolate(frame, [6, Math.min(d - 6, 40)], [0, spec.percent], clamp));
      return (
        <Paper>
          <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
            {Array.from({ length: cols * rows }, (_, i) => (
              <Woman key={i} x={110 + (i % cols) * 96} y={620 + Math.floor(i / cols) * 104} s={0.95} color={SAREES[i % SAREES.length]!} on={i < onCount} />
            ))}
          </svg>
          <div style={{ position: "absolute", top: 330, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
            <div style={{ background: RED, color: "#fff", fontFamily: "Anton", fontSize: 150, padding: "0 46px", borderRadius: 12, boxShadow: "0 10px 30px rgba(224,38,47,0.4)" }}>{pct}%</div>
          </div>
          <div style={{ position: "absolute", top: 1880 - 520, left: 0, right: 0, textAlign: "center" }}>
            <Label text={spec.label} x={540} y={0} />
          </div>
        </Paper>
      );
    }
    case "ig-title": {
      const s = spring({ frame, fps: 30, config: { damping: 10, stiffness: 200 } });
      return (
        <AbsoluteFill style={{ background: NAVY }}>
          <div style={{ position: "absolute", top: 700, left: -40, right: -40, height: 320, background: RED, transform: `rotate(-6deg) scaleX(${s})`, boxShadow: "0 20px 50px rgba(0,0,0,0.5)" }} />
          {Array.from({ length: 18 }, (_, i) => (
            <div key={i} style={{ position: "absolute", left: ((seeded(i) * 1080 + frame * (3 + seeded(i + 3) * 5)) % 1200) - 60, top: 730 + seeded(i + 7) * 240, width: 46, height: 46, borderRadius: "50%", background: "radial-gradient(circle at 35% 35%, #ff8a8a, #b3121b)", transform: "rotate(-6deg)" }} />
          ))}
          <div style={{ position: "absolute", top: 780, left: 0, right: 0, textAlign: "center", fontFamily: "Anton", fontSize: 140, color: "#fff", transform: `rotate(-6deg) scale(${0.7 + s * 0.3})`, textShadow: "0 8px 24px rgba(0,0,0,0.5)" }}>{spec.text}</div>
          {spec.sub && <Label text={spec.sub} x={540} y={1200} dark={false} delay={8} />}
        </AbsoluteFill>
      );
    }
    case "ig-flow": {
      const n = spec.stages.length;
      return (
        <Paper tint="#f3d9d2">
          <div style={{ position: "absolute", top: 520, left: 0, right: 0, height: 120, background: RED, opacity: 0.85 }} />
          <div style={{ position: "absolute", top: 552, left: 0, right: 0, textAlign: "center", fontFamily: "Inter", fontWeight: 800, color: "#fff", fontSize: 40, letterSpacing: 4 }}>BLOOD →</div>
          <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
            <rect x="60" y="1120" width="960" height="40" rx="20" fill="#5a5f70" />
            {Array.from({ length: 26 }, (_, i) => {
              const u = (seeded(i) + frame * 0.01) % 1;
              const up = seeded(i + 5) < 0.25; // a few get absorbed upward
              const x = 80 + u * 920;
              const y = up && u > 0.45 ? 1140 - (u - 0.45) * 900 : 1100 - (i % 3) * 18;
              return <circle key={i} cx={x} cy={Math.max(600, y)} r="16" fill={up ? "#e0b21e" : "#8a8f9e"} stroke="#fff" strokeWidth="3" />;
            })}
            {spec.stages.map((st, i) => (
              <g key={st}>
                <rect x={90 + i * (900 / n)} y="1210" width={900 / n - 30} height="110" rx="14" fill={NAVY} opacity={interpolate(frame, [i * 6, i * 6 + 8], [0, 1], clamp)} />
                <text x={90 + i * (900 / n) + (900 / n - 30) / 2} y="1278" textAnchor="middle" fill="#fff" fontFamily="Inter" fontWeight="800" fontSize="34">{st.toUpperCase()}</text>
              </g>
            ))}
          </svg>
          {spec.absorbed && (
            <div style={{ position: "absolute", left: 80, top: 1400, background: NAVY, color: "#4ade80", fontFamily: "Inter", fontWeight: 800, fontSize: 44, padding: "20px 28px", borderRadius: 14 }}>{spec.absorbed}</div>
          )}
        </Paper>
      );
    }
    case "ig-plate": {
      const cols = ["#4f9a3c", "#e0a630", "#e2b97a", "#c0392b"];
      return (
        <Paper>
          <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
            <ellipse cx="540" cy="1050" rx="420" ry="170" fill="#e4e9ee" />
            <ellipse cx="540" cy="1040" rx="340" ry="130" fill="#fbfcfd" />
            {spec.items.slice(0, 4).map((_, i) => {
              const s = spring({ frame: frame - i * 6, fps: 30, config: { damping: 12 } });
              return <ellipse key={i} cx={360 + i * 120} cy={1035 + (i % 2) * 25} rx={70 * s} ry={34 * s} fill={cols[i]} />;
            })}
          </svg>
          {spec.items.slice(0, 4).map((it, i) => <Label key={it} text={it} x={360 + i * 120} y={i % 2 ? 1180 : 900} delay={8 + i * 6} />)}
        </Paper>
      );
    }
    case "ig-compare": {
      const hit = spring({ frame: frame - 18, fps: 30, config: { damping: 9 } });
      const side = (label: string, x: number, good: boolean) => (
        <div style={{ position: "absolute", left: x, top: 700, width: 420, height: 560, borderRadius: 28, background: "#fff", boxShadow: "0 12px 40px rgba(0,0,0,0.15)", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 30 }}>
          <div style={{ fontFamily: "Inter", fontWeight: 900, fontSize: 56, color: NAVY, textAlign: "center", padding: 20 }}>{label}</div>
          <div style={{ fontSize: 120, fontFamily: "Anton", color: good ? "#16a34a" : RED, transform: `scale(${hit})` }}>{good ? "✓" : "✗"}</div>
        </div>
      );
      return (
        <Paper>
          {side(spec.left, 80, spec.winner === "left")}
          {side(spec.right, 580, spec.winner === "right")}
          <div style={{ position: "absolute", top: 940, left: 470, width: 140, height: 140, borderRadius: "50%", background: RED, color: "#fff", fontFamily: "Anton", fontSize: 64, display: "flex", alignItems: "center", justifyContent: "center" }}>VS</div>
        </Paper>
      );
    }
    case "ig-product": {
      const s = spring({ frame, fps: 30, config: { damping: 13 } });
      return (
        <Paper tint="#efe0f7">
          <div style={{ position: "absolute", left: 0, right: 0, top: 560 + (1 - s) * 200, display: "flex", justifyContent: "center" }}>
            <Img src={asset(spec.productImage)} style={{ height: 760, filter: "drop-shadow(0 30px 40px rgba(80,30,120,0.35))", transform: `rotate(${(1 - s) * -12}deg)` }} />
          </div>
          <Label text="1 glass · roz" x={540} y={1420} delay={10} />
        </Paper>
      );
    }
    case "ig-cta":
      return (
        <AbsoluteFill style={{ background: NAVY }}>
          {Array.from({ length: 30 }, (_, i) => <div key={i} style={{ position: "absolute", left: seeded(i) * 1080, top: (seeded(i + 1) * 1920 + frame * 4) % 1920, width: 30, height: 30, borderRadius: "50%", background: SAREES[i % SAREES.length], opacity: 0.25 }} />)}
        </AbsoluteFill>
      );
  }
};

/** Infographic caption: dark label bar with the punch word in red. */
export const InfoCaption: React.FC<{ top: string; punch?: string }> = ({ top, punch }) => {
  const f = useCurrentFrame();
  const s = spring({ frame: f, fps: 30, config: { damping: 14, stiffness: 240 } });
  return (
    <div style={{ position: "absolute", top: 160, left: 60, right: 60, display: "flex", flexDirection: "column", alignItems: "center", gap: 10, transform: `translateY(${(1 - s) * -40}px)`, opacity: s }}>
      <div style={{ background: "#fff", color: NAVY, fontFamily: "Anton", fontSize: 62, padding: "6px 26px", borderRadius: 8, boxShadow: "0 6px 20px rgba(0,0,0,0.25)", textTransform: "uppercase", textAlign: "center" }}>{top}</div>
      {punch && <div style={{ background: RED, color: "#fff", fontFamily: "Anton", fontSize: 92, padding: "4px 30px", borderRadius: 8, boxShadow: "0 8px 24px rgba(224,38,47,0.4)", textTransform: "uppercase", textAlign: "center" }}>{punch}</div>}
    </div>
  );
};
