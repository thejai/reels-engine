import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { CAMS } from "./cams";
import { World, type SceneState } from "./Scene";

export type ProjTestProps = { cam: keyof typeof CAMS; ta: number; tb: number; pillars?: number; arrows?: number; arcs?: number; bucket?: boolean; t?: number };

/** framing check: one still per camera with a hand-set state */
export const ProjTest: React.FC<ProjTestProps> = ({ cam, ta, tb, pillars = 0, arrows = 0, arcs = 0, bucket = false, t = 0 }) => {
  const { width, height } = useVideoConfig();
  const st: SceneState = {
    balls: { a: { tau: ta, trail: 1 }, b: { tau: tb, trail: 1 } },
    landed: { a: null, b: null },
    pillars: { a: pillars, b: pillars },
    arrows: { a: arrows, b: arrows },
    angleArcs: arcs,
    bucket,
    target: 0.5,
    camera: cam === "follow" ? CAMS.follow("b", tb) : (CAMS[cam] as (t: number) => ReturnType<typeof CAMS.wide>)(t),
  };
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <ThreeCanvas width={width} height={height} linear={false} gl={{ antialias: true, preserveDrawingBuffer: true }}>
        <World st={st} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
