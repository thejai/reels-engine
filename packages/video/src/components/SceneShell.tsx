import type { ReactNode } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";

/** Quick punch-in at the start of every scene so cuts feel snappy. */
export const SceneShell: React.FC<{ children: ReactNode }> = ({ children }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 5], [0, 1], { extrapolateRight: "clamp" });
  const scale = interpolate(frame, [0, 8], [1.06, 1], { extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ opacity, transform: `scale(${scale})` }}>{children}</AbsoluteFill>;
};
