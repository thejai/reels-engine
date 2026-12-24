/** Two projectiles, same speed, 30° and 60°. Real numbers: u = 20 m/s, g = 10 m/s². */
export const U = 20;
export const G = 10;
export const R0 = 0.35; // ball radius; centres travel at this height above the ground at launch/landing
export const RANGE = (U * U * Math.sin((2 * 30 * Math.PI) / 180)) / G; // 34.64 m, the same for both

export type BallId = "a" | "b";
export const BALL = {
  a: { deg: 30, lane: -0.9, color: "#22d3ee", label: "30°" },
  b: { deg: 60, lane: 0.9, color: "#fb923c", label: "60°" },
} as const;

export const flightTime = (deg: number) => (2 * U * Math.sin((deg * Math.PI) / 180)) / G; // 2.0 s / 3.46 s
export const maxHeight = (deg: number) => (U * Math.sin((deg * Math.PI) / 180)) ** 2 / (2 * G); // 5 m / 15 m

/** centre of the ball `tau` seconds after launch (clamped to the flight) */
export function posAt(id: BallId, tau: number): [number, number, number] {
  const { deg, lane } = BALL[id];
  const th = (deg * Math.PI) / 180;
  const T = flightTime(deg);
  const s = Math.max(0, Math.min(T, tau));
  return [U * Math.cos(th) * s, R0 + U * Math.sin(th) * s - 0.5 * G * s * s, lane];
}

export const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** The animation runs at u = 20 m/s; the JEE Main 2023 question has u = 40 m/s. Labels show the real values:
 *  lengths scale with u² (×4), speeds and times with u (×2). */
export const SHOW = { len: 4, speed: 2, time: 2 };
