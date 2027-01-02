import { useMemo } from "react";
import * as THREE from "three";
import { vestTexture } from "./textures";

export type PersonLook = {
  skin?: string;
  outfit?: "vest" | "kurti";
  outfitColor?: string;
  hair?: "grey-short" | "long-dark";
  glasses?: boolean;
  moustache?: boolean;
};

export type PapaPose = {
  /** 0 = eyes open, 1 = shut */
  eyesClosed: number;
  /** head pitch in radians (+ = chin drops toward chest) */
  headPitch: number;
  headRoll: number;
  /** 0..1, droplets on forehead */
  sweat?: number;
  /** -1 frown .. 1 smile */
  mood?: number;
  /** tremble amount for the right hand */
  tremble?: number;
  frame: number;
};

const SKIN = "#c77f52";
const SHIRT = "#f1ece4";
const HAIR = "#a7a29c";

const defaultSkin = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.55 });
const shirt = new THREE.MeshStandardMaterial({ color: SHIRT, roughness: 0.8 });
const dark = new THREE.MeshStandardMaterial({ color: "#2a1a12", roughness: 0.5 });
const eyeWhite = new THREE.MeshStandardMaterial({ color: "#fbf8f2", roughness: 0.25 });
const frameMat = new THREE.MeshStandardMaterial({ color: "#3b2416", roughness: 0.4, metalness: 0.2 });
const sweatMat = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.85 });

/** Rounded "bottle" torso like the reference characters. */
function useTorsoGeometry() {
  return useMemo(() => {
    const pts: THREE.Vector2[] = [];
    const H = 0.95;
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const y = t * H;
      // wide belly, soft shoulders, narrowing to the neck
      const r = 0.36 + 0.07 * Math.sin(Math.PI * t * 0.9) - (t > 0.82 ? ((t - 0.82) / 0.18) ** 2 * 0.3 : 0);
      pts.push(new THREE.Vector2(Math.max(r, 0.06), y));
    }
    const g = new THREE.LatheGeometry(pts, 48);
    g.scale(1.1, 1, 0.78);
    return g;
  }, []);
}

const Limb: React.FC<{ from: THREE.Vector3; to: THREE.Vector3; radius: number; material: THREE.Material }> = ({ from, to, radius, material }) => {
  const { position, quaternion, length } = useMemo(() => {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    return { position: new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5), quaternion: q, length: len };
  }, [from, to]);
  return (
    <mesh position={position} quaternion={quaternion} material={material} castShadow>
      <capsuleGeometry args={[radius, length, 8, 16]} />
    </mesh>
  );
};

const Hand: React.FC<{ position: THREE.Vector3; mirror?: boolean; shake?: number; material?: THREE.Material }> = ({ position, mirror = false, shake = 0, material: skin = defaultSkin }) => (
  <group position={[position.x + shake, position.y, position.z]} scale={[mirror ? -1 : 1, 1, 1]}>
    <mesh material={skin} scale={[1.15, 0.55, 1]} castShadow>
      <sphereGeometry args={[0.075, 24, 16]} />
    </mesh>
    {[-0.045, -0.015, 0.015, 0.045].map((x, i) => (
      <mesh key={i} material={skin} position={[x, -0.01, 0.075]} rotation={[Math.PI / 2 - 0.2, 0, 0]} castShadow>
        <capsuleGeometry args={[0.016, 0.05, 4, 8]} />
      </mesh>
    ))}
    <mesh material={skin} position={[0.075, 0, 0.03]} rotation={[Math.PI / 2, 0, -0.9]} castShadow>
      <capsuleGeometry args={[0.018, 0.04, 4, 8]} />
    </mesh>
  </group>
);

const Eye: React.FC<{ x: number; closed: number; material?: THREE.Material }> = ({ x, closed, material: skin = defaultSkin }) => (
  <group position={[x, 0.03, 0.195]}>
    <mesh material={eyeWhite} scale={[1, 0.85, 0.6]}>
      <sphereGeometry args={[0.042, 24, 16]} />
    </mesh>
    <mesh material={dark} position={[0, -0.004, 0.022]}>
      <sphereGeometry args={[0.02, 16, 12]} />
    </mesh>
    {/* upper lid: a hemisphere that rolls down over the eye */}
    <mesh material={skin} rotation={[THREE.MathUtils.lerp(-0.5, 1.75, closed), 0, 0]} scale={[1.08, 0.95, 0.68]}>
      <sphereGeometry args={[0.046, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
    </mesh>
  </group>
);

export const Papa: React.FC<PapaPose & { position?: [number, number, number]; look?: PersonLook; rightHand?: [number, number, number] }> = ({
  eyesClosed,
  headPitch,
  headRoll,
  sweat = 0,
  mood = 0,
  tremble = 0,
  frame,
  position = [0, 0, 0],
  look = {},
  rightHand,
}) => {
  const L = { skin: SKIN, outfit: "vest", outfitColor: "#8b3a22", hair: "grey-short", glasses: true, moustache: true, ...look } as Required<PersonLook>;
  const skinMat = useMemo(() => new THREE.MeshStandardMaterial({ color: L.skin, roughness: 0.55 }), [L.skin]);
  const hairMat = useMemo(() => new THREE.MeshStandardMaterial({ color: L.hair === "long-dark" ? "#1c120d" : HAIR, roughness: 0.85 }), [L.hair]);
  const torso = useTorsoGeometry();
  const vest = useMemo(() => (L.outfit === "vest" ? new THREE.MeshStandardMaterial({ map: vestTexture(), roughness: 0.85 }) : new THREE.MeshStandardMaterial({ color: L.outfitColor, roughness: 0.8 })), [L.outfit, L.outfitColor]);
  const sleeve = L.outfit === "vest" ? shirt : vest;
  const breathe = Math.sin(frame / 22) * 0.008;
  const shake = tremble * Math.sin(frame * 2.7) * 0.012;

  const shoulderL = new THREE.Vector3(-0.38, 1.22, 0.02);
  const shoulderR = new THREE.Vector3(0.38, 1.22, 0.02);
  const elbowL = new THREE.Vector3(-0.5, 0.86, 0.28);
  const elbowR = new THREE.Vector3(0.5, 0.86, 0.28);
  const wristL = new THREE.Vector3(-0.26, 0.84, 0.55);
  const wristR = new THREE.Vector3(0.3, 0.84, 0.55);

  return (
    <group position={position}>
      {/* torso */}
      <mesh geometry={torso} material={vest} position={[0, 0.42 + breathe, 0]} castShadow receiveShadow />
      {/* collar */}
      <mesh material={shirt} position={[0, 1.36, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.1, 0.035, 12, 24]} />
      </mesh>
      {/* arms */}
      <Limb from={shoulderL} to={elbowL} radius={0.085} material={sleeve} />
      <Limb from={elbowL} to={wristL} radius={0.075} material={sleeve} />
      <Limb from={shoulderR} to={elbowR} radius={0.085} material={sleeve} />
      <Limb from={elbowR} to={wristR} radius={0.075} material={sleeve} />
      <mesh material={sleeve} position={shoulderL}>
        <sphereGeometry args={[0.1, 16, 12]} />
      </mesh>
      <mesh material={sleeve} position={shoulderR}>
        <sphereGeometry args={[0.1, 16, 12]} />
      </mesh>
      <Hand material={skinMat} position={new THREE.Vector3(-0.24, 0.83, 0.62)} mirror />
      <Hand material={skinMat} position={rightHand ? new THREE.Vector3(...rightHand) : new THREE.Vector3(0.3, 0.83, 0.62)} shake={shake} />

      {/* neck + head, pivoting at the neck */}
      <group position={[0, 1.38, 0.02]} rotation={[headPitch, 0, headRoll]}>
        <mesh material={skinMat} position={[0, 0.05, 0]}>
          <cylinderGeometry args={[0.075, 0.085, 0.14, 16]} />
        </mesh>
        <group position={[0, 0.27, 0.02]}>
          <mesh material={skinMat} scale={[0.9, 1.08, 0.92]} castShadow>
            <sphereGeometry args={[0.22, 48, 32]} />
          </mesh>
          {L.hair === "long-dark" && (
            <mesh material={hairMat} position={[0, -0.12, -0.06]} scale={[1.05, 1.5, 0.9]}>
              <sphereGeometry args={[0.23, 32, 24]} />
            </mesh>
          )}
          {/* hair cap, combed back */}
          <mesh material={hairMat} position={[0, 0.03, -0.015]} rotation={[-0.6, 0, 0]} scale={[0.94, 1.06, 0.98]}>
            <sphereGeometry args={[0.226, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.4]} />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s}>
              <mesh material={skinMat} position={[s * 0.198, 0.0, -0.01]} scale={[0.45, 1, 0.75]}>
                <sphereGeometry args={[0.05, 16, 12]} />
              </mesh>
              <mesh material={hairMat} position={[s * 0.18, 0.06, -0.04]} scale={[0.4, 1, 0.8]}>
                <sphereGeometry args={[0.06, 16, 12]} />
              </mesh>
            </group>
          ))}
          <Eye material={skinMat} x={-0.075} closed={eyesClosed} />
          <Eye material={skinMat} x={0.075} closed={eyesClosed} />
          {/* tired brows */}
          {[-1, 1].map((s) => (
            <mesh key={s} material={hairMat} position={[s * 0.078, 0.1 - eyesClosed * 0.012, 0.19]} rotation={[0, 0, Math.PI / 2 - s * (0.18 + eyesClosed * 0.22)]}>
              <capsuleGeometry args={[0.013, 0.065, 4, 8]} />
            </mesh>
          ))}
          {/* reading glasses */}
          {L.glasses && (<>
          {[-1, 1].map((s) => (
            <mesh key={s} material={frameMat} position={[s * 0.075, 0.028, 0.222]}>
              <torusGeometry args={[0.052, 0.006, 8, 32]} />
            </mesh>
          ))}
          <mesh material={frameMat} position={[0, 0.035, 0.228]} rotation={[0, 0, Math.PI / 2]}>
            <capsuleGeometry args={[0.005, 0.03, 4, 8]} />
          </mesh>
          </>)}
          {/* nose */}
          <mesh material={skinMat} position={[0, -0.025, 0.215]} scale={[0.8, 1.2, 1]}>
            <sphereGeometry args={[0.038, 20, 16]} />
          </mesh>
          {/* moustache */}
          {L.moustache && [-1, 1].map((s) => (
            <mesh key={s} material={hairMat} position={[s * 0.035, -0.082, 0.2]} rotation={[0, s * 0.35, Math.PI / 2 + s * 0.38]}>
              <capsuleGeometry args={[0.018, 0.05, 4, 8]} />
            </mesh>
          ))}
          {/* mouth: arc that flips with mood */}
          <mesh material={dark} position={[0, -0.125, 0.19]} rotation={[0, 0, mood >= 0 ? Math.PI : 0]} scale={[1, 0.6 + Math.abs(mood) * 0.6, 1]}>
            <torusGeometry args={[0.03, 0.006, 6, 16, Math.PI]} />
          </mesh>
          {/* sweat droplets */}
          {sweat > 0 &&
            [
              [-0.09, 0.14, 0.17],
              [0.06, 0.16, 0.175],
              [0.12, 0.09, 0.16],
              [-0.13, 0.06, 0.15],
            ].map(([x, y, z], i) => (
              <mesh key={i} material={sweatMat} position={[x!, y! - ((frame / 40 + i * 0.3) % 1) * 0.05 * sweat, z!]} scale={sweat}>
                <sphereGeometry args={[0.013, 12, 8]} />
              </mesh>
            ))}
        </group>
      </group>
    </group>
  );
};
