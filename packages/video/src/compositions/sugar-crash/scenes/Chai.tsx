import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Caption } from "../../../components/Caption";
import { Biscuit, Cross, Cup } from "../../../components/icons";
import { SceneShell } from "../../../components/SceneShell";
import { theme } from "../../../lib/theme";
import { sugarCrashScript as s } from "../script";

export const Chai: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cupIn = spring({ frame: frame - 4, fps, config: { damping: 12 } });
  const b1 = spring({ frame: frame - 16, fps, config: { damping: 11 } });
  const b2 = spring({ frame: frame - 24, fps, config: { damping: 11 } });
  const stamp = spring({ frame: frame - 84, fps, config: { damping: 9, stiffness: 220 } });
  const dim = 1 - stamp * 0.45;

  return (
    <SceneShell>
      <div style={{ position: "absolute", top: 250, left: 70, right: 70 }}>
        <Caption text={s.chai.line} stagger={3} fontSize={86} />
      </div>
      <div style={{ position: "absolute", top: 700, left: 0, right: 0, height: 600, opacity: dim }}>
        <div style={{ position: "absolute", left: 180, top: 40, transform: `scale(${cupIn})` }}>
          <Cup size={440} steam={frame / 10} />
        </div>
        <div style={{ position: "absolute", left: 640, top: 300, transform: `translateX(${(1 - b1) * 500}px) rotate(${(1 - b1) * 180}deg)` }}>
          <Biscuit size={190} />
        </div>
        <div style={{ position: "absolute", left: 700, top: 120, transform: `translateX(${(1 - b2) * 500}px) rotate(${(1 - b2) * -180}deg)` }}>
          <Biscuit size={170} />
        </div>
      </div>
      {frame >= 84 && (
        <div
          style={{
            position: "absolute",
            top: 760,
            left: 0,
            right: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 30,
          }}
        >
          <div style={{ transform: `scale(${0.4 + stamp * 0.6}) rotate(${(1 - stamp) * -30}deg)` }}>
            <Cross size={360} />
          </div>
          <Caption text={s.chai.verdict} delay={92} fontSize={110} weight={900} highlightColor={theme.red} />
        </div>
      )}
    </SceneShell>
  );
};
