import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Caption } from "../../../components/Caption";
import { SceneShell } from "../../../components/SceneShell";
import { theme } from "../../../lib/theme";
import { sugarCrashScript as s } from "../script";

const N = 160;
const X0 = 110;
const X1 = 970;
const BASE_Y = 1140;
const AMP = 330;

/** Illustrative energy curve: a big spike after lunch, then a dip below normal. */
const curve = (t: number) =>
  0.95 * Math.exp(-(((t - 0.3) / 0.1) ** 2)) - 0.6 * Math.exp(-(((t - 0.6) / 0.11) ** 2));

const pointAt = (t: number) => ({ x: X0 + t * (X1 - X0), y: BASE_Y - curve(t) * AMP });

export const Graph: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = interpolate(frame, [18, 150], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.quad),
  });
  const count = Math.max(2, Math.round(progress * N));
  const pts = Array.from({ length: count }, (_, i) => pointAt((i / N) * 1));
  const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const head = pts[pts.length - 1] ?? pointAt(0);

  const label = (text: string, t: number, dy: number, color: string, showAt: number) => {
    const p = spring({ frame: frame - Math.round(18 + showAt * 132), fps, config: { damping: 12 } });
    if (progress < showAt) return null;
    const { x, y } = pointAt(t);
    return (
      <div
        style={{
          position: "absolute",
          left: Math.min(Math.max(x - 200, 60), 620),
          width: 400,
          top: y + dy,
          textAlign: "center",
          whiteSpace: "nowrap",
          fontFamily: theme.font,
          fontWeight: 800,
          fontSize: 50,
          color,
          opacity: p,
          transform: `scale(${0.7 + p * 0.3})`,
        }}
      >
        {text}
      </div>
    );
  };

  return (
    <SceneShell>
      <div style={{ position: "absolute", top: 250, left: 70, right: 70 }}>
        <Caption text={s.graph.title} fontSize={104} weight={900} />
      </div>
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
        <defs>
          <linearGradient id="energy" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor={theme.white} />
            <stop offset="0.3" stopColor={theme.yellow} />
            <stop offset="0.6" stopColor={theme.red} />
            <stop offset="1" stopColor={theme.purple} />
          </linearGradient>
        </defs>
        <line x1={X0} x2={X1} y1={BASE_Y} y2={BASE_Y} stroke="rgba(255,255,255,0.3)" strokeWidth={4} strokeDasharray="14 14" />
        <text x={X0} y={BASE_Y - 22} textAnchor="start" fill={theme.muted} fontFamily={theme.font} fontSize={34} fontWeight={600}>
          {s.graph.baseline}
        </text>
        <path d={d} fill="none" stroke="url(#energy)" strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={head.x} cy={head.y} r={20} fill={theme.white} />
        <circle cx={head.x} cy={head.y} r={34} fill="none" stroke={theme.white} strokeOpacity={0.35} strokeWidth={6} />
      </svg>
      {label(s.graph.labels.lunch, 0.08, 40, theme.white, 0.02)}
      {label(s.graph.labels.spike, 0.3, -120, theme.yellow, 0.28)}
      {label(s.graph.labels.crash, 0.6, 50, theme.red, 0.58)}
      {label(s.graph.labels.after, 0.85, -110, theme.lilac, 0.82)}
    </SceneShell>
  );
};
