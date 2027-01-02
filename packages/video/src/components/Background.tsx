import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { theme } from "../lib/theme";

export const Background: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = frame / 30;
  return (
    <AbsoluteFill
      style={{ background: `linear-gradient(180deg, ${theme.bgTop} 0%, ${theme.bgBottom} 100%)` }}
    >
      <div
        style={{
          position: "absolute",
          width: 900,
          height: 900,
          borderRadius: "50%",
          left: 300 + Math.sin(t * 0.5) * 120,
          top: 200 + Math.cos(t * 0.4) * 100,
          background: "radial-gradient(circle, rgba(168,116,255,0.28) 0%, rgba(168,116,255,0) 65%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 800,
          height: 800,
          borderRadius: "50%",
          left: -250 + Math.cos(t * 0.35) * 110,
          top: 1000 + Math.sin(t * 0.45) * 120,
          background: "radial-gradient(circle, rgba(255,216,77,0.10) 0%, rgba(255,216,77,0) 65%)",
        }}
      />
      {/* thin progress bar keeps viewers aware the payoff is coming */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          height: 8,
          width: `${(frame / durationInFrames) * 100}%`,
          background: theme.purple,
          opacity: 0.85,
        }}
      />
    </AbsoluteFill>
  );
};
