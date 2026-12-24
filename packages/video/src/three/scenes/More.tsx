import { asset } from "../../lib/asset";
import { useMemo } from "react";
import { Easing, interpolate, interpolateColors, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { CameraRig } from "../CameraRig";
import { DiningSet, TABLE_Y } from "../DiningSet";
import { Papa } from "../Papa";
import { Stage } from "../Stage";
import { seeded } from "../../lib/random";
import type { SceneSpec } from "../../engine/types";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const steel = new THREE.MeshStandardMaterial({ color: "#c9ced4", metalness: 0.55, roughness: 0.3 });

/** Brain under glass; low sugar = dim and flickering. */
export const Brain: React.FC<{ spec: Extract<SceneSpec, { kind: "brain" }> }> = ({ spec }) => {
  const frame = useCurrentFrame();
  const geo = useMemo(() => {
    const g = new THREE.SphereGeometry(0.5, 128, 96);
    const p = g.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = Math.sin(v.x * 38) * Math.sin(v.y * 31 + v.z * 12) * 0.025 + Math.sin(v.z * 45 + v.x * 9) * 0.015;
      v.multiplyScalar(1 + n);
      if (Math.abs(v.x) < 0.02) v.x *= 0.5; // fissure
      p.setXYZ(i, v.x * 1.0, v.y * 0.78, v.z * 1.2);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const low = spec.mode === "low";
  const flicker = low ? 0.35 + 0.25 * Math.abs(Math.sin(frame / 3)) * (frame % 23 < 4 ? 0 : 1) : 1;
  return (
    <Stage bg="#08060a" fog={[4, 9]}>
      <CameraRig position={[Math.sin(frame / 120) * 1.2, 1.75, 2.9]} target={[0, 1.4, 0]} fov={38} />
      <mesh geometry={geo} position={[0, 1.55, 0]} rotation={[0, frame / 200, 0]}>
        <meshStandardMaterial color="#f0b5a0" roughness={0.45} emissive={low ? "#1a3cff" : "#ffb060"} emissiveIntensity={0.15 * flicker} />
      </mesh>
      <mesh position={[0, 1.55, 0]}>
        <sphereGeometry args={[0.85, 48, 32]} />
        <meshPhysicalMaterial color="#ffffff" transparent opacity={0.08} roughness={0.05} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.9, 0]}>
        <cylinderGeometry args={[0.08, 0.1, 0.6, 16]} />
        <meshStandardMaterial color="#e9d9c0" />
      </mesh>
      <pointLight position={[0, 2.2, 1]} intensity={4 * flicker} color={low ? "#7aa0ff" : "#ffd28a"} distance={4} />
    </Stage>
  );
};

/** Daughter on her phone at night. */
export const DaughterPhone: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames: d } = useVideoConfig();
  const push = interpolate(frame, [0, d], [0, 1], clamp);
  return (
    <Stage bg="#0b0710" fog={[3, 7]}>
      <CameraRig position={[0.2, 1.72, interpolate(push, [0, 1], [1.9, 1.5])]} target={[0, 1.62, 0]} fov={36} />
      <Papa
        frame={frame}
        eyesClosed={frame % 80 > 75 ? 1 : 0.15}
        headPitch={0.22}
        headRoll={0.04}
        mood={0.1}
        look={{ skin: "#d89a6c", outfit: "kurti", outfitColor: "#d6336c", hair: "long-dark", glasses: false, moustache: false }}
        rightHand={[0.12, 1.28, 0.48]}
      />
      <group position={[0.06, 1.42, 0.5]} rotation={[-0.9, 0, 0]}>
        <mesh>
          <boxGeometry args={[0.16, 0.3, 0.015]} />
          <meshStandardMaterial color="#111" />
        </mesh>
        <mesh position={[0, 0, 0.009]}>
          <planeGeometry args={[0.145, 0.28]} />
          <meshStandardMaterial color="#9fd0ff" emissive="#9fd0ff" emissiveIntensity={1.5} />
        </mesh>
      </group>
      <pointLight position={[0.06, 1.5, 0.6]} intensity={3} color="#9fd0ff" distance={1.5} />
    </Stage>
  );
};

/** The product moment: tube on the table, a tablet drops into a steel glass and fizzes purple. */
const ProductTube: React.FC<{ image: string }> = ({ image }) => {
  const tex = useTexture(asset(image));
  tex.colorSpace = THREE.SRGBColorSpace;
  const img = tex.image as HTMLImageElement | undefined;
  const aspect = img ? img.width / img.height : 0.31;
  return (
    <mesh position={[-0.12, TABLE_Y + 0.21, 0.8]} rotation={[0, 0.1, -0.06]}>
      <planeGeometry args={[0.42 * aspect, 0.42]} />
      <meshStandardMaterial map={tex} transparent alphaTest={0.4} roughness={0.4} side={THREE.DoubleSide} />
    </mesh>
  );
};

export const ProductFizz: React.FC<{ spec: Extract<SceneSpec, { kind: "product-fizz" }>; hideProduct?: boolean }> = ({ spec, hideProduct }) => {
  const frame = useCurrentFrame();
  const { durationInFrames: d } = useVideoConfig();
  const drop = interpolate(frame, [12, 30], [0, 1], { ...clamp, easing: Easing.in(Easing.quad) });
  const water = interpolateColors(frame, [30, 80], ["#bfe0ff", "#8e48c8"]);
  const G: [number, number, number] = [0.12, TABLE_Y, 0.85];
  return (
    <Stage>
      <CameraRig position={[0.05 + Math.sin(frame / 60) * 0.04, 1.32, interpolate(frame, [0, d], [2.45, 2.15], clamp)]} target={[0.02, 0.98, 0.8]} fov={34} />
      <DiningSet clock={{ hour: 1, minute: 0 }} />
      {/* product tube, lying casually by the glass */}
      {!hideProduct && <ProductTube image={spec.productImage} />}
      <group position={G}>
        <mesh material={steel} position={[0, 0.11, 0]}>
          <cylinderGeometry args={[0.075, 0.062, 0.22, 32, 1, true]} />
        </mesh>
        <mesh position={[0, 0.17, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.072, 32]} />
          <meshStandardMaterial color={water} roughness={0.1} />
        </mesh>
        {/* tablet */}
        {frame < 70 && (
          <mesh position={[interpolate(drop, [0, 1], [-0.25, 0]), interpolate(drop, [0, 1], [0.5, 0.17]) + Math.sin(drop * Math.PI) * 0.12, 0]} rotation={[frame / 4, 0, frame / 6]} scale={interpolate(frame, [30, 70], [1, 0.1], clamp)}>
            <cylinderGeometry args={[0.035, 0.035, 0.01, 24]} />
            <meshStandardMaterial color="#d9c4f5" />
          </mesh>
        )}
        {/* fizz bubbles popping above the rim */}
        {frame > 30 &&
          Array.from({ length: 26 }, (_, i) => {
            const life = ((frame - 30) * (0.02 + seeded(i) * 0.03) + seeded(i + 7)) % 1;
            return (
              <mesh key={i} position={[(seeded(i + 1) - 0.5) * 0.11, 0.17 + life * 0.14, (seeded(i + 2) - 0.5) * 0.11]} scale={1 - life}>
                <sphereGeometry args={[0.008 + seeded(i + 4) * 0.008, 8, 6]} />
                <meshPhysicalMaterial color="#ffffff" transparent opacity={0.7} roughness={0} />
              </mesh>
            );
          })}
      </group>
      <pointLight position={[0.1, 1.3, 1.1]} intensity={2} color="#d6b4ff" distance={2} />
    </Stage>
  );
};

/** Papa walking after the meal: legs swing, ground scrolls. */
export const Walk: React.FC = () => {
  const frame = useCurrentFrame();
  const swing = Math.sin(frame / 5) * 0.5;
  const leg = new THREE.MeshStandardMaterial({ color: "#e9e2d6", roughness: 0.8 });
  return (
    <Stage bg="#f4b77a" fog={[4, 14]}>
      <CameraRig position={[1.7, 1.75, 3.4]} target={[0, 1.45, 0]} fov={36} />
      <hemisphereLight args={["#fff2dc", "#6a8a4a", 0.8]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[30, 30]} />
        <meshStandardMaterial color="#7da35a" />
      </mesh>
      {Array.from({ length: 10 }, (_, i) => {
        const z = ((i * 2.5 - frame * 0.04) % 25) - 8;
        return (
          <group key={i} position={[i % 2 ? -2.2 : 2.6, 0, -z]}>
            <mesh position={[0, 0.6, 0]}>
              <cylinderGeometry args={[0.08, 0.1, 1.2, 8]} />
              <meshStandardMaterial color="#6b4a2a" />
            </mesh>
            <mesh position={[0, 1.5, 0]} castShadow>
              <sphereGeometry args={[0.6, 16, 12]} />
              <meshStandardMaterial color="#3f7a3a" />
            </mesh>
          </group>
        );
      })}
      <group position={[0, 0.5 + Math.abs(Math.sin(frame / 5)) * 0.03, 0]} rotation={[0, 0.35, 0]}>
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.15, 0.48, 0]} rotation={[s * swing, 0, 0]}>
            <mesh material={leg} position={[0, -0.25, 0]} castShadow>
              <capsuleGeometry args={[0.09, 0.42, 8, 12]} />
            </mesh>
            <mesh position={[0, -0.52, 0.06]}>
              <boxGeometry args={[0.13, 0.08, 0.26]} />
              <meshStandardMaterial color="#5a3a24" />
            </mesh>
          </group>
        ))}
        <group position={[0, -0.05, 0]}>
          <Papa frame={frame} eyesClosed={0} headPitch={-0.05} headRoll={Math.sin(frame / 10) * 0.04} mood={1} />
        </group>
      </group>
    </Stage>
  );
};

/** Plate seen from above; items light up in eating order. */
export const Plate: React.FC<{ spec: Extract<SceneSpec, { kind: "plate" }> }> = ({ spec }) => {
  const frame = useCurrentFrame();
  const colors = ["#4f9a3c", "#e0a630", "#e2b97a"];
  return (
    <Stage>
      <CameraRig position={[0, 2.3, 1.25]} target={[0, TABLE_Y, 0.85]} fov={36} />
      <DiningSet clock={{ hour: 1, minute: 0 }} />
      {spec.order.slice(0, 3).map((_, i) => {
        const on = frame > 12 + i * 22;
        return (
          <mesh key={i} position={[-0.16 + i * 0.16, TABLE_Y + 0.07 + (on ? Math.sin((frame - 12 - i * 22) / 4) * 0.01 : 0), 0.82]} scale={on ? 1.08 : 0.92}>
            <cylinderGeometry args={[0.065, 0.06, 0.05, 32]} />
            <meshStandardMaterial color={colors[i]} emissive={colors[i]} emissiveIntensity={on ? 0.35 : 0} roughness={0.5} />
          </mesh>
        );
      })}
    </Stage>
  );
};
