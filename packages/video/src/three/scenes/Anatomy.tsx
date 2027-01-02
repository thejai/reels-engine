import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { useMemo } from "react";
import { CameraRig } from "../CameraRig";
import { Stage } from "../Stage";
import { seeded } from "../../lib/random";
import type { SceneSpec } from "../../engine/types";

type Spec = Extract<SceneSpec, { kind: "anatomy" }>;

const glass = new THREE.MeshPhysicalMaterial({ color: "#ffb48a", transparent: true, opacity: 0.18, roughness: 0.2, depthWrite: false });
const vessel = new THREE.MeshStandardMaterial({ color: "#c0182a", roughness: 0.35, emissive: "#3a0006" });
const vein = new THREE.MeshStandardMaterial({ color: "#2b46c9", roughness: 0.35 });
const stomach = new THREE.MeshStandardMaterial({ color: "#e88a6a", roughness: 0.5 });
const pancreas = new THREE.MeshStandardMaterial({ color: "#f0b25a", roughness: 0.6 });
const rib = new THREE.MeshStandardMaterial({ color: "#efe3cf", roughness: 0.6 });
const sugar = new THREE.MeshStandardMaterial({ color: "#fff1a0", emissive: "#ffc531", emissiveIntensity: 2.2 });

/** X-ray torso: ribs, stomach, pancreas and a main artery; sugar particles flood in or drain away. */
export const Anatomy: React.FC<{ spec: Spec }> = ({ spec }) => {
  const frame = useCurrentFrame();
  const { durationInFrames: d } = useVideoConfig();
  const artery = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.05, 0.3, 0.15),
        new THREE.Vector3(0.08, 0.9, 0.18),
        new THREE.Vector3(-0.02, 1.4, 0.2),
        new THREE.Vector3(0.0, 1.9, 0.15),
        new THREE.Vector3(0.0, 2.3, 0.05),
      ]),
    [],
  );
  const tube = useMemo(() => new THREE.TubeGeometry(artery, 80, 0.045, 16), [artery]);
  const veinTube = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(artery.points.map((p) => p.clone().add(new THREE.Vector3(-0.13, 0, -0.03)))), 80, 0.04, 16), [artery]);

  const level = spec.mode === "spike" ? interpolate(frame, [0, d], [0.25, 1], { extrapolateRight: "clamp" }) : spec.mode === "crash" ? interpolate(frame, [0, d * 0.7], [1, 0.12], { extrapolateRight: "clamp" }) : 0.55;
  const count = Math.round(10 + level * 70);
  const speed = spec.mode === "spike" ? 0.03 : 0.012;
  const orbit = frame / d;

  return (
    <Stage bg="#07060c" fog={[5, 10]}>
      <CameraRig position={[Math.sin(orbit * 0.6 - 0.3) * 3.4, 1.45, Math.cos(orbit * 0.6 - 0.3) * 3.4]} target={[0, 1.3, 0]} fov={40} />
      {/* translucent body */}
      <mesh material={glass} position={[0, 1.15, 0]} scale={[1, 1, 0.7]}>
        <capsuleGeometry args={[0.45, 1.1, 16, 32]} />
      </mesh>
      {/* ribs */}
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} material={rib} position={[0, 1.95 - i * 0.12, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.72, 1]}>
          <torusGeometry args={[0.38 - i * 0.01, 0.018, 8, 48, Math.PI * 1.6]} />
        </mesh>
      ))}
      <mesh material={rib} position={[0, 1.6, -0.28]}>
        <boxGeometry args={[0.06, 1.6, 0.06]} />
      </mesh>
      <mesh material={stomach} position={[-0.14, 1.2, 0.08]} rotation={[0, 0, 0.6]} scale={[1.3, 0.85, 0.8]}>
        <sphereGeometry args={[0.16, 32, 24]} />
      </mesh>
      <mesh material={pancreas} position={[0.12, 1.02, 0.02]} rotation={[0, 0, -0.25]}>
        <capsuleGeometry args={[0.04, 0.28, 8, 16]} />
      </mesh>
      <mesh geometry={tube} material={vessel} />
      <mesh geometry={veinTube} material={vein} />
      {/* glowing sugar particles riding the artery */}
      {Array.from({ length: count }, (_, i) => {
        const u = (seeded(i) + frame * speed * (0.6 + seeded(i + 50) * 0.8)) % 1;
        const p = artery.getPointAt(u);
        const j = 0.07;
        return (
          <mesh key={i} material={sugar} position={[p.x + (seeded(i + 9) - 0.5) * j, p.y, p.z + (seeded(i + 19) - 0.5) * j]}>
            <sphereGeometry args={[0.014 + seeded(i + 3) * 0.01, 8, 6]} />
          </mesh>
        );
      })}
      <pointLight position={[0, 1.4, 0.6]} intensity={2 + level * 6} color="#ffc531" distance={3} />
    </Stage>
  );
};

/** Vertical sugar meter overlay like the reference. */
export const SugarMeter: React.FC<{ mode: "spike" | "crash" | "steady" }> = ({ mode }) => {
  const frame = useCurrentFrame();
  const { durationInFrames: d } = useVideoConfig();
  const level = mode === "spike" ? interpolate(frame, [0, d], [0.25, 1], { extrapolateRight: "clamp" }) : mode === "crash" ? interpolate(frame, [0, d * 0.7], [1, 0.12], { extrapolateRight: "clamp" }) : 0.55;
  const color = level > 0.8 ? "#ff5a1f" : level < 0.3 ? "#4e8cff" : "#ffc531";
  return (
    <div style={{ position: "absolute", right: 120, top: 760, width: 56, height: 520, borderRadius: 28, background: "rgba(0,0,0,0.55)", border: "3px solid rgba(255,255,255,0.4)", overflow: "hidden" }}>
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: `${level * 100}%`, background: color, boxShadow: `0 0 30px ${color}` }} />
      <div style={{ position: "absolute", bottom: -50, width: 120, left: -32, textAlign: "center", fontFamily: "Anton", color: "#fff", fontSize: 30 }}>SUGAR</div>
    </div>
  );
};
