/** Posting times ("19:30", India time) as real moments. India has no daylight saving: always +5:30. */
const IST = 5.5 * 3600 * 1000;
const DAY = 86_400_000;
/** a reel approved up to this long after a posting time still takes it */
export const GRACE_MS = 30 * 60_000;

export const cleanTimes = (times: string[]) => [...new Set(times.map((x) => x.trim()).filter((x) => /^([01]\d|2[0-3]):[0-5]\d$/.test(x)))].sort();

function around(times: string[], now: number) {
  const midnight = Math.floor((now + IST) / DAY) * DAY - IST;
  const day = cleanTimes(times).map((x) => (Number(x.slice(0, 2)) * 60 + Number(x.slice(3))) * 60_000);
  return (d: number) => day.map((ms) => midnight + d * DAY + ms);
}

/** Posting times that are open now: reached, and not older than the grace period. */
export function dueSlots(times: string[], now = Date.now()): Date[] {
  const at = around(times, now);
  return [...at(-1), ...at(0)].filter((x) => x <= now && now - x < GRACE_MS).map((x) => new Date(x));
}

/** The next n posting times; "taken" ones (already used) are left out. */
export function nextSlots(times: string[], n: number, taken: Date[] = [], now = Date.now()): Date[] {
  if (!cleanTimes(times).length) return [];
  const at = around(times, now);
  const used = new Set(taken.map((x) => x.getTime()));
  const out: Date[] = dueSlots(times, now).filter((x) => !used.has(x.getTime()));
  for (let d = 0; out.length < n; d++) out.push(...at(d).filter((x) => x > now).map((x) => new Date(x)));
  return out.slice(0, n);
}
