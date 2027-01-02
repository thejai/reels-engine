/**
 * The 3D world of the projectile reels: an evening sports ground under floodlights, two launchers
 * (30° cyan, 60° orange), glowing balls with trails, height towers, velocity arrows, a bucket.
 * Everything is drawn from the state handed in for the current frame; nothing animates by itself.
 */
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { BALL, flightTime, maxHeight, posAt, R0, RANGE, SHOW, U, type BallId } from "./physics";

export type BallState = { tau: number | null; trail: number; ghost?: number; stopwatch?: boolean };
export type SceneState = {
  /** 0..1: launcher + ball scale (a launcher can stay hidden until it is revealed) */
  show?: Record<BallId, number>;
  balls: Record<BallId, BallState>;
  /** seconds since each ball landed (bursts), null = not yet */
  landed: Record<BallId, number | null>;
  pillars: Record<BallId, number>; // 0..1 grown
  arrows: Record<BallId, number>; // 0..1 velocity components shown
  angleArcs: number; // 0..1
  /** 0..1 aiming arrows (before launch) */
  aim?: Record<BallId, number>;
  bucket: boolean;
  target: number; // 0..1 target ring glow
  camera: { pos: [number, number, number]; look: [number, number, number]; fov: number };
};

const DEG = Math.PI / 180;

// ------------------------------------------------------------ cached textures
const cache = new Map<string, THREE.Texture>();
function fieldTexture() {
  const key = "field";
  if (cache.has(key)) return cache.get(key)!;
  // covers x -20..60 (80 m) and z -20..20 (40 m): 25.6 px per metre
  const W = 2048, H = 1024, ppm = W / 80;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const X = (x: number) => (x + 20) * ppm;
  const Z = (z: number) => (z + 20) * ppm;
  // mowing stripes every 4 m
  for (let x = -20; x < 60; x += 4) {
    g.fillStyle = Math.round((x + 20) / 4) % 2 ? "#2f7d3c" : "#378a45";
    g.fillRect(X(x), 0, 4 * ppm + 1, H);
  }
  // soft vignette towards the edges
  const vg = g.createRadialGradient(X(17), Z(0), 60, X(17), Z(0), W * 0.62);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,20,10,0.55)");
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
  // lanes
  g.fillStyle = "rgba(255,255,255,0.07)";
  g.fillRect(X(-1), Z(-2.1), RANGE * ppm + 4 * ppm, 4.2 * ppm);
  // distance lines + numbers
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (let x = 5; x <= 40; x += 5) {
    g.strokeStyle = "rgba(255,255,255,0.55)";
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(X(x), Z(-3.2));
    g.lineTo(X(x), Z(3.2));
    g.stroke();
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.font = "800 56px Inter, sans-serif";
    g.save();
    g.translate(X(x), Z(-5.2));
    g.rotate(Math.PI / 2);
    g.fillText(`${x * SHOW.len} m`, 0, 0);
    g.restore();
  }
  // launch line
  g.strokeStyle = "rgba(255,255,255,0.95)";
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(X(0), Z(-4));
  g.lineTo(X(0), Z(4));
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  cache.set(key, t);
  return t;
}

function labelTexture(text: string, color: string, bg: string, font = 900) {
  const key = `l|${text}|${color}|${bg}|${font}`;
  if (cache.has(key)) return cache.get(key)!;
  const c = document.createElement("canvas");
  const g = c.getContext("2d")!;
  g.font = `${font} 120px Inter, sans-serif`;
  const w = Math.ceil(g.measureText(text).width) + 90;
  c.width = w;
  c.height = 190;
  const g2 = c.getContext("2d")!;
  if (bg !== "none") {
    g2.fillStyle = bg;
    const r = 60;
    g2.beginPath();
    g2.roundRect(4, 8, w - 8, 174, r);
    g2.fill();
  }
  g2.font = `${font} 120px Inter, sans-serif`;
  g2.fillStyle = color;
  g2.textAlign = "center";
  g2.textBaseline = "middle";
  g2.fillText(text, w / 2, 100);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

function glowTexture() {
  if (cache.has("glow")) return cache.get("glow")!;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.25, "rgba(255,255,255,0.55)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  cache.set("glow", t);
  return t;
}

const envCache = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
export const Env: React.FC = () => {
  const { gl, scene } = useThree();
  let tex = envCache.get(gl);
  if (!tex) {
    const pm = new THREE.PMREMGenerator(gl);
    tex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    envCache.set(gl, tex);
  }
  if (scene.environment !== tex) {
    scene.environment = tex;
    scene.environmentIntensity = 0.55;
  }
  return null;
};

export const Camera: React.FC<{ cam: SceneState["camera"] }> = ({ cam }) => {
  const { camera } = useThree();
  useEffect(() => {
    camera.position.set(...cam.pos);
    (camera as THREE.PerspectiveCamera).fov = cam.fov;
    (camera as THREE.PerspectiveCamera).near = 0.1;
    (camera as THREE.PerspectiveCamera).far = 600;
    camera.lookAt(new THREE.Vector3(...cam.look));
    (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
  });
  return null;
};

// ------------------------------------------------------------ pieces
const Label: React.FC<{ text: string; at: [number, number, number]; h?: number; color?: string; bg?: string; opacity?: number }> = ({ text, at, h = 0.9, color = "#ffffff", bg = "rgba(10,14,28,0.82)", opacity = 1 }) => {
  const tex = labelTexture(text, color, bg);
  const img = tex.image as HTMLCanvasElement;
  const w = (h * img.width) / img.height;
  if (opacity <= 0.01) return null;
  return (
    <sprite position={at} scale={[w, h, 1]} renderOrder={10}>
      <spriteMaterial map={tex} transparent opacity={opacity} depthTest={false} depthWrite={false} />
    </sprite>
  );
};

const Glow: React.FC<{ at: [number, number, number]; size: number; color: string; opacity?: number }> = ({ at, size, color, opacity = 0.8 }) => (
  <sprite position={at} scale={[size, size, 1]}>
    <spriteMaterial map={glowTexture()} color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} />
  </sprite>
);

const Sky: React.FC = () => {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {},
        vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
        fragmentShader: `varying vec3 vP;
          void main(){
            float y = vP.y;
            vec3 top = vec3(0.03,0.06,0.16);
            vec3 mid = vec3(0.16,0.17,0.38);
            vec3 hor = vec3(0.98,0.52,0.32);
            vec3 c = mix(hor, mid, smoothstep(0.0, 0.16, y));
            c = mix(c, top, smoothstep(0.16, 0.6, y));
            c = mix(vec3(0.05,0.09,0.07), c, smoothstep(-0.04, 0.0, y));
            gl_FragColor = vec4(c,1.0);
          }`,
      }),
    [],
  );
  return (
    <mesh material={mat} position={[17, 0, 0]}>
      <sphereGeometry args={[260, 32, 16]} />
    </mesh>
  );
};

const Stadium: React.FC = () => {
  const stand = useMemo(() => new THREE.MeshStandardMaterial({ color: "#141a2c", roughness: 0.9 }), []);
  const seats = useMemo(() => new THREE.MeshStandardMaterial({ color: "#2b3352", roughness: 0.8 }), []);
  const pole = useMemo(() => new THREE.MeshStandardMaterial({ color: "#3a4256", roughness: 0.6, metalness: 0.4 }), []);
  const towers: [number, number][] = [[-30, -42], [-30, 42], [70, -42], [70, 42], [20, -48], [20, 48]];
  return (
    <group>
      {/* stands on three sides */}
      <mesh material={stand} position={[20, 4, -46]}>
        <boxGeometry args={[130, 8, 6]} />
      </mesh>
      <mesh material={seats} position={[20, 7, -44]} rotation={[-0.5, 0, 0]}>
        <boxGeometry args={[130, 0.4, 8]} />
      </mesh>
      <mesh material={stand} position={[20, 4, 46]}>
        <boxGeometry args={[130, 8, 6]} />
      </mesh>
      <mesh material={stand} position={[86, 5, 0]}>
        <boxGeometry args={[6, 10, 96]} />
      </mesh>
      {towers.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh material={pole} position={[0, 14, 0]}>
            <cylinderGeometry args={[0.35, 0.5, 28, 8]} />
          </mesh>
          <mesh position={[0, 28.5, 0]}>
            <boxGeometry args={[4, 2.2, 0.6]} />
            <meshStandardMaterial color="#fffbe8" emissive="#fff3c4" emissiveIntensity={2.5} />
          </mesh>
          <Glow at={[0, 28.5, 0]} size={26} color="#fff1c2" opacity={0.55} />
        </group>
      ))}
    </group>
  );
};

const Field: React.FC<{ target: number }> = ({ target }) => {
  const tex = fieldTexture();
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[20, 0, 0]}>
        <planeGeometry args={[80, 40]} />
        <meshStandardMaterial map={tex} roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[20, -0.02, 0]}>
        <planeGeometry args={[400, 400]} />
        <meshStandardMaterial color="#1c4a26" roughness={1} />
      </mesh>
      {/* landing target */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[RANGE, 0.03, 0]}>
        <ringGeometry args={[1.55, 1.85, 48]} />
        <meshBasicMaterial color="#facc15" transparent opacity={0.55 + 0.45 * target} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[RANGE, 0.025, 0]}>
        <circleGeometry args={[1.55, 48]} />
        <meshBasicMaterial color="#facc15" transparent opacity={0.08 + 0.22 * target} />
      </mesh>
      {target > 0.01 && <Glow at={[RANGE, 0.4, 0]} size={6 + 4 * target} color="#facc15" opacity={0.35 * target} />}
    </group>
  );
};

/** launch pad: glowing ring under the ball, an aiming arrow at the launch angle, the angle arc and its label */
const Launcher: React.FC<{ id: BallId; arc: number; aim: number }> = ({ id, arc, aim }) => {
  const { deg, lane, color } = BALL[id];
  const th = deg * DEG;
  const L = 2.7;
  const d = new THREE.Vector3(Math.cos(th), Math.sin(th), 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  const o = new THREE.Vector3(0, R0, lane);
  const mid = o.clone().addScaledVector(d, 0.45 + (L - 0.45) / 2);
  const tip = o.clone().addScaledVector(d, L + 0.25);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, lane]}>
        <ringGeometry args={[0.55, 0.75, 40]} />
        <meshBasicMaterial color={color} transparent opacity={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, lane]}>
        <circleGeometry args={[0.55, 40]} />
        <meshBasicMaterial color="#0b1020" transparent opacity={0.7} />
      </mesh>
      <Glow at={[0, 0.1, lane]} size={2.6} color={color} opacity={0.45} />
      {aim > 0.01 && (
        <group>
          <mesh position={mid} quaternion={q}>
            <cylinderGeometry args={[0.07, 0.07, L - 0.45, 10]} />
            <meshBasicMaterial color={color} transparent opacity={0.95 * aim} />
          </mesh>
          <mesh position={tip} quaternion={q}>
            <coneGeometry args={[0.2, 0.5, 16]} />
            <meshBasicMaterial color={color} transparent opacity={aim} />
          </mesh>
        </group>
      )}
      {arc > 0.01 && (
        <group position={[0, R0, lane]}>
          <mesh>
            <torusGeometry args={[1.5, 0.045, 6, 48, th * Math.min(1, arc * 1.2)]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.9 * arc} />
          </mesh>
          <mesh position={[1.4, 0, 0]}>
            <boxGeometry args={[2.8, 0.035, 0.035]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.55 * arc} />
          </mesh>
          <Label text={BALL[id].label} at={id === "b" ? [1.9 * Math.cos(th + 0.22), 1.9 * Math.sin(th + 0.22) + 0.2, 0] : [2.5 * Math.cos(th / 2), 2.5 * Math.sin(th / 2) - 0.1, 0]} h={0.6} color={color} opacity={arc} />
        </group>
      )}
    </group>
  );
};

const Trail: React.FC<{ id: BallId; tau: number; color: string; dashed?: boolean; opacity?: number }> = ({ id, tau, color, opacity = 0.9 }) => {
  const geo = useMemo(() => {
    const T = Math.min(tau, flightTime(BALL[id].deg));
    if (T < 0.03) return null;
    const n = Math.max(4, Math.round(70 * (T / 3.5)));
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) pts.push(new THREE.Vector3(...posAt(id, (T * i) / n)));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, 0.11, 8, false);
  }, [id, tau]);
  useEffect(() => () => geo?.dispose(), [geo]);
  if (!geo) return null;
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial color={color} transparent opacity={opacity} />
    </mesh>
  );
};

const Ball: React.FC<{ id: BallId; st: BallState }> = ({ id, st }) => {
  const { color } = BALL[id];
  const p = posAt(id, st.tau ?? 0);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color, metalness: 0.25, roughness: 0.18, emissive: color, emissiveIntensity: 0.55 }), [color]);
  const flying = st.tau !== null && st.tau > 0 && st.tau < flightTime(BALL[id].deg);
  const T = flightTime(BALL[id].deg);
  return (
    <group>
      {st.trail > 0 && st.tau !== null && <Trail id={id} tau={st.tau} color={color} opacity={0.85 * st.trail} />}
      {st.ghost !== undefined && st.ghost > 0 && <Trail id={id} tau={T} color={color} opacity={0.22 * st.ghost} />}
      <mesh material={mat} position={p}>
        <sphereGeometry args={[R0, 32, 20]} />
      </mesh>
      <Glow at={p} size={flying ? 3.2 : 2.2} color={color} opacity={0.75} />
      {/* fake contact shadow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[p[0], 0.02, p[2]]}>
        <circleGeometry args={[0.42 + 0.03 * (p[1] - R0), 24]} />
        <meshBasicMaterial color="#000000" transparent opacity={Math.max(0.05, 0.45 - 0.025 * (p[1] - R0))} depthWrite={false} />
      </mesh>
      {st.stopwatch && st.tau !== null && st.tau > 0 && (
        <Label text={`${Math.min(st.tau, T).toFixed(2)} s`} at={[p[0], p[1] + 1.1, p[2]]} h={0.8} color={color} />
      )}
    </group>
  );
};

const Burst: React.FC<{ id: BallId; s: number }> = ({ id, s }) => {
  if (s < 0 || s > 1.2) return null;
  const { color } = BALL[id];
  const p = posAt(id, 99);
  const k = s / 1.2;
  return (
    <group position={[p[0], 0.05, p[2]]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.4 + 3.4 * k, 0.6 + 3.6 * k, 40]} />
        <meshBasicMaterial color={color} transparent opacity={0.9 * (1 - k)} depthWrite={false} />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2 + (id === "a" ? 0 : 0.26);
        const r = 0.5 + 2.6 * k;
        const y = 0.3 + 2.2 * k - 2.6 * k * k;
        return (
          <mesh key={i} position={[Math.cos(a) * r, Math.max(0.05, y), Math.sin(a) * r]}>
            <sphereGeometry args={[0.09 * (1 - k * 0.6), 8, 6]} />
            <meshBasicMaterial color={i % 2 ? "#ffffff" : color} transparent opacity={1 - k} />
          </mesh>
        );
      })}
      <Glow at={[0, 0.5, 0]} size={5 * (1 - k * 0.5)} color={color} opacity={0.8 * (1 - k)} />
    </group>
  );
};

const Pillar: React.FC<{ id: BallId; k: number }> = ({ id, k }) => {
  if (k <= 0.001) return null;
  const { deg, color, lane } = BALL[id];
  const H = maxHeight(deg);
  const x = RANGE / 2;
  const h = H * k;
  const z = lane * 2.6; // pushed outward so the towers don't hide the arcs
  return (
    <group>
      <mesh position={[x, h / 2, z]}>
        <boxGeometry args={[0.7, Math.max(0.01, h), 0.7]} />
        <meshStandardMaterial color={color} transparent opacity={0.45} emissive={color} emissiveIntensity={0.5} depthWrite={false} />
      </mesh>
      <mesh position={[x, h, z]}>
        <boxGeometry args={[1.0, 0.12, 1.0]} />
        <meshBasicMaterial color={color} />
      </mesh>
      {/* line from the apex of the arc to the tower */}
      <mesh position={[x, H + R0, (lane + z) / 2]}>
        <boxGeometry args={[0.05, 0.05, Math.abs(z - lane)]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.8 * k} />
      </mesh>
      <Label text={`${Math.round(H * k * SHOW.len)} m`} at={[x, h + 1.0, z]} h={1.25} color="#ffffff" bg={id === "a" ? "rgba(8,120,140,0.92)" : "rgba(194,84,12,0.92)"} opacity={Math.min(1, k * 3)} />
    </group>
  );
};

const Arrow3: React.FC<{ from: [number, number, number]; dir: [number, number, number]; len: number; color: string; label?: string }> = ({ from, dir, len, color, label }) => {
  if (len < 0.05) return null;
  const d = new THREE.Vector3(...dir).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  const shaft = Math.max(0.01, len - 0.45);
  const mid = new THREE.Vector3(...from).addScaledVector(d, shaft / 2);
  const tip = new THREE.Vector3(...from).addScaledVector(d, shaft + 0.22);
  const end = new THREE.Vector3(...from).addScaledVector(d, len + 0.6);
  return (
    <group>
      <mesh position={mid} quaternion={q}>
        <cylinderGeometry args={[0.08, 0.08, shaft, 10]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh position={tip} quaternion={q}>
        <coneGeometry args={[0.22, 0.45, 14]} />
        <meshBasicMaterial color={color} />
      </mesh>
      {label && <Label text={label} at={[end.x, end.y, end.z]} h={0.52} color={color} />}
    </group>
  );
};

const Components: React.FC<{ id: BallId; k: number }> = ({ id, k }) => {
  if (k <= 0.01) return null;
  const { deg, lane, color } = BALL[id];
  const th = deg * DEG;
  const s = 0.16; // metres of arrow per m/s
  const o: [number, number, number] = [0, R0, lane];
  const vy = U * Math.sin(th);
  return (
    <group>
      <Arrow3 from={o} dir={[Math.cos(th), Math.sin(th), 0]} len={U * s * k} color="#ffffff" />
      <Arrow3 from={o} dir={[0, 1, 0]} len={vy * s * k} color={color} label={k > 0.8 ? `${(vy * SHOW.speed).toFixed(1)} m/s` : undefined} />
    </group>
  );
};

const Bucket: React.FC = () => {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e11d48", metalness: 0.35, roughness: 0.35, side: THREE.DoubleSide }), []);
  return (
    <group position={[RANGE, 0, 0]}>
      <mesh material={mat} position={[0, 0.5, 0]}>
        <cylinderGeometry args={[2.0, 1.7, 1.0, 40, 1, true]} />
      </mesh>
      <mesh position={[0, 1.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.0, 0.08, 8, 48]} />
        <meshStandardMaterial color="#f8fafc" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.7, 40]} />
        <meshStandardMaterial color="#7f1d1d" />
      </mesh>
    </group>
  );
};

export const World: React.FC<{ st: SceneState }> = ({ st }) => (
  <>
    <Env />
    <Camera cam={st.camera} />
    <color attach="background" args={["#0b1020"]} />
    <fog attach="fog" args={["#3a2a3a", 70, 230]} />
    <hemisphereLight args={["#a9c4ff", "#1c3a1f", 0.85]} />
    <directionalLight position={[-20, 40, 25]} intensity={1.6} color="#fff1d6" />
    <directionalLight position={[40, 20, -30]} intensity={0.6} color="#9ab8ff" />
    <Sky />
    <Stadium />
    <Field target={st.target} />
    {st.bucket && <Bucket />}
    {(["a", "b"] as BallId[]).map((id) => (
      <group key={id} scale={st.show ? Math.max(0.0001, st.show[id]) : 1} position={st.show && st.show[id] < 1 ? [0, 0, BALL[id].lane * (1 - st.show[id])] : [0, 0, 0]}>
        <Launcher id={id} arc={st.angleArcs} aim={st.aim ? st.aim[id] : st.balls[id].tau ? 0 : 1} />
        <Components id={id} k={st.arrows[id]} />
        <Ball id={id} st={st.balls[id]} />
        {st.landed[id] !== null && <Burst id={id} s={st.landed[id]!} />}
        <Pillar id={id} k={st.pillars[id]} />
      </group>
    ))}
  </>
);
