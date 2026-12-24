import { Img, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Caption } from "../../../components/Caption";
import { Check, Plate, Walker } from "../../../components/icons";
import { SceneShell } from "../../../components/SceneShell";
import { theme } from "../../../lib/theme";
import { sugarCrashScript as s } from "../script";

const ROW_TOP = 520;
const ROW_GAP = 280;

export const Routine: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const icons = [
    <Img key="tube" src={staticFile("products/four-atoms-sugar-support-front.png")} style={{ height: 150, transform: "rotate(-10deg)" }} />,
    <Walker key="walk" size={130} phase={frame / 4} />,
    <Plate key="plate" size={130} />,
  ];

  return (
    <SceneShell>
      <div style={{ position: "absolute", top: 260, left: 60, right: 60 }}>
        <Caption text={s.routine.header} fontSize={84} weight={900} highlightColor={theme.lilac} />
      </div>
      {s.routine.steps.map((step, i) => {
        const appear = i === 0 ? 0 : 20 + (i - 1) * 32;
        const p = spring({ frame: frame - appear, fps, config: { damping: 14 } });
        const tick = spring({ frame: frame - 100 - i * 12, fps, config: { damping: 10, stiffness: 200 } });
        return (
          <div
            key={step}
            style={{
              position: "absolute",
              top: ROW_TOP + i * ROW_GAP,
              left: 60,
              right: 60,
              height: 230,
              borderRadius: 36,
              background: theme.card,
              border: `3px solid ${i === 0 ? theme.purple : theme.cardBorder}`,
              display: "flex",
              alignItems: "center",
              gap: 30,
              padding: "0 36px",
              opacity: p,
              transform: `translateX(${(1 - p) * 300}px)`,
            }}
          >
            <div style={{ width: 150, display: "flex", justifyContent: "center", alignItems: "center", height: 180 }}>
              {icons[i]}
            </div>
            <div style={{ flex: 1 }}>
              <Caption text={step} delay={appear + 4} stagger={2} fontSize={58} weight={800} align="left" />
            </div>
            <div style={{ transform: `scale(${tick})` }}>
              <Check size={86} />
            </div>
          </div>
        );
      })}
    </SceneShell>
  );
};
