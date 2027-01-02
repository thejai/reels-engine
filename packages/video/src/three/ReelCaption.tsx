import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export type CaptionCue = {
  /** frame the cue starts */
  from: number;
  /** small white setup line */
  top: string;
  /** big punch line (empty = only the top line yet) */
  punch?: string;
  /** frame the punch line lands */
  punchAt?: number;
  color?: "orange" | "yellow" | "green";
};

const COLORS = { orange: "#ff5a1f", yellow: "#ffc531", green: "#4ef06a" } as const;

/** Reference-style caption: small white line over a big glowing condensed line, top-left. */
export const ReelCaption: React.FC<{ cues: CaptionCue[] }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const active = [...cues].reverse().find((c) => frame >= c.from);
  if (!active) return null;
  const color = COLORS[active.color ?? "orange"];
  const punchAt = active.punchAt ?? active.from;
  const p = spring({ frame: frame - punchAt, fps, config: { damping: 10, stiffness: 320, mass: 0.45 } });
  const topIn = interpolate(frame - active.from, [0, 1], [0.6, 1], { extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", top: 150, left: 64, right: 64, fontFamily: "Anton, Impact, sans-serif", textTransform: "uppercase" }}>
      <div style={{ fontSize: 54, color: "#fff", letterSpacing: "0.01em", opacity: topIn, textShadow: "0 3px 12px rgba(0,0,0,0.8)" }}>
        {active.top}
      </div>
      {active.punch && frame >= punchAt && (
        <div
          style={{
            fontSize: 132,
            lineHeight: 1.0,
            marginTop: -4,
            color,
            transform: `scale(${0.6 + p * 0.4})`,
            transformOrigin: "0% 50%",
            opacity: Math.min(1, p * 1.5),
            textShadow: `0 0 28px ${color}aa, 0 0 60px ${color}55, 0 6px 14px rgba(0,0,0,0.85)`,
            WebkitTextStroke: "2px rgba(0,0,0,0.25)",
          }}
        >
          {active.punch}
        </div>
      )}
    </div>
  );
};
