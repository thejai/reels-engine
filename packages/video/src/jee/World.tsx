/**
 * The 3D world: a soft studio cyclorama, physical materials, and every object kind the JEE
 * director can place (mechanics, electricity, optics, chemistry, 3D maths, characters).
 */
import { useMemo } from "react";
import * as THREE from "three";
import { valueAt, type Timeline } from "./anim";
import type { JeeObject, MaterialPreset, PointRef, Vec3 } from "./types";

const DEG = Math.PI / 180;

export const THEMES = {
  "studio-dark": { bg: "#2a3550", floor: "#1d2638", fog: "#2a3550", key: "#ffffff", fill: "#7fb0ff", rim: "#ffb36a", top: "#0e1526" },
  "studio-light": { bg: "#dcd6cc", floor: "#e6e0d6", fog: "#dcd6cc", key: "#fff6e8", fill: "#cfe0ff", rim: "#ffffff", top: "#b9b2a6" },
  sand: { bg: "#c9a77c", floor: "#d8b98e", fog: "#c9a77c", key: "#fff1dc", fill: "#ffd6a0", rim: "#ffffff", top: "#8a6a48" },
} as const;

const matCache = new Map<string, THREE.Material>();
/** Materials are cached: creating new ones every frame made each frame ~3x slower to render. */
export function material(preset: MaterialPreset | undefined, color: string | undefined, opacity = 1): THREE.Material {
  const key = `${preset ?? "ceramic"}|${color ?? ""}|${opacity.toFixed(2)}`;
  const hit = matCache.get(key);
  if (hit) return hit;
  const m = makeMaterial(preset, color, opacity);
  matCache.set(key, m);
  return m;
}

function makeMaterial(preset: MaterialPreset | undefined, color: string | undefined, opacity = 1): THREE.Material {
  const c = new THREE.Color(color ?? "#f2efe9");
  const transparent = opacity < 1;
  switch (preset) {
    case "metal":
      return new THREE.MeshStandardMaterial({ color: color ?? "#c9ced6", metalness: 0.9, roughness: 0.28, transparent, opacity });
    case "gold":
      return new THREE.MeshStandardMaterial({ color: color ?? "#e2b04a", metalness: 1, roughness: 0.25, transparent, opacity });
    case "copper":
      return new THREE.MeshStandardMaterial({ color: color ?? "#c97a4a", metalness: 1, roughness: 0.3, transparent, opacity });
    case "glass":
      return new THREE.MeshPhysicalMaterial({ color: color ?? "#dff3ff", metalness: 0, roughness: 0.05, transparent: true, opacity: Math.min(opacity, 0.28), clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide, depthWrite: false });
    case "liquid":
      return new THREE.MeshPhysicalMaterial({ color: color ?? "#2a9fd6", roughness: 0.1, transparent: true, opacity: Math.min(opacity, 0.75), clearcoat: 1 });
    case "wood":
      return new THREE.MeshStandardMaterial({ color: color ?? "#b98a55", roughness: 0.7 });
    case "rubber":
      return new THREE.MeshStandardMaterial({ color: color ?? "#2c2c30", roughness: 0.9 });
    case "glow":
      return new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.6, roughness: 0.4, transparent, opacity });
    case "chalk":
      return new THREE.MeshStandardMaterial({ color: c, roughness: 1, transparent, opacity });
    case "plastic":
      return new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2, transparent, opacity });
    default:
      // ceramic: the soft matte-gloss look of the reference reels
      return new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.35, transparent, opacity });
  }
}

/** Resolve "obj:id+[dx,dy,dz]" to a point using the object's current position. */
export function resolvePoint(p: PointRef | undefined, posOf: (id: string) => Vec3 | null): Vec3 {
  if (!p) return [0, 0, 0];
  if (Array.isArray(p)) return p as Vec3;
  const m = p.match(/^obj:([\w-]+)(?:\+\[([-\d.e]+),\s*([-\d.e]+),\s*([-\d.e]+)\])?$/);
  if (!m) return [0, 0, 0];
  const base = posOf(m[1]!) ?? [0, 0, 0];
  return [base[0] + Number(m[2] ?? 0), base[1] + Number(m[3] ?? 0), base[2] + Number(m[4] ?? 0)];
}

// ------------------------------------------------------------------ text sprite labels
const labelCache = new Map<string, THREE.Texture>();
function labelTexture(text: string, color = "#ffffff", bg = "rgba(20,22,28,0.78)") {
  const key = `${text}|${color}|${bg}`;
  const hit = labelCache.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const font = "600 64px Inter, 'Noto Sans Devanagari', sans-serif";
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 56;
  canvas.width = w;
  canvas.height = 104;
  ctx.font = font;
  ctx.fillStyle = bg;
  const r = 26;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, 104, r);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.fillText(text, 28, 54);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  labelCache.set(key, tex);
  return tex;
}

export const Label: React.FC<{ text: string; at: Vec3; size?: number; color?: string; bg?: string; opacity?: number }> = ({ text, at, size = 0.22, color, bg, opacity = 1 }) => {
  const tex = labelTexture(text, color, bg);
  const img = tex.image as HTMLCanvasElement;
  const aspect = img.width / img.height;
  return (
    <sprite position={at} scale={[size * aspect, size, 1]} renderOrder={10}>
      <spriteMaterial map={tex} transparent opacity={opacity} depthTest={false} />
    </sprite>
  );
};

// ------------------------------------------------------------------ glow + flow
let glowTex: THREE.Texture | null = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.25, "rgba(255,255,255,0.55)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}
export const Glow: React.FC<{ at: Vec3; size: number; color: string; opacity?: number }> = ({ at, size, color, opacity = 0.9 }) => (
  <sprite position={at} scale={[size, size, 1]} renderOrder={5}>
    <spriteMaterial map={glowTexture()} color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} />
  </sprite>
);

/** bright dots travelling along a polyline: energy / force / light "flowing" */
const FlowDots: React.FC<{ pts: Vec3[]; color: string; frame: number; n?: number; speed?: number; r?: number }> = ({ pts, color, frame, n = 4, speed = 0.012, r = 0.03 }) => {
  if (pts.length < 2) return null;
  const v = pts.map((p) => new THREE.Vector3(...p));
  const lens = v.slice(1).map((p, i) => p.distanceTo(v[i]!));
  const total = lens.reduce((a, b) => a + b, 0);
  if (total < 0.05) return null;
  const at = (u: number) => {
    let d = u * total;
    for (let i = 0; i < lens.length; i++) {
      if (d <= lens[i]!) return v[i]!.clone().lerp(v[i + 1]!, d / lens[i]!);
      d -= lens[i]!;
    }
    return v.at(-1)!.clone();
  };
  return (
    <group>
      {Array.from({ length: n }, (_, k) => {
        const u = (frame * speed + k / n) % 1;
        const p = at(u);
        return (
          <group key={k}>
            <mesh position={p} material={material("glow", "#ffffff")}>
              <sphereGeometry args={[r, 12, 12]} />
            </mesh>
            <Glow at={p.toArray() as Vec3} size={r * 9} color={color} opacity={0.7} />
          </group>
        );
      })}
    </group>
  );
};

// ------------------------------------------------------------------ helpers
const Tube: React.FC<{ pts: Vec3[]; r: number; mat: THREE.Material; progress?: number; closed?: boolean }> = ({ pts, r, mat, progress = 1 }) => {
  const geo = useMemo(() => {
    if (pts.length < 2) return null;
    const v = pts.map((p) => new THREE.Vector3(...p));
    // cut the polyline at `progress` of its length (ray / wire drawing on)
    const lens = v.slice(1).map((p, i) => p.distanceTo(v[i]!));
    const total = lens.reduce((a, b) => a + b, 0);
    let left = total * Math.max(0.001, Math.min(1, progress));
    const cut = [v[0]!];
    for (let i = 0; i < lens.length; i++) {
      if (left >= lens[i]!) {
        cut.push(v[i + 1]!);
        left -= lens[i]!;
      } else {
        cut.push(v[i]!.clone().lerp(v[i + 1]!, left / lens[i]!));
        break;
      }
    }
    if (cut.length < 2) return null;
    const path = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 0; i < cut.length - 1; i++) path.add(new THREE.LineCurve3(cut[i]!, cut[i + 1]!));
    return new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, Math.max(8, cut.length * 12), r, 10, false);
  }, [JSON.stringify(pts), r, progress]);
  if (!geo) return null;
  return <mesh geometry={geo} material={mat} castShadow />;
};

const Arrow: React.FC<{ from: Vec3; to: Vec3; color: string; r?: number; label?: string; progress?: number; frame?: number }> = ({ from, to, color, r = 0.035, label, progress = 1, frame }) => {
  const a = new THREE.Vector3(...from);
  const b0 = new THREE.Vector3(...to);
  const b = a.clone().lerp(b0, Math.max(0.001, progress));
  const dir = b.clone().sub(a);
  const len = dir.length();
  if (len < 0.01) return null;
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const head = Math.min(len * 0.35, r * 6);
  const mid = a.clone().add(dir.clone().multiplyScalar((len - head) / 2 / len));
  const tip = a.clone().add(dir.clone().multiplyScalar((len - head / 2) / len));
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.35 }), [color]);
  return (
    <group>
      <mesh position={mid} quaternion={q} material={mat}>
        <cylinderGeometry args={[r, r, len - head, 16]} />
      </mesh>
      <mesh position={tip} quaternion={q} material={mat}>
        <coneGeometry args={[r * 2.6, head, 20]} />
      </mesh>
      {frame !== undefined && progress > 0.9 && len > 0.3 && <FlowDots pts={[a.toArray() as Vec3, b.toArray() as Vec3]} color={color} frame={frame} n={3} speed={0.02} r={r * 0.7} />}
      <Glow at={tip.toArray() as Vec3} size={r * 10} color={color} opacity={0.45} />
      {label && progress > 0.6 && <Label text={label} at={[b.x + 0.1, b.y + 0.1, b.z]} size={0.14} color={color} />}
    </group>
  );
};

const ELEMENT: Record<string, { c: string; r: number }> = {
  H: { c: "#f4f4f4", r: 0.16 }, C: { c: "#3a3a3a", r: 0.24 }, N: { c: "#3d6fe0", r: 0.23 }, O: { c: "#e0423a", r: 0.22 }, F: { c: "#8fe04a", r: 0.2 },
  Cl: { c: "#3fc45a", r: 0.28 }, Br: { c: "#a0342a", r: 0.3 }, I: { c: "#7a2ea0", r: 0.32 }, S: { c: "#e8c83a", r: 0.28 }, P: { c: "#f08a2a", r: 0.27 },
  Na: { c: "#9a6ae0", r: 0.3 }, K: { c: "#8a4ad0", r: 0.34 }, Mg: { c: "#4ad06a", r: 0.28 }, Ca: { c: "#5ac07a", r: 0.32 }, Fe: { c: "#d07a3a", r: 0.28 },
  Cu: { c: "#c97a4a", r: 0.28 }, Zn: { c: "#8a90a0", r: 0.28 }, Xe: { c: "#4ab8d0", r: 0.32 }, B: { c: "#f0b0a0", r: 0.22 }, Si: { c: "#d0b080", r: 0.27 },
};

// ------------------------------------------------------------------ characters
const Monkey: React.FC<{ color?: string; pose?: number }> = ({ color = "#7a4a2a", pose = 0 }) => {
  const fur = useMemo(() => material("plastic", color), [color]);
  const face = useMemo(() => material("plastic", "#e8c09a"), []);
  const dark = useMemo(() => material("plastic", "#1d1410"), []);
  const swing = Math.sin(pose * Math.PI * 2) * 0.2;
  const limb = (a: Vec3, b: Vec3, r: number, key: string) => {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const mid = A.clone().add(B).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    return (
      <mesh key={key} position={mid} quaternion={q} material={fur} castShadow>
        <capsuleGeometry args={[r, A.distanceTo(B), 6, 12]} />
      </mesh>
    );
  };
  return (
    <group>
      {/* hands gripping the rope (origin), one above the other */}
      <mesh position={[0, 0.02, 0.05]} material={face} castShadow><sphereGeometry args={[0.05, 16, 16]} /></mesh>
      <mesh position={[0, -0.1, 0.05]} material={face} castShadow><sphereGeometry args={[0.05, 16, 16]} /></mesh>
      {limb([-0.13, -0.5, -0.02], [-0.02, 0.02, 0.04], 0.042, "la")}
      {limb([0.13, -0.5, -0.02], [0.02, -0.1, 0.04], 0.042, "ra")}
      {/* head */}
      <mesh position={[0, -0.36, -0.06]} material={fur} castShadow><sphereGeometry args={[0.15, 28, 28]} /></mesh>
      <mesh position={[0, -0.4, 0.05]} material={face}><sphereGeometry args={[0.1, 24, 24]} /></mesh>
      {[-0.045, 0.045].map((x) => (
        <mesh key={x} position={[x, -0.35, 0.13]} material={dark}><sphereGeometry args={[0.02, 12, 12]} /></mesh>
      ))}
      {[-0.16, 0.16].map((x) => (
        <mesh key={x} position={[x, -0.34, -0.06]} material={face}><sphereGeometry args={[0.05, 16, 16]} /></mesh>
      ))}
      {/* body */}
      <mesh position={[0, -0.72, -0.08]} material={fur} castShadow><capsuleGeometry args={[0.16, 0.24, 8, 16]} /></mesh>
      <mesh position={[0, -0.72, 0.03]} material={face}><sphereGeometry args={[0.1, 16, 16]} /></mesh>
      {/* legs wrapped towards the rope, swinging a little */}
      {limb([-0.1, -0.92, -0.06], [-0.04, -1.08 + swing * 0.1, 0.06], 0.048, "ll")}
      {limb([0.1, -0.92, -0.06], [0.04, -1.02 - swing * 0.1, 0.06], 0.048, "rl")}
      {/* tail */}
      <mesh position={[0, -0.98, -0.24]} rotation={[0.9, 0, 0]} material={fur}><torusGeometry args={[0.14, 0.025, 8, 24, Math.PI * 1.3]} /></mesh>
    </group>
  );
};

const Person: React.FC<{ color?: string }> = ({ color = "#4a7ad0" }) => {
  const skin = useMemo(() => material("plastic", "#d9a27a"), []);
  const cloth = useMemo(() => material("plastic", color), [color]);
  return (
    <group>
      <mesh position={[0, 1.55, 0]} material={skin} castShadow>
        <sphereGeometry args={[0.13, 24, 24]} />
      </mesh>
      <mesh position={[0, 1.15, 0]} material={cloth} castShadow>
        <capsuleGeometry args={[0.17, 0.4, 8, 16]} />
      </mesh>
      {[-0.1, 0.1].map((x) => (
        <mesh key={x} position={[x, 0.45, 0]} material={cloth} castShadow>
          <capsuleGeometry args={[0.07, 0.7, 6, 10]} />
        </mesh>
      ))}
      {[-0.24, 0.24].map((x) => (
        <mesh key={x} position={[x, 1.1, 0]} material={skin} castShadow>
          <capsuleGeometry args={[0.05, 0.45, 6, 10]} />
        </mesh>
      ))}
    </group>
  );
};

// ------------------------------------------------------------------ one object
export const WorldObject: React.FC<{ o: JeeObject; tl: Timeline; frame: number; posOf: (id: string) => Vec3 | null }> = ({ o, tl, frame, posOf }) => {
  const pos = valueAt(tl, o.id, "position", frame, o.position ?? [0, 0, 0]) as Vec3;
  const rot = (valueAt(tl, o.id, "rotation", frame, o.rotation ?? [0, 0, 0]) as Vec3).map((d) => d * DEG) as Vec3;
  const scl = valueAt(tl, o.id, "scale", frame, 1) as number | Vec3;
  const opacity = valueAt(tl, o.id, "opacity", frame, o.opacity ?? 1) as number;
  const visible = valueAt(tl, o.id, "visible", frame, o.visible ?? true) as boolean;
  const progress = valueAt(tl, o.id, "progress", frame, 1) as number;
  const color = valueAt(tl, o.id, "color", frame, o.color) as string | undefined;
  const label = valueAt(tl, o.id, "label", frame, o.label) as string | undefined;
  const mat = useMemo(() => material(o.material, color, opacity), [o.material, color, opacity]);
  if (!visible || opacity <= 0.01) return null;
  const s = o.size ?? [];
  const scale = (Array.isArray(scl) ? scl : [scl, scl, scl]) as Vec3;
  const lab = label ? <Label text={label} at={[0, (s[1] ?? s[0] ?? 0.4) / 2 + 0.28, 0]} size={0.15} /> : null;

  // world-space kinds (drawn between points, not transformed)
  switch (o.kind) {
    case "rope":
    case "wire":
    case "path": {
      const pts = (o.points ?? []).map((p) => resolvePoint(p, posOf));
      const r = o.kind === "rope" ? 0.018 : o.kind === "wire" ? 0.02 : 0.012;
      const m = o.kind === "path" ? material("glow", color ?? "#ffd166", 0.85) : o.kind === "wire" ? material("copper", color) : material("rubber", color ?? "#c9a46a");
      return (
        <group>
          <Tube pts={pts} r={r} mat={m} progress={progress} />
          {o.kind !== "rope" && progress > 0.95 && <FlowDots pts={pts} color={color ?? (o.kind === "wire" ? "#ffd166" : "#ffe066")} frame={frame} n={o.kind === "wire" ? 6 : 4} />}
        </group>
      );
    }
    case "ray": {
      const pts = (o.points ?? []).map((p) => resolvePoint(p, posOf));
      return (
        <group>
          <Tube pts={pts} r={0.022} mat={material("glow", color ?? "#ffe066")} progress={progress} />
          {progress > 0.95 && <FlowDots pts={pts} color={color ?? "#ffe066"} frame={frame} n={5} speed={0.016} />}
        </group>
      );
    }
    case "arrow":
      return <Arrow from={resolvePoint(o.from, posOf)} to={resolvePoint(o.to, posOf)} color={color ?? "#ff5a4a"} label={label} progress={progress} frame={frame} />;
    case "spring": {
      const a = new THREE.Vector3(...resolvePoint(o.from, posOf));
      const b = new THREE.Vector3(...resolvePoint(o.to, posOf));
      const n = 14;
      const dir = b.clone().sub(a);
      const side = new THREE.Vector3(0, 0, 1).cross(dir.clone().normalize()).normalize().multiplyScalar(0.08);
      const pts: Vec3[] = [a.toArray() as Vec3];
      for (let i = 1; i < n * 2; i++) {
        const p = a.clone().add(dir.clone().multiplyScalar(i / (n * 2))).add(side.clone().multiplyScalar(i % 2 ? 1 : -1));
        pts.push(p.toArray() as Vec3);
      }
      pts.push(b.toArray() as Vec3);
      return <Tube pts={pts} r={0.012} mat={material("metal", color)} />;
    }
    case "label":
      return label ? <Label text={label} at={pos} size={s[0] ?? 0.16} color={color} opacity={opacity} /> : null;
    case "curve": {
      const [x0, x1] = o.range ?? [-2, 2];
      const pts: Vec3[] = [];
      let f: (x: number) => number = () => 0;
      try {
        f = new Function("x", `with (Math) { return ${o.formula ?? "0"}; }`) as (x: number) => number;
      } catch {
        /* bad formula: flat */
      }
      for (let i = 0; i <= 80; i++) {
        const x = x0 + ((x1 - x0) * i) / 80;
        const y = f(x);
        if (Number.isFinite(y)) pts.push([pos[0] + x, pos[1] + Math.max(-5, Math.min(5, y)), pos[2]]);
      }
      return <Tube pts={pts} r={0.02} mat={material("glow", color ?? "#4ad0ff")} progress={progress} />;
    }
    default:
      break;
  }

  let body: React.ReactNode = null;
  switch (o.kind) {
    case "block":
      body = (
        <mesh material={mat} castShadow receiveShadow position={[0, (s[1] ?? 0.4) / 2, 0]}>
          <boxGeometry args={[s[0] ?? 0.4, s[1] ?? 0.4, s[2] ?? s[0] ?? 0.4]} />
        </mesh>
      );
      break;
    case "ball":
      body = (
        <mesh material={mat} castShadow>
          <sphereGeometry args={[s[0] ?? 0.2, 48, 48]} />
        </mesh>
      );
      break;
    case "hemisphere":
      body = (
        <mesh material={mat} castShadow rotation={[Math.PI, 0, 0]}>
          <sphereGeometry args={[s[0] ?? 0.3, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      );
      break;
    case "cylinder":
      body = (
        <mesh material={mat} castShadow receiveShadow position={[0, (s[1] ?? 0.6) / 2, 0]}>
          <cylinderGeometry args={[s[0] ?? 0.2, s[0] ?? 0.2, s[1] ?? 0.6, 48]} />
        </mesh>
      );
      break;
    case "cone":
      body = (
        <mesh material={mat} castShadow position={[0, (s[1] ?? 0.6) / 2, 0]}>
          <coneGeometry args={[s[0] ?? 0.25, s[1] ?? 0.6, 48]} />
        </mesh>
      );
      break;
    case "rod":
    case "plank":
      body = (
        <mesh material={mat} castShadow receiveShadow>
          <boxGeometry args={[s[0] ?? 1.6, o.kind === "rod" ? 0.05 : s[1] ?? 0.06, o.kind === "rod" ? 0.05 : s[2] ?? 0.3]} />
        </mesh>
      );
      break;
    case "disc":
      body = (
        <mesh material={mat} castShadow rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[s[0] ?? 0.4, s[0] ?? 0.4, s[1] ?? 0.06, 64]} />
        </mesh>
      );
      break;
    case "ring":
      body = (
        <mesh material={mat} castShadow>
          <torusGeometry args={[s[0] ?? 0.4, s[1] ?? 0.04, 24, 96]} />
        </mesh>
      );
      break;
    case "incline": {
      const L = s[0] ?? 2;
      const a = (o.angle ?? 30) * DEG;
      const shape = new THREE.Shape();
      shape.moveTo(-L / 2, 0);
      shape.lineTo(L / 2, 0);
      shape.lineTo(L / 2, L * Math.tan(a));
      shape.closePath();
      body = (
        <mesh material={mat} castShadow receiveShadow position={[0, 0, -(s[1] ?? 0.8) / 2]}>
          <extrudeGeometry args={[shape, { depth: s[1] ?? 0.8, bevelEnabled: false }]} />
        </mesh>
      );
      break;
    }
    case "table":
      body = (
        <group>
          <mesh material={material("wood", color)} castShadow receiveShadow position={[0, (s[1] ?? 0.9) - 0.04, 0]}>
            <boxGeometry args={[s[0] ?? 2, 0.08, s[2] ?? 1]} />
          </mesh>
          {[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([x, z], i) => (
            <mesh key={i} material={material("wood", "#8a6038")} castShadow position={[(x! * ((s[0] ?? 2) - 0.12)) / 2, ((s[1] ?? 0.9) - 0.08) / 2, (z! * ((s[2] ?? 1) - 0.12)) / 2]}>
              <boxGeometry args={[0.07, (s[1] ?? 0.9) - 0.08, 0.07]} />
            </mesh>
          ))}
        </group>
      );
      break;
    case "wall":
    case "ceiling":
      body = (
        <mesh material={mat} receiveShadow castShadow>
          <boxGeometry args={[s[0] ?? 3, s[1] ?? 0.1, s[2] ?? 1]} />
        </mesh>
      );
      break;
    case "pulley":
      body = (
        <group>
          <mesh material={material("metal", undefined)} castShadow rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[s[0] ?? 0.18, s[0] ?? 0.18, 0.07, 48]} />
          </mesh>
          <mesh material={material("rubber", undefined)} rotation={[0, 0, 0]}>
            <torusGeometry args={[s[0] ?? 0.18, 0.02, 12, 48]} />
          </mesh>
          <mesh material={material("metal", "#555")} position={[0, (s[0] ?? 0.18) + 0.12, 0]}>
            <boxGeometry args={[0.04, 0.24, 0.04]} />
          </mesh>
        </group>
      );
      break;
    case "charge": {
      const pos2 = (o.sign ?? 1) > 0;
      const cr = s[0] ?? 0.14;
      const col = color ?? (pos2 ? "#ff4a3d" : "#3d8bff");
      body = (
        <group>
          <mesh material={material("plastic", col)} castShadow>
            <sphereGeometry args={[cr, 40, 40]} />
          </mesh>
          <mesh material={material("glow", col, 0.35)}>
            <sphereGeometry args={[cr * 1.15, 24, 24]} />
          </mesh>
          <Glow at={[0, 0, 0]} size={cr * 7 * (1 + 0.08 * Math.sin(frame / 6))} color={col} opacity={0.55} />
          {/* the sign as solid bars, readable from any angle */}
          <mesh position={[0, 0, cr * 0.98]} material={material("glow", "#ffffff")}>
            <boxGeometry args={[cr * 0.9, cr * 0.2, cr * 0.1]} />
          </mesh>
          {pos2 && (
            <mesh position={[0, 0, cr * 0.98]} material={material("glow", "#ffffff")}>
              <boxGeometry args={[cr * 0.2, cr * 0.9, cr * 0.1]} />
            </mesh>
          )}
        </group>
      );
      break;
    }
    case "plate":
      body = (
        <mesh material={material("metal", color)} castShadow>
          <boxGeometry args={[s[0] ?? 0.05, s[1] ?? 1.2, s[2] ?? 1]} />
        </mesh>
      );
      break;
    case "battery":
      body = (
        <group>
          <mesh material={material("plastic", "#2c2c30")} castShadow rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.12, 0.12, 0.5, 32]} />
          </mesh>
          <mesh material={material("plastic", "#e8a03a")} position={[0.18, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.121, 0.121, 0.14, 32]} />
          </mesh>
        </group>
      );
      break;
    case "resistor":
      body = (
        <mesh material={material("plastic", color ?? "#d8b78a")} castShadow rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.07, 0.3, 8, 16]} />
        </mesh>
      );
      break;
    case "bulb":
      body = (
        <group>
          <mesh material={material("glow", color ?? "#ffe08a", 0.95)}>
            <sphereGeometry args={[0.16, 32, 32]} />
          </mesh>
          <mesh material={material("metal", undefined)} position={[0, -0.2, 0]}>
            <cylinderGeometry args={[0.07, 0.07, 0.12, 24]} />
          </mesh>
          <pointLight color={color ?? "#ffe08a"} intensity={2 * opacity} distance={3} />
        </group>
      );
      break;
    case "magnet":
      body = (
        <group>
          <mesh material={material("plastic", "#d8443a")} castShadow position={[-(s[0] ?? 0.8) / 4, 0, 0]}>
            <boxGeometry args={[(s[0] ?? 0.8) / 2, 0.2, 0.2]} />
          </mesh>
          <mesh material={material("plastic", "#3a6ad8")} castShadow position={[(s[0] ?? 0.8) / 4, 0, 0]}>
            <boxGeometry args={[(s[0] ?? 0.8) / 2, 0.2, 0.2]} />
          </mesh>
        </group>
      );
      break;
    case "coil": {
      const pts: Vec3[] = [];
      const turns = s[2] ?? 8;
      for (let i = 0; i <= turns * 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        pts.push([((s[1] ?? 0.8) * i) / (turns * 24) - (s[1] ?? 0.8) / 2, Math.cos(a) * (s[0] ?? 0.2), Math.sin(a) * (s[0] ?? 0.2)]);
      }
      body = <Tube pts={pts} r={0.015} mat={material("copper", undefined)} />;
      break;
    }
    case "field":
      // a sheet of field lines along +x
      body = (
        <group>
          {Array.from({ length: 5 }, (_, i) => (
            <Arrow key={i} from={[-(s[0] ?? 1.5) / 2, (i - 2) * 0.25, 0]} to={[(s[0] ?? 1.5) / 2, (i - 2) * 0.25, 0]} color={color ?? "#7ad0ff"} r={0.012} progress={progress} />
          ))}
        </group>
      );
      break;
    case "lens": {
      const r = s[0] ?? 0.5;
      const convex = (o.sign ?? 1) > 0;
      body = (
        <mesh material={material("glass", color ?? "#cfefff", 0.5)} scale={[convex ? 0.25 : 0.12, 1, 1]}>
          <sphereGeometry args={[r, 48, 48]} />
        </mesh>
      );
      break;
    }
    case "mirror":
      body = (
        <mesh material={material("metal", "#dfe8f0")} castShadow>
          <boxGeometry args={[0.03, s[0] ?? 1, s[1] ?? 0.8]} />
        </mesh>
      );
      break;
    case "tank": {
      const w = s[0] ?? 1;
      const h = s[1] ?? 0.8;
      const level = Math.max(0, Math.min(1, (o.angle ?? 60) / 100)) * progress;
      body = (
        <group>
          <mesh material={material("glass", undefined)} position={[0, h / 2, 0]}>
            <boxGeometry args={[w, h, s[2] ?? w]} />
          </mesh>
          <mesh material={material("liquid", color)} position={[0, (h * level) / 2, 0]}>
            <boxGeometry args={[w * 0.98, h * level, (s[2] ?? w) * 0.98]} />
          </mesh>
        </group>
      );
      break;
    }
    case "monkey":
      body = <Monkey color={color} pose={frame / 40} />;
      break;
    case "person":
      body = <Person color={color} />;
      break;
    case "car":
      body = (
        <group>
          <mesh material={material("plastic", color ?? "#d84a3a")} castShadow position={[0, 0.25, 0]}>
            <boxGeometry args={[0.9, 0.25, 0.45]} />
          </mesh>
          <mesh material={material("plastic", color ?? "#d84a3a")} castShadow position={[-0.05, 0.45, 0]}>
            <boxGeometry args={[0.5, 0.2, 0.42]} />
          </mesh>
          {[
            [-0.3, -0.24],
            [0.3, -0.24],
            [-0.3, 0.24],
            [0.3, 0.24],
          ].map(([x, z], i) => (
            <mesh key={i} material={material("rubber", undefined)} position={[x!, 0.12, z!]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.12, 0.12, 0.08, 24]} />
            </mesh>
          ))}
        </group>
      );
      break;
    case "planet":
      body = (
        <mesh material={o.material === "glow" ? mat : material("plastic", color ?? "#3a7ad8")} castShadow>
          <sphereGeometry args={[s[0] ?? 0.5, 64, 64]} />
        </mesh>
      );
      break;
    case "tree":
      body = (
        <group>
          <mesh material={material("wood", "#7a5232")} castShadow position={[0, (s[1] ?? 2.4) / 2, 0]}>
            <cylinderGeometry args={[0.09, 0.14, s[1] ?? 2.4, 16]} />
          </mesh>
          <mesh material={material("plastic", "#4a8a4a")} castShadow position={[0, (s[1] ?? 2.4) + 0.3, 0]}>
            <sphereGeometry args={[0.7, 32, 32]} />
          </mesh>
          <mesh material={material("wood", "#7a5232")} castShadow position={[0.5, (s[1] ?? 2.4) - 0.15, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.05, 0.06, 1.2, 12]} />
          </mesh>
        </group>
      );
      break;
    case "atom":
      body = (
        <group>
          <mesh material={material("glow", color ?? "#ff6a4a")}>
            <sphereGeometry args={[0.12, 32, 32]} />
          </mesh>
          {[0, 60, 120].map((a, i) => (
            <group key={a} rotation={[a * DEG, (a / 2) * DEG, 0]}>
              <mesh material={material("glow", "#7ad0ff", 0.5)}>
                <torusGeometry args={[s[0] ?? 0.5, 0.006, 8, 96]} />
              </mesh>
              <mesh material={material("glow", "#7ad0ff")} position={[Math.cos(frame / 10 + i * 2) * (s[0] ?? 0.5), Math.sin(frame / 10 + i * 2) * (s[0] ?? 0.5), 0]}>
                <sphereGeometry args={[0.035, 16, 16]} />
              </mesh>
            </group>
          ))}
        </group>
      );
      break;
    case "molecule": {
      const atoms = o.atoms ?? [];
      body = (
        <group>
          {atoms.map((a, i) => {
            const e = ELEMENT[a.el] ?? { c: "#c0c0c0", r: 0.24 };
            return (
              <group key={i}>
                <mesh material={material("plastic", e.c)} position={a.at} castShadow>
                  <sphereGeometry args={[e.r, 40, 40]} />
                </mesh>
                {e.r > 0.2 && <Label text={a.el} at={[a.at[0], a.at[1] + e.r + 0.12, a.at[2]]} size={0.16} />}
              </group>
            );
          })}
          {(o.bonds ?? []).map(([i, j, ord], k) => {
            const A = atoms[i]?.at;
            const B = atoms[j]?.at;
            if (!A || !B) return null;
            const offs = (ord ?? 1) === 1 ? [0] : (ord ?? 1) === 2 ? [-0.05, 0.05] : [-0.07, 0, 0.07];
            return offs.map((d, m) => <Tube key={`${k}-${m}`} pts={[[A[0], A[1] + d, A[2]], [B[0], B[1] + d, B[2]]]} r={0.04} mat={material("plastic", "#d8d8d8")} />);
          })}
        </group>
      );
      break;
    }
    case "lattice": {
      const a = s[0] ?? 1;
      const kind = o.lattice ?? "sc";
      const pts: { p: Vec3; c: string }[] = [];
      for (const x of [0, 1]) for (const y of [0, 1]) for (const z of [0, 1]) pts.push({ p: [(x - 0.5) * a, (y - 0.5) * a, (z - 0.5) * a], c: color ?? "#4a8ad8" });
      if (kind === "bcc") pts.push({ p: [0, 0, 0], c: "#e0a03a" });
      if (kind === "fcc" || kind === "nacl")
        for (const [x, y, z] of [[0.5, 0, 0], [-0.5, 0, 0], [0, 0.5, 0], [0, -0.5, 0], [0, 0, 0.5], [0, 0, -0.5]]) pts.push({ p: [x! * a, y! * a, z! * a], c: kind === "nacl" ? "#3fc45a" : "#e0a03a" });
      const edges: [Vec3, Vec3][] = [];
      for (const i of [-0.5, 0.5]) for (const j of [-0.5, 0.5]) {
        edges.push([[-0.5 * a, i * a, j * a], [0.5 * a, i * a, j * a]], [[i * a, -0.5 * a, j * a], [i * a, 0.5 * a, j * a]], [[i * a, j * a, -0.5 * a], [i * a, j * a, 0.5 * a]]);
      }
      body = (
        <group>
          {edges.map((e, i) => <Tube key={i} pts={e} r={0.008} mat={material("metal", "#9aa0aa")} />)}
          {pts.map((q, i) => (
            <mesh key={i} position={q.p} material={material("plastic", q.c)} castShadow>
              <sphereGeometry args={[a * 0.13, 32, 32]} />
            </mesh>
          ))}
        </group>
      );
      break;
    }
    case "orbital": {
      const kind = o.orbital ?? "s";
      const lobe = (rot: Vec3, c: string) => (
        <mesh material={material("glass", c, 0.55)} rotation={rot} position={[0, 0, 0]} scale={[0.55, 1, 0.55]}>
          <sphereGeometry args={[0.45, 32, 32, 0, Math.PI * 2, 0, Math.PI]} />
        </mesh>
      );
      body =
        kind === "s" ? (
          <mesh material={material("glass", color ?? "#7ad0ff", 0.5)}>
            <sphereGeometry args={[0.5, 48, 48]} />
          </mesh>
        ) : (
          <group rotation={kind === "px" ? [0, 0, Math.PI / 2] : kind === "pz" ? [Math.PI / 2, 0, 0] : kind === "dxy" ? [0, 0, Math.PI / 4] : [0, 0, 0]}>
            <group position={[0, 0.45, 0]}>{lobe([0, 0, 0], "#ff7a5a")}</group>
            <group position={[0, -0.45, 0]}>{lobe([Math.PI, 0, 0], "#5a9aff")}</group>
          </group>
        );
      break;
    }
    case "axes": {
      const L = s[0] ?? 2;
      body = (
        <group>
          <Arrow from={[-0.2, 0, 0]} to={[L, 0, 0]} color="#ff6a5a" r={0.015} label="x" />
          <Arrow from={[0, -0.2, 0]} to={[0, L, 0]} color="#5adf7a" r={0.015} label="y" />
          <Arrow from={[0, 0, -0.2]} to={[0, 0, L]} color="#5a9aff" r={0.015} label="z" />
        </group>
      );
      break;
    }
    case "surface": {
      const [x0, x1] = o.range ?? [-1.5, 1.5];
      let f: (x: number, y: number) => number = () => 0;
      try {
        f = new Function("x", "y", `with (Math) { return ${o.formula ?? "0"}; }`) as (x: number, y: number) => number;
      } catch {
        /* flat */
      }
      const geo = new THREE.PlaneGeometry(x1 - x0, x1 - x0, 48, 48);
      const p = geo.attributes.position!;
      for (let i = 0; i < p.count; i++) {
        const z = f(p.getX(i), p.getY(i));
        p.setZ(i, Number.isFinite(z) ? Math.max(-3, Math.min(3, z)) : 0);
      }
      geo.computeVertexNormals();
      body = <mesh geometry={geo} rotation={[-Math.PI / 2, 0, 0]} material={new THREE.MeshPhysicalMaterial({ color: color ?? "#4ab0ff", roughness: 0.35, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })} />;
      break;
    }
    case "polyhedron": {
      const sz = s[0] ?? 0.8;
      const g =
        o.shape === "tetrahedron" ? <tetrahedronGeometry args={[sz, 0]} /> : o.shape === "octahedron" ? <octahedronGeometry args={[sz, 0]} /> : o.shape === "pyramid" ? <coneGeometry args={[sz, sz * 1.2, 4]} /> : o.shape === "prism" ? <cylinderGeometry args={[sz, sz, sz * 1.4, 3]} /> : <boxGeometry args={[sz, s[1] ?? sz, s[2] ?? sz]} />;
      body = (
        <group>
          <mesh material={mat} castShadow receiveShadow>
            {g}
          </mesh>
          <lineSegments>
            <edgesGeometry args={[(() => {
              if (o.shape === "tetrahedron") return new THREE.TetrahedronGeometry(sz, 0);
              if (o.shape === "octahedron") return new THREE.OctahedronGeometry(sz, 0);
              if (o.shape === "pyramid") return new THREE.ConeGeometry(sz, sz * 1.2, 4);
              if (o.shape === "prism") return new THREE.CylinderGeometry(sz, sz, sz * 1.4, 3);
              return new THREE.BoxGeometry(sz, s[1] ?? sz, s[2] ?? sz);
            })()]} />
            <lineBasicMaterial color="#1b1d22" />
          </lineSegments>
        </group>
      );
      break;
    }
    case "grid3d": {
      const [nx, ny, nz] = (o.dims ?? [3, 2, 2]) as [number, number, number];
      const st = s[0] ?? 0.5;
      const edges: [Vec3, Vec3][] = [];
      for (let x = 0; x <= nx; x++) for (let y = 0; y <= ny; y++) edges.push([[x * st, y * st, 0], [x * st, y * st, nz * st]]);
      for (let x = 0; x <= nx; x++) for (let z = 0; z <= nz; z++) edges.push([[x * st, 0, z * st], [x * st, ny * st, z * st]]);
      for (let y = 0; y <= ny; y++) for (let z = 0; z <= nz; z++) edges.push([[0, y * st, z * st], [nx * st, y * st, z * st]]);
      body = (
        <group>
          {edges.map((e, i) => <Tube key={i} pts={e} r={0.012} mat={material("wood", "#c9a46a")} />)}
        </group>
      );
      break;
    }
  }
  return (
    <group position={pos} rotation={rot} scale={scale}>
      {body}
      {lab}
    </group>
  );
};

/** Infinite studio: floor + a huge dome; fog melts both into the background colour (no visible edges). */
export const Studio: React.FC<{ theme: keyof typeof THEMES }> = ({ theme }) => {
  const t = THEMES[theme];
  // matte floor whose edge fades to transparent, so it melts into the backdrop (no hard horizon, no fog on the scene)
  const floor = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0, "#fff");
    grd.addColorStop(0.35, "#fff");
    grd.addColorStop(1, "#000");
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 256);
    const alpha = new THREE.CanvasTexture(c);
    return new THREE.MeshStandardMaterial({ color: t.floor, roughness: 0.85, metalness: 0, envMapIntensity: 0.3, transparent: true, alphaMap: alpha, depthWrite: false });
  }, [t.floor]);
  // vertical gradient: dark at the top, a soft glow at the horizon (no fog on the dome)
  const dome = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
        uniforms: { top: { value: new THREE.Color(t.top) }, mid: { value: new THREE.Color(t.bg) } },
        vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: "uniform vec3 top; uniform vec3 mid; varying vec3 vP; void main(){ float h = smoothstep(0.0, 0.75, vP.y); gl_FragColor = vec4(mix(mid, top, h), 1.0); }",
      }),
    [t.top, t.bg],
  );
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={floor}>
        <circleGeometry args={[16, 64]} />
      </mesh>
      <mesh material={dome}>
        <sphereGeometry args={[45, 32, 16]} />
      </mesh>
    </group>
  );
};
