import { useMemo } from "react";
import * as THREE from "three";
import { clockFaceTexture, rotiTexture, tableclothTexture, wallTexture } from "./textures";

const steel = new THREE.MeshStandardMaterial({ color: "#c9ced4", metalness: 0.55, roughness: 0.32 });
const wood = new THREE.MeshStandardMaterial({ color: "#5b3420", roughness: 0.6 });
const gold = new THREE.MeshStandardMaterial({ color: "#c99a3c", metalness: 0.6, roughness: 0.35 });

export const TABLE_Y = 0.78;

/** A wall clock; hour/minute in clock time. */
export const WallClock: React.FC<{ position: [number, number, number]; hour: number; minute: number; scale?: number }> = ({ position, hour, minute, scale = 1 }) => {
  const face = useMemo(() => new THREE.MeshStandardMaterial({ map: clockFaceTexture(), roughness: 0.6 }), []);
  const minA = -(minute / 60) * Math.PI * 2;
  const hourA = -(((hour % 12) + minute / 60) / 12) * Math.PI * 2;
  return (
    <group position={position} scale={scale}>
      <mesh material={wood} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.3, 0.3, 0.05, 48]} />
      </mesh>
      <mesh material={face} position={[0, 0, 0.026]}>
        <circleGeometry args={[0.26, 48]} />
      </mesh>
      <group position={[0, 0, 0.035]} rotation={[0, 0, hourA]}>
        <mesh position={[0, 0.07, 0]} material={wood}>
          <boxGeometry args={[0.022, 0.14, 0.01]} />
        </mesh>
      </group>
      <group position={[0, 0, 0.04]} rotation={[0, 0, minA]}>
        <mesh position={[0, 0.1, 0]} material={wood}>
          <boxGeometry args={[0.014, 0.2, 0.01]} />
        </mesh>
      </group>
    </group>
  );
};

export const DiningSet: React.FC<{ clock: { hour: number; minute: number } }> = ({ clock }) => {
  const cloth = useMemo(() => new THREE.MeshStandardMaterial({ map: tableclothTexture(), roughness: 0.9 }), []);
  const wall = useMemo(() => new THREE.MeshStandardMaterial({ map: wallTexture(), roughness: 0.95 }), []);
  const roti = useMemo(() => new THREE.MeshStandardMaterial({ map: rotiTexture(), roughness: 0.9 }), []);
  const dal = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e0a630", roughness: 0.4 }), []);
  const curtain = useMemo(() => new THREE.MeshStandardMaterial({ color: "#c08a2e", roughness: 0.7, side: THREE.DoubleSide }), []);

  // pleated curtain via a sine-displaced plane
  const curtainGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1.2, 3.2, 60, 1);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 26) * 0.05);
    g.computeVertexNormals();
    return g;
  }, []);

  return (
    <group>
      {/* back wall + floor */}
      <mesh material={wall} position={[0, 1.6, -2.2]} receiveShadow>
        <planeGeometry args={[8, 4.4]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[10, 10]} />
        <meshStandardMaterial color="#3a2218" roughness={0.9} />
      </mesh>
      <mesh geometry={curtainGeo} material={curtain} position={[-1.75, 1.7, -2.1]} />
      <mesh geometry={curtainGeo} material={curtain} position={[1.95, 1.7, -2.1]} />
      <WallClock position={[0.95, 2.35, -2.15]} hour={clock.hour} minute={clock.minute} scale={0.9} />
      {/* framed photo */}
      <group position={[-0.85, 2.3, -2.17]}>
        <mesh material={gold}>
          <boxGeometry args={[0.5, 0.62, 0.03]} />
        </mesh>
        <mesh position={[0, 0, 0.017]}>
          <planeGeometry args={[0.4, 0.52]} />
          <meshStandardMaterial color="#7a5a48" roughness={0.8} />
        </mesh>
      </group>

      {/* table with hanging cloth */}
      <mesh material={cloth} position={[0, TABLE_Y, 0.55]} receiveShadow castShadow>
        <boxGeometry args={[2.4, 0.04, 1.3]} />
      </mesh>
      <mesh material={cloth} position={[0, TABLE_Y - 0.36, 1.2]} receiveShadow>
        <boxGeometry args={[2.4, 0.72, 0.01]} />
      </mesh>

      {/* thali with roti and katori of dal */}
      <group position={[0.02, TABLE_Y + 0.025, 0.95]}>
        <mesh material={steel} receiveShadow castShadow>
          <cylinderGeometry args={[0.26, 0.24, 0.025, 64]} />
        </mesh>
        <mesh material={roti} position={[-0.06, 0.018, 0.02]} rotation={[0, 0.4, 0]} castShadow>
          <cylinderGeometry args={[0.13, 0.13, 0.012, 48]} />
        </mesh>
        <mesh material={roti} position={[-0.03, 0.03, 0.04]} rotation={[0.05, 1.1, 0.03]} castShadow>
          <cylinderGeometry args={[0.12, 0.12, 0.012, 48]} />
        </mesh>
        <mesh material={steel} position={[0.14, 0.035, -0.06]} castShadow>
          <cylinderGeometry args={[0.07, 0.05, 0.05, 32, 1, true]} />
        </mesh>
        <mesh material={dal} position={[0.14, 0.05, -0.06]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.064, 32]} />
        </mesh>
      </group>
      {/* steel glass of water */}
      <group position={[0.62, TABLE_Y + 0.1, 0.85]}>
        <mesh material={steel} castShadow>
          <cylinderGeometry args={[0.06, 0.05, 0.18, 32, 1, true]} />
        </mesh>
        <mesh material={steel} position={[0, -0.09, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.05, 32]} />
        </mesh>
      </group>
    </group>
  );
};
