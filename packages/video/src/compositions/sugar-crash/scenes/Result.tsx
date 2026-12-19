import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Caption } from "../../../components/Caption";
import { Check, Clock, Face, Sparkle } from "../../../components/icons";
import { SceneShell } from "../../../components/SceneShell";
import { theme } from "../../../lib/theme";
import { sugarCrashScript as s } from "../script";

const SPARKLES = [
  { x: 180, y: 760, size: 70, d: 20 },
  { x: 850, y: 700, size: 90, d: 26 },
  { x: 880, y: 1150, size: 60, d: 32 },
  { x: 140, y: 1180, size: 80, d: 38 },
];

export const Result: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: frame - 8, fps, config: { damping: 10 } });
  const badge = spring({ frame: frame - 22, fps, config: { damping: 9, stiffness: 200 } });

  return (
    <SceneShell>
      <div style={{ position: "absolute", top: 250, left: 60, right: 60 }}>
        <Caption text={s.result.line1} fontSize={96} weight={900} />
      </div>
      <div style={{ position: "absolute", top: 560, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
        <div style={{ position: "relative", transform: `scale(${pop})` }}>
          <Clock size={380} hour={4} minute={0} />
          <div style={{ position: "absolute", right: -30, bottom: -10, transform: `scale(${badge})` }}>
            <Check size={130} />
          </div>
        </div>
      </div>
      <div style={{ position: "absolute", top: 990, left: 390, transform: `scale(${pop}) translateY(${Math.sin(frame / 5) * 6}px)` }}>
        <Face size={300} awake={1} />
      </div>
      {SPARKLES.map((sp, i) => {
        const p = spring({ frame: frame - sp.d, fps, config: { damping: 8 } });
        return (
          <div
            key={i}
            style={{ position: "absolute", left: sp.x, top: sp.y, transform: `scale(${p}) rotate(${frame * 2 + i * 30}deg)` }}
          >
            <Sparkle size={sp.size} />
          </div>
        );
      })}
      <div style={{ position: "absolute", top: 1330, left: 60, right: 60 }}>
        <Caption text={s.result.line2} delay={30} fontSize={82} highlightColor={theme.green} />
      </div>
    </SceneShell>
  );
};
