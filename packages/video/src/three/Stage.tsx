import { Environment, Lightformer } from "@react-three/drei";
import { ThreeCanvas } from "@remotion/three";
import type { ReactNode } from "react";
import { getInputProps, useVideoConfig } from "remotion";

/** lowPower: CPU servers (no GPU) render without shadows and with a cheaper environment. */
const lowPower = Boolean((getInputProps() as { lowPower?: boolean }).lowPower);

/** Shared canvas, lighting and environment for every 3D shot. */
export const Stage: React.FC<{ children: ReactNode; bg?: string; fog?: [number, number] }> = ({ children, bg = "#1a0d08", fog = [4.5, 9] }) => {
  const { width, height } = useVideoConfig();
  return (
    <ThreeCanvas width={width} height={height} shadows={!lowPower} dpr={1} gl={{ antialias: !lowPower, preserveDrawingBuffer: true, powerPreference: "high-performance" }}>
      <color attach="background" args={[bg]} />
      <fog attach="fog" args={[bg, fog[0], fog[1]]} />
      <hemisphereLight args={["#ffe2c4", "#3a1e12", 0.55]} />
      <directionalLight
        position={[-2.2, 3.4, 3]}
        intensity={2.6}
        color="#ffd6a8"
        castShadow
        shadow-mapSize={lowPower ? [512, 512] : [2048, 2048]}
        shadow-camera-left={-3}
        shadow-camera-right={3}
        shadow-camera-top={3}
        shadow-camera-bottom={-3}
        shadow-bias={-0.0004}
      />
      <pointLight position={[1.6, 2.4, -1.2]} intensity={6} color="#ff9a4a" distance={6} />
      <pointLight position={[0, 1.9, 2.2]} intensity={1.6} color="#ffe6cc" distance={5} />
      <Environment resolution={lowPower ? 64 : 256} frames={1}>
        <Lightformer form="rect" intensity={3} color="#ffe0bc" position={[-3, 3, 3]} scale={[4, 3, 1]} />
        <Lightformer form="rect" intensity={2} color="#ff9a52" position={[3, 2, -2]} scale={[3, 3, 1]} />
        <Lightformer form="ring" intensity={1.5} color="#ffffff" position={[0, 4, 1]} scale={2} />
      </Environment>
      {children}
    </ThreeCanvas>
  );
};
