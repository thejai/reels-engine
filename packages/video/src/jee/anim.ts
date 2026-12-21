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
    // camera block as tracks
    if (shot.camera) {
      const c = shot.camera;
      if (c.from || c.to) {
        const a = c.from ?? c.to!;
        const b = c.to ?? c.from!;
        add("camera", "position", st.from, a, "inOut");
        add("camera", "position", st.from + st.frames - 1, b, "inOut");
      }
      if (c.lookAt) {
        add("camera", "lookAt", st.from, c.lookAt, "inOut");
        add("camera", "lookAt", st.from + st.frames - 1, c.lookAt, "inOut");
      }
      if (c.fov) add("camera", "fov", st.from, c.fov, "inOut");
    }
    for (const tr of tracks) {
      for (const [t, v] of tr.keys) add(tr.target, tr.prop, st.from + Math.round(Math.max(0, Math.min(1, t)) * (st.frames - 1)), v, tr.ease);
    }
  });
  for (const keys of tl.values()) keys.sort((a, b) => a.f - b.f);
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
