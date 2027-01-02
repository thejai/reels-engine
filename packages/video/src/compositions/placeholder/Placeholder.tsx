import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { Background } from "../../components/Background";
import { Caption } from "../../components/Caption";
import { loadFonts } from "../../lib/fonts";

loadFonts();

export const Placeholder: React.FC<{ title: string }> = ({ title }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Background />
      <AbsoluteFill style={{ justifyContent: "center", padding: 80, opacity: interpolate(frame, [0, 15], [0, 1], { extrapolateRight: "clamp" }) }}>
        <Caption text={title} fontSize={96} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
