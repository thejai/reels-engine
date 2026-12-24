import { Img, interpolate, interpolateColors, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import { Caption } from "../../../components/Caption";
import { SceneShell } from "../../../components/SceneShell";
import { seeded } from "../../../lib/random";
import { theme } from "../../../lib/theme";
import { sugarCrashScript as s } from "../script";

// glass placement (px, in the 1080x1920 frame)
const GX = 470;
const GY = 820;
const GW = 400;
const GH = 540;
const WATER_TOP = 110; // inside the glass svg (viewBox 0 0 400 540)

export const ProductMoment: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tubeIn = spring({ frame: frame - 4, fps, config: { damping: 14 } });
  const glassIn = spring({ frame, fps, config: { damping: 14 } });

  // the tablet arcs from the tube mouth into the glass
  const drop = interpolate(frame, [26, 46], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.quad) });
  const sink = interpolate(frame, [46, 90], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const tabletStart = { x: 330, y: 760 };
  const tabletEnd = { x: GX + GW / 2, y: GY + WATER_TOP + 10 };
  const tx = interpolate(drop, [0, 1], [tabletStart.x, tabletEnd.x]);
  const ty = interpolate(drop, [0, 1], [tabletStart.y, tabletEnd.y]) - Math.sin(drop * Math.PI) * 140;
  const tabletScale = 1 - sink * 0.85;

  const water = interpolateColors(frame, [46, 110], ["rgba(190,220,255,0.55)", "rgba(150,70,200,0.78)"]);
  const splash = interpolate(frame, [46, 52, 64], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <SceneShell>
      <div style={{ position: "absolute", top: 230, left: 60, right: 60 }}>
        <Caption text={s.product.header} fontSize={64} weight={700} color={theme.muted} highlightColor={theme.lilac} />
      </div>
      <div style={{ position: "absolute", top: 370, left: 60, right: 60 }}>
        <Caption text={s.product.step} delay={10} fontSize={92} weight={900} />
      </div>

      {/* product tube: present, tilted, not the hero of the frame */}
      <div
        style={{
          position: "absolute",
          left: 110,
          top: 760,
          height: 640,
          transform: `translateX(${(1 - tubeIn) * -500}px) rotate(-14deg)`,
          transformOrigin: "50% 0%",
          filter: "drop-shadow(0 20px 40px rgba(0,0,0,0.5))",
        }}
      >
        <Img src={staticFile("products/four-atoms-sugar-support-front.png")} style={{ height: 640 }} />
      </div>

      <svg
        width={GW}
        height={GH}
        viewBox={`0 0 ${GW} ${GH}`}
        style={{ position: "absolute", left: GX, top: GY, transform: `scale(${glassIn})`, transformOrigin: "50% 100%" }}
      >
        <defs>
          <clipPath id="glass-inside">
            <path d={`M30 ${WATER_TOP} L370 ${WATER_TOP} L338 520 L62 520 Z`} />
          </clipPath>
        </defs>
        <path d={`M30 ${WATER_TOP} L370 ${WATER_TOP} L338 520 L62 520 Z`} fill={water} />
        <g clipPath="url(#glass-inside)">
          {Array.from({ length: 34 }, (_, i) => {
            const start = 48 + seeded(i) * 40;
            const local = frame - start;
            if (local < 0) return null;
            const speed = 4 + seeded(i + 100) * 6;
            const y = 520 - ((local * speed) % 420);
            const x = 70 + seeded(i + 200) * 260 + Math.sin((local + i) / 5) * 6;
            const r = 4 + seeded(i + 300) * 9;
            return <circle key={i} cx={x} cy={y} r={r} fill="rgba(255,255,255,0.75)" />;
          })}
        </g>
        <ellipse cx={200} cy={WATER_TOP} rx={170} ry={14 + splash * 12} fill="rgba(255,255,255,0.35)" />
        {/* glass outline + shine */}
        <path d="M14 10 L386 10 L346 530 L54 530 Z" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth={8} strokeLinejoin="round" />
        <path d="M60 40 L80 480" stroke="rgba(255,255,255,0.35)" strokeWidth={10} strokeLinecap="round" />
      </svg>

      {frame >= 26 && tabletScale > 0.16 && (
        <div
          style={{
            position: "absolute",
            left: tx - 45,
            top: ty - 45 + sink * 120,
            width: 90,
            height: 90,
            borderRadius: "50%",
            background: "radial-gradient(circle at 35% 35%, #e9d8ff, #9b6be0 70%)",
            border: "4px solid #f3eaff",
            transform: `scale(${tabletScale}) rotate(${frame * 9}deg)`,
            boxShadow: "0 8px 20px rgba(0,0,0,0.35)",
          }}
        />
      )}

      <div
        style={{
          position: "absolute",
          top: 1400,
          left: 0,
          right: 0,
          textAlign: "center",
          fontFamily: theme.font,
          fontWeight: 700,
          fontSize: 44,
          color: theme.lilac,
          opacity: interpolate(frame, [60, 75], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        }}
      >
        drop · fizz · drink
      </div>
    </SceneShell>
  );
};
