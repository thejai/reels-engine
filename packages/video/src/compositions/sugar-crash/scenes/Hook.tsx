import { interpolate, spring, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import { Caption } from "../../../components/Caption";
import { Clock, Face } from "../../../components/icons";
import { SceneShell } from "../../../components/SceneShell";
import { theme } from "../../../lib/theme";
import { sugarCrashScript as s } from "../script";

export const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // minute hand sweeps 3:00 -> 4:00, then the head starts nodding off
  const minute = interpolate(frame, [0, 30], [0, 60], {
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const hour = minute >= 60 ? 4 : 3;
  const ring = frame > 30 && frame < 44 && frame % 4 < 2 ? theme.yellow : theme.white;
  const nod = frame > 34 ? Math.sin((frame - 34) / 7) * 14 + 10 : 0;
  const faceIn = spring({ frame: frame - 6, fps, config: { damping: 12 } });

  return (
    <SceneShell>
      <div style={{ position: "absolute", top: 240, left: 70, right: 70 }}>
        <Caption text={s.hook.line1} stagger={2} fontSize={88} />
      </div>
      <div style={{ position: "absolute", top: 600, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
        <div style={{ transform: `rotate(${frame > 30 && frame < 44 ? Math.sin(frame * 2) * 4 : 0}deg)` }}>
          <Clock size={420} hour={hour} minute={minute % 60} ring={ring} />
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          top: 1040,
          left: 390,
          transform: `scale(${faceIn}) rotate(${nod}deg) translateY(${nod * 0.8}px)`,
          transformOrigin: "50% 100%",
        }}
      >
        <Face size={300} awake={0} />
      </div>
      {["z", "Z", "Z"].map((z, i) => {
        const local = frame - 40 - i * 10;
        if (local < 0) return null;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: 700 + i * 46 + Math.sin(local / 6) * 10,
              top: 1100 - local * 3 - i * 30,
              fontFamily: theme.font,
              fontWeight: 900,
              fontSize: 60 + i * 18,
              color: theme.lilac,
              opacity: interpolate(local, [0, 8, 40], [0, 1, 0.2], { extrapolateRight: "clamp" }),
            }}
          >
            {z}
          </div>
        );
      })}
      <div style={{ position: "absolute", top: 1370, left: 70, right: 70 }}>
        <Caption text={s.hook.line2} delay={42} stagger={3} fontSize={70} weight={700} color={theme.muted} />
      </div>
    </SceneShell>
  );
};
