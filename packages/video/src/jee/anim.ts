/**
 * Turns per-shot tracks and physics motions into global keyframes, and evaluates any
 * object property at any frame. State persists across shots (what moved stays moved).
 */
import type { JeeObject, JeeScript, Motion, Track, Vec3 } from "./types";

export type ShotTime = { from: number; frames: number };
type Key = { f: number; v: unknown; ease: Track["ease"] };
export type Timeline = Map<string, Key[]>; // "id.prop" -> keys sorted by frame

const easeFn = (e: Track["ease"] | undefined, x: number) => {
  switch (e) {
    case "linear":
      return x;
    case "in":
      return x * x;
    case "out":
      return 1 - (1 - x) * (1 - x);
    case "bounce": {
      const n = 7.5625;
      const d = 2.75;
      if (x < 1 / d) return n * x * x;
      if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
      if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
      return n * (x -= 2.625 / d) * x + 0.984375;
    }
    default:
      return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  }
};

const lerp = (a: unknown, b: unknown, t: number): unknown => {
  if (typeof a === "number" && typeof b === "number") return a + (b - a) * t;
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.map((x, i) => (typeof x === "number" ? x + ((b[i] as number) - x) * t : t < 0.5 ? x : b[i]));
  if (typeof a === "string" && typeof b === "string" && /^#[0-9a-f]{6}$/i.test(a) && /^#[0-9a-f]{6}$/i.test(b)) {
    const pa = parseInt(a.slice(1), 16);
    const pb = parseInt(b.slice(1), 16);
    const c = [16, 8, 0].map((s) => Math.round(((pa >> s) & 255) + (((pb >> s) & 255) - ((pa >> s) & 255)) * t));
    return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  }
  return t < 1 ? a : b;
};

const g0 = 9.8;

/** physics presets -> keyframes sampled ~10x per second of the shot */
function motionKeys(m: Motion, base: JeeObject | undefined, frames: number, fps: number): Track[] {
  const N = Math.max(4, Math.round((frames / fps) * 10));
  const p0: Vec3 = (base?.position ?? [0, 0, 0]) as Vec3;
  const keys: [number, unknown][] = [];
  switch (m.type) {
    case "projectile": {
      const g = m.g ?? g0;
      const a = (m.angleDeg * Math.PI) / 180;
      const vx = m.v0 * Math.cos(a);
      const vy = m.v0 * Math.sin(a);
      const T = m.duration ?? (2 * vy) / g;
      const start = m.from ?? p0;
      for (let i = 0; i <= N; i++) {
        const t = (i / N) * T;
        keys.push([i / N, [start[0] + vx * t, Math.max(0, start[1] + vy * t - 0.5 * g * t * t), start[2]]]);
      }
      return [{ target: m.target, prop: "position", keys, ease: "linear" }];
    }
    case "fall": {
      const g = m.g ?? g0;
      const T = Math.sqrt((2 * m.height) / g);
      for (let i = 0; i <= N; i++) {
        const t = (i / N) * T;
        keys.push([i / N, [p0[0], Math.max(p0[1] - m.height, p0[1] - 0.5 * g * t * t), p0[2]]]);
      }
      return [{ target: m.target, prop: "position", keys, ease: "linear" }];
    }
    case "rotate": {
      const r0 = (base?.rotation ?? [0, 0, 0]) as Vec3;
      const idx = { x: 0, y: 1, z: 2 }[m.axis];
      const end = [...r0] as Vec3;
      end[idx] = (end[idx] ?? 0) + 360 * m.turns;
      return [{ target: m.target, prop: "rotation", keys: [[0, r0], [1, end]], ease: "linear" }];
    }
    case "shm": {
      const idx = { x: 0, y: 1, z: 2 }[m.axis];
      for (let i = 0; i <= N * 2; i++) {
        const t = i / (N * 2);
        const p = [...p0] as Vec3;
        p[idx] = (p[idx] ?? 0) + m.amplitude * Math.sin(2 * Math.PI * m.cycles * t);
        keys.push([t, p]);
      }
      return [{ target: m.target, prop: "position", keys, ease: "linear" }];
    }
    case "orbit": {
      for (let i = 0; i <= N * 2; i++) {
        const t = i / (N * 2);
        const a = 2 * Math.PI * m.turns * t;
        keys.push([t, m.plane === "xy" ? [m.center[0] + m.radius * Math.cos(a), m.center[1] + m.radius * Math.sin(a), m.center[2]] : [m.center[0] + m.radius * Math.cos(a), m.center[1], m.center[2] + m.radius * Math.sin(a)]]);
      }
      return [{ target: m.target, prop: "position", keys, ease: "linear" }];
    }
    case "slide":
      return [{ target: m.target, prop: "position", keys: [[0, p0], [1, m.to]], ease: "inOut" }];
    case "climb":
      return [{ target: m.target, prop: "position", keys: [[0, p0], [1, m.to]], ease: "linear" }];
  }
}

/** rough bounding radius of an object, metres */
function objRadius(o: JeeObject): number {
  const s = o.size ?? [];
  switch (o.kind) {
    case "ball": case "hemisphere": case "charge": case "planet": return s[0] ?? 0.25;
    case "ring": case "disc": case "lens": case "atom": return (s[0] ?? 0.5) + 0.1;
    case "block": case "plate": case "tank": case "polyhedron": return Math.max(s[0] ?? 0.5, s[1] ?? 0.5, s[2] ?? 0.5) * 0.6;
    case "cylinder": case "cone": return Math.max(s[0] ?? 0.3, (s[1] ?? 0.6) / 2);
    case "rod": case "plank": case "incline": case "magnet": case "field": case "coil": return (s[0] ?? 1.5) / 2;
    case "table": case "ceiling": case "wall": return Math.max(s[0] ?? 2, s[2] ?? 1) / 2;
    case "monkey": return 0.75;
    case "person": return 0.9;
    case "car": return 0.5;
    case "tree": return 1.3;
    case "lattice": return (s[0] ?? 1) * 0.9;
    case "orbital": return 0.7;
    case "axes": return (s[0] ?? 2) * 0.6;
    case "grid3d": { const [nx, ny, nz] = (o.dims ?? [3, 2, 2]) as number[]; return Math.hypot(nx!, ny!, nz!) * (s[0] ?? 0.5) * 0.5; }
    case "molecule": { const at = o.atoms ?? []; if (!at.length) return 0.5; const c = at.reduce<number[]>((a, b) => [a[0]! + b.at[0] / at.length, a[1]! + b.at[1] / at.length, a[2]! + b.at[2] / at.length], [0, 0, 0]); return Math.max(...at.map((a) => Math.hypot(a.at[0] - c[0]!, a.at[1] - c[1]!, a.at[2] - c[2]!))) + 0.3; }
    case "label": return 0.15;
    default: return 0.3;
  }
}

/** how much of the 9:16 frame (from the top) each overlay covers */
const COVER: Record<string, number> = { question: 0.44, answer: 0.44, formula: 0.3, title: 0.2, stat: 0.17, trap: 0.0, timer: 0.0, cta: 0.0 };

const v3 = {
  sub: (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k],
  len: (a: Vec3) => Math.hypot(a[0], a[1], a[2]),
  norm: (a: Vec3): Vec3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};

export function buildTimeline(script: JeeScript, shots: ShotTime[], fps: number): Timeline {
  const tl: Timeline = new Map();
  const add = (target: string, prop: string, f: number, v: unknown, ease: Track["ease"]) => {
    const k = `${target}.${prop}`;
    if (!tl.has(k)) tl.set(k, []);
    tl.get(k)!.push({ f, v, ease });
  };
  // where each object is at the start of each shot (for motions relative to the current state)
  const objById = new Map(script.world.map((o) => [o.id, o]));
  script.shots.forEach((shot, i) => {
    const st = shots[i];
    if (!st) return;
    const tracks: Track[] = [...(shot.tracks ?? [])];
    for (const m of shot.motions ?? []) {
      const cur = objById.get(m.target);
      const pos = cur ? (valueAt(tl, m.target, "position", st.from, cur.position ?? [0, 0, 0]) as Vec3) : undefined;
      const rot = cur ? (valueAt(tl, m.target, "rotation", st.from, cur.rotation ?? [0, 0, 0]) as Vec3) : undefined;
      tracks.push(...motionKeys(m, cur ? { ...cur, position: pos, rotation: rot } : undefined, st.frames, fps));
    }
    for (const tr of tracks) {
      for (const [t, v] of tr.keys) add(tr.target, tr.prop, st.from + Math.round(Math.max(0, Math.min(1, t)) * (st.frames - 1)), v, tr.ease);
    }
  });
  for (const keys of tl.values()) keys.sort((a, b) => a.f - b.f);

  // ---- camera, second pass: frame what is on screen so it fills the free part of the phone frame
  const posAt = (o: JeeObject, f: number) => valueAt(tl, o.id, "position", f, o.position ?? [0, 0, 0]) as Vec3;
  const resolve = (p: unknown, f: number): Vec3 | null => {
    if (Array.isArray(p)) return p as Vec3;
    if (typeof p !== "string") return null;
    const m = p.match(/^obj:([\w-]+)(?:\+\[([-\d.e]+),\s*([-\d.e]+),\s*([-\d.e]+)\])?$/);
    const o = m && objById.get(m[1]!);
    if (!o) return null;
    const b = posAt(o, f);
    return [b[0] + Number(m![2] ?? 0), b[1] + Number(m![3] ?? 0), b[2] + Number(m![4] ?? 0)];
  };
  script.shots.forEach((shot, i) => {
    const st = shots[i];
    if (!st) return;
    const c = shot.camera ?? {};
    const fov = c.fov ?? 38;
    if (c.fov) add("camera", "fov", st.from, c.fov, "inOut");
    const covers = (shot.overlays ?? []).map((o) => COVER[o.kind] ?? 0);
    const isCta = (shot.overlays ?? []).some((o) => o.kind === "cta");
    const f = st.from + Math.round(st.frames * 0.6);
    // bounding sphere of everything visible in this shot
    const pts: { p: Vec3; r: number }[] = [];
    for (const o of script.world) {
      const vis = valueAt(tl, o.id, "visible", f, o.visible ?? true) as boolean;
      if (!vis || (valueAt(tl, o.id, "opacity", f, o.opacity ?? 1) as number) < 0.05 || o.kind === "label") continue;
      const linePts = [...(o.points ?? []), ...(o.from ? [o.from] : []), ...(o.to ? [o.to] : [])].map((p) => resolve(p, f)).filter((p): p is Vec3 => !!p);
      if (linePts.length) linePts.forEach((p) => pts.push({ p, r: 0.08 }));
      else {
        const p = posAt(o, f);
        const r = objRadius(o);
        // origin of blocks/cylinders/monkeys is not their centre
        const cy = o.kind === "block" || o.kind === "cylinder" || o.kind === "cone" ? (o.size?.[1] ?? 0.4) / 2 : o.kind === "monkey" ? -0.55 : o.kind === "person" ? 0.9 : o.kind === "tree" ? 1.4 : 0;
        pts.push({ p: [p[0], p[1] + cy, p[2]], r });
      }
    }
    let lookAt = c.lookAt ?? [0, 1.4, 0];
    let from = c.from ?? c.to ?? [0, 1.8, 6];
    let to = c.to ?? c.from ?? from;
    if (pts.length && (c as { fit?: boolean }).fit !== false) {
      const lo: Vec3 = [Infinity, Infinity, Infinity];
      const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
      for (const { p, r } of pts) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, p[k]! - r); hi[k] = Math.max(hi[k]!, p[k]! + r); }
      const centre: Vec3 = v3.mul(v3.add(lo, hi), 0.5);
      // size seen by the camera: the larger of width/height (a flat ring is not as big as its 3D diagonal)
      const R = Math.max(0.35, Math.max(hi[0]! - lo[0]!, hi[1]! - lo[1]!, (hi[2]! - lo[2]!) * 0.6) / 2);
      // free vertical band between the overlays (top) and the subtitles (bottom)
      const top = isCta ? 0.15 : Math.max(0.08, ...covers) + 0.02;
      // subtitles may overlap the lower edge of the scene a little
      const bottom = 0.84;
      const band = bottom - top;
      const t2 = Math.tan(((fov / 2) * Math.PI) / 180);
      const D = Math.min(16, Math.max(1.1, Math.max(R / (band * t2), R / (0.9 * 0.5625 * t2)) * 1.02));
      const hh = D * t2;
      // aim above the content so it sits in the middle of the free band
      lookAt = v3.add(centre, [0, ((top + bottom) / 2 - 0.5) * 2 * hh, 0]);
      const L0 = c.lookAt ?? centre;
      const dFrom = v3.norm(v3.len(v3.sub(from, L0)) > 0.01 ? v3.sub(from, L0) : [0, 0.25, 1]);
      const dTo = v3.norm(v3.len(v3.sub(to, L0)) > 0.01 ? v3.sub(to, L0) : dFrom);
      const ratio = c.from && c.to ? Math.min(1.15, Math.max(0.8, v3.len(v3.sub(c.to, L0)) / Math.max(0.01, v3.len(v3.sub(c.from, L0))))) : 0.92;
      from = v3.add(lookAt, v3.mul(dFrom, D));
      to = v3.add(lookAt, v3.mul(dTo, D * ratio));
      for (const cam of [from, to]) cam[1] = Math.max(0.25, cam[1]);
    }
    add("camera", "position", st.from, from, "inOut");
    add("camera", "position", st.from + st.frames - 1, to, "inOut");
    add("camera", "lookAt", st.from, lookAt, "inOut");
    add("camera", "lookAt", st.from + st.frames - 1, lookAt, "inOut");
  });
  for (const k of ["camera.position", "camera.lookAt", "camera.fov"]) tl.get(k)?.sort((a, b) => a.f - b.f);
  return tl;
}

export function valueAt(tl: Timeline, target: string, prop: string, frame: number, fallback: unknown): unknown {
  const keys = tl.get(`${target}.${prop}`);
  if (!keys || keys.length === 0) return fallback;
  if (frame < keys[0]!.f) {
    // before the first key: interpolate from the base value if the first key sits inside an animated span
    return fallback;
  }
  for (let i = keys.length - 1; i >= 0; i--) {
    const k = keys[i]!;
    if (frame >= k.f) {
      const next = keys[i + 1];
      if (!next || next.f === k.f) return k.v;
      const t = (frame - k.f) / (next.f - k.f);
      return lerp(k.v, next.v, easeFn(next.ease, Math.max(0, Math.min(1, t))));
    }
  }
  return fallback;
}
