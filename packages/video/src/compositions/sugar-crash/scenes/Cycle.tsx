import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Caption } from "../../../components/Caption";
import { SceneShell } from "../../../components/SceneShell";
import { theme } from "../../../lib/theme";
import { sugarCrashScript as s } from "../script";

const CX = 540;
const CY = 1020;
const R = 290;
const COLORS = [theme.white, theme.yellow, theme.red, theme.lilac];

export const Cycle: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ringProgress = interpolate(frame, [20, 100], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const circumference = 2 * Math.PI * R;
  // a dot that laps the loop faster and faster: the cycle feeding itself
  const lap = frame > 100 ? ((frame - 100) / 110) ** 1.6 * 3 : 0;
  const dotAngle = -Math.PI / 2 + lap * 2 * Math.PI;

  return (
    <SceneShell>
      <div style={{ position: "absolute", top: 240, left: 60, right: 60 }}>
        <Caption text={s.cycle.line} fontSize={78} />
      </div>
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
        <circle
          cx={CX}
          cy={CY}
          r={R}
          fill="none"
          stroke={theme.purple}
          strokeWidth={10}
          strokeDasharray={`${circumference * ringProgress} ${circumference}`}
          transform={`rotate(-90 ${CX} ${CY})`}
          strokeLinecap="round"
          opacity={0.8}
        />
        {frame > 100 && (
          <circle cx={CX + Math.cos(dotAngle) * R} cy={CY + Math.sin(dotAngle) * R} r={22} fill={theme.yellow} />
        )}
      </svg>
      <div
        style={{
          position: "absolute",
          left: CX - 160,
          top: CY - 80,
          width: 320,
          textAlign: "center",
          whiteSpace: "pre-line",
          fontFamily: theme.font,
          fontWeight: 800,
          fontSize: 54,
          lineHeight: 1.1,
          color: theme.muted,
          transform: `rotate(${frame > 100 ? Math.sin(frame / 4) * 2 : 0}deg)`,
        }}
      >
        {s.cycle.center}
      </div>
      {s.cycle.nodes.map((node, i) => {
        const angle = -Math.PI / 2 + (i * Math.PI) / 2;
        const p = spring({ frame: frame - 20 - i * 20, fps, config: { damping: 12 } });
        const active = frame > 100 && Math.floor(((lap % 1) + 1) * 4 + 0.5) % 4 === i;
        return (
          <div
            key={node}
            style={{
              position: "absolute",
              left: CX + Math.cos(angle) * R - 170,
              top: CY + Math.sin(angle) * R - 48,
              width: 340,
              height: 96,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 48,
              background: active ? COLORS[i] : "#1b1328",
              border: `4px solid ${COLORS[i]}`,
              color: active ? "#120b1c" : COLORS[i],
              fontFamily: theme.font,
              fontWeight: 800,
              fontSize: 42,
              transform: `scale(${p * (active ? 1.08 : 1)})`,
            }}
          >
            {node}
          </div>
        );
      })}
      <div style={{ position: "absolute", top: 1420, left: 60, right: 60 }}>
        <Caption text={s.cycle.footer} delay={120} fontSize={84} weight={900} />
      </div>
    </SceneShell>
  );
};
