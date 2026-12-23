import { posAt, RANGE, type BallId } from "./physics";

export type Cam = { pos: [number, number, number]; look: [number, number, number]; fov: number };
type V = [number, number, number];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** named camera set-ups; t (seconds) lets them drift so no shot is ever frozen */
export const CAMS = {
  // behind and beside the launchers, both barrels big in frame
  close: (t: number): Cam => ({ pos: [4.4 - 0.1 * t, 2.2 + 0.03 * t, 8.8 - 0.12 * t], look: [1.7, 1.45, 0], fov: 44 }),
  // the whole flight: low behind the launch line, looking down-range (heights stand up, range runs into depth)
  wide: (t: number): Cam => ({ pos: [-8 + 0.25 * t, 2.4 + 0.1 * t, 3.2], look: [10, 4.5, 0], fov: 56 }),
  // three-quarter view from the side: both arcs side by side
  side: (t: number): Cam => ({ pos: [3 + 0.4 * t, 8, 27 - 0.15 * t], look: [17.5, 6.8, 0], fov: 50 }),
  // at the landing spot
  target: (t: number): Cam => ({ pos: [27.5 - 0.1 * t, 2.4, 6.8], look: [RANGE, 0.9, 0], fov: 44 }),
  // high, for the height towers
  towers: (t: number): Cam => ({ pos: [4 + 0.3 * t, 11, 21], look: [17.3, 7.5, 0], fov: 54 }),
  // slowly circling the whole field
  orbit: (t: number): Cam => {
    const a = -0.9 + t * 0.05;
    return { pos: [17 + 30 * Math.cos(a), 10, 30 * Math.sin(a) * -1], look: [17, 5, 0], fov: 50 };
  },
  follow: (id: BallId, tau: number): Cam => {
    const p = posAt(id, tau) as V;
    return { pos: add(p, [-5, 0.9, 6]), look: add(p, [1.2, -0.3, 0]), fov: 50 };
  },
};

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10));
export function blend(a: Cam, b: Cam, k: number): Cam {
  const e = smooth(k);
  const m = (x: V, y: V): V => [x[0] + (y[0] - x[0]) * e, x[1] + (y[1] - x[1]) * e, x[2] + (y[2] - x[2]) * e];
  return { pos: m(a.pos, b.pos), look: m(a.look, b.look), fov: a.fov + (b.fov - a.fov) * e };
}

/** shots: [startSecond, camera(t)] — each one eases in from the previous over `over` seconds */
export function cameraAt(t: number, shots: [number, (t: number) => Cam][], over = 0.9): Cam {
  let i = 0;
  while (i + 1 < shots.length && shots[i + 1]![0] <= t) i++;
  const [s, f] = shots[i]!;
  const cur = f(t - s);
  if (i === 0 || t - s >= over) return cur;
  const [ps, pf] = shots[i - 1]!;
  return blend(pf(t - ps), cur, (t - s) / over);
}
