import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig } from "../CameraRig";
import { DiningSet, TABLE_Y } from "../DiningSet";
import { Papa } from "../Papa";
import { Stage } from "../Stage";
import type { SceneSpec } from "../../engine/types";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
type Spec = Extract<SceneSpec, { kind: "papa-table" }>;

export const PapaTable: React.FC<{ spec: Spec }> = ({ spec }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames: d } = useVideoConfig();
  const t = frame / d;
  let eyes = 0.1;
  let pitch = 0;
  let roll = 0;
  let mood = -0.2;
  let sweat = 0;
  let tremble = 0;
  let hand: [number, number, number] | undefined;

  switch (spec.action) {
    case "doze": {
      const J = Math.round(d * 0.45);
      const jolt = spring({ frame: frame - J, fps, config: { damping: 9, stiffness: 260 } });
      const d1 = interpolate(frame, [0, J], [0.05, 0.42], { ...clamp, easing: Easing.in(Easing.quad) });
      const d2 = interpolate(frame, [J + 18, d], [0, 0.5], clamp);
      pitch = frame < J ? d1 : d1 * (1 - jolt) + d2;
      eyes = frame < J ? interpolate(frame, [0, J], [0.4, 1], clamp) : Math.max(0, 1 - jolt * 1.2) + interpolate(frame, [J + 16, d], [0, 1], clamp);
      roll = frame < J ? d1 * 0.2 : d2 * 0.35;
      break;
    }
    case "jolt":
      pitch = interpolate(frame, [0, 10, 18], [0.45, -0.1, 0], clamp);
      eyes = interpolate(frame, [0, 10], [1, 0], clamp);
      mood = -0.5;
      break;
    case "sweat":
      eyes = 0.45 + Math.sin(frame / 9) * 0.1;
      pitch = 0.12;
      sweat = interpolate(frame, [0, 20], [0, 1], clamp);
      tremble = 1;
      mood = -0.6;
      break;
    case "chai": {
      // raise the chai to the mouth and back
      const lift = Math.sin(Math.min(1, t * 1.6) * Math.PI);
      hand = [0.3 - lift * 0.22, 0.84 + lift * 0.62, 0.62 - lift * 0.3];
      eyes = 0.3;
      mood = 0.2;
      break;
    }
    case "awake":
      eyes = frame % 90 > 84 ? 1 : 0;
      pitch = -0.03 + Math.sin(frame / 14) * 0.03;
      roll = Math.sin(frame / 20) * 0.05;
      mood = 1;
      break;
  }

  const cam = spec.camera ?? "push";
  const push = interpolate(frame, [0, d], [0, 1], { ...clamp, easing: Easing.inOut(Easing.sin) });
  const pos: [number, number, number] =
    cam === "face"
      ? [0.05, 1.68, interpolate(push, [0, 1], [1.45, 1.2])]
      : cam === "wide"
        ? [interpolate(push, [0, 1], [-0.9, -0.5]), 1.75, 3.6]
        : [interpolate(push, [0, 1], [-0.35, 0.1]), interpolate(push, [0, 1], [1.62, 1.7]), interpolate(push, [0, 1], [3.3, 2.5])];
  const target: [number, number, number] = cam === "face" ? [0, 1.66, 0] : [0, 1.5, 0.1];

  return (
    <Stage>
      <CameraRig position={pos} target={target} fov={34} />
      <DiningSet clock={{ hour: 4, minute: 0 }} />
      <Papa frame={frame} eyesClosed={Math.min(1, eyes)} headPitch={pitch} headRoll={roll} mood={mood} sweat={sweat} tremble={tremble} rightHand={hand} />
      {spec.action === "chai" && hand && (
        <group position={[hand[0], hand[1] + 0.08, hand[2] + 0.02]}>
          <mesh>
            <cylinderGeometry args={[0.055, 0.045, 0.12, 24]} />
            <meshPhysicalMaterial color="#ffffff" transmission={0.5} roughness={0.1} transparent opacity={0.6} />
          </mesh>
          <mesh position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.05, 0.043, 0.07, 24]} />
            <meshStandardMaterial color="#b77a45" roughness={0.4} />
          </mesh>
        </group>
      )}
      {spec.action === "chai" && (
        <group position={[-0.45, TABLE_Y + 0.03, 0.9]}>
          {[0, 1].map((i) => (
            <mesh key={i} position={[i * 0.1, i * 0.012, i * 0.03]} rotation={[0, i, 0]}>
              <cylinderGeometry args={[0.055, 0.055, 0.012, 24]} />
              <meshStandardMaterial color="#d79a4e" roughness={0.8} />
            </mesh>
          ))}
        </group>
      )}
    </Stage>
  );
};
