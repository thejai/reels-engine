/**
 * When to post each reel. Learned from the account's own reels: how much better or worse a reel did than the reels
 * around it, by hour of the day (India time). Until there are enough of them, general evening-first times are used.
 * Pure functions: the worker plans with them and the website explains with them.
 */
const IST = 5.5 * 3600_000;
const DAY = 86_400_000;
export type Metrics = { views?: number; reach?: number; likes?: number };
/** one posted reel; early: its numbers are from about 48 hours after posting, otherwise from much later */
export type Result = { at: Date; series: string | null; m: Metrics; early: boolean };
export type Seen = { at: Date; series: string | null; value: number };
export type Pick = { key: string; at: Date; why: string };

export const istDate = (d: number | Date) => new Date(Number(d) + IST).toISOString().slice(0, 10);
const minuteOf = (d: Date) => Math.floor(((d.getTime() + IST) % DAY) / 60_000);
const weekend = (date: string) => [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());
export const atIst = (date: string, minute: number) => new Date(Date.parse(`${date}T00:00:00Z`) - IST + minute * 60_000);
const median = (x: number[]) => { const s = [...x].sort((a, b) => a - b), n = s.length; return n ? (s[(n - 1) >> 1]! + s[n >> 1]!) / 2 : 0; };

/** Each reel against the ten nearest in time, so growth of the account does not look like a good hour. 0 = as usual, 0.7 = twice as many. */
export function compare<T extends Result>(all: T[]): (T & { value: number })[] {
  const views = all.some((r) => (r.m.views ?? 0) > 0);
  const raw = all
    .filter((r) => (views ? r.m.views !== undefined : r.m.likes !== undefined))
    .map((r) => {
      const l = (x: number) => Math.log(1 + Math.max(0, x)), v = r.m.views ?? 0;
      return { r, x: views ? 0.5 * l(v) + 0.3 * l(r.m.reach ?? v) + 0.2 * l(r.m.likes ?? 0) : l(r.m.likes ?? 0) };
    });
  return raw.flatMap(({ r, x }) => {
    const near = raw.filter((o) => o.r !== r && o.r.early === r.early).sort((a, b) => Math.abs(+a.r.at - +r.at) - Math.abs(+b.r.at - +r.at)).slice(0, 10);
    return near.length < 3 ? [] : [{ ...r, value: Math.max(-2, Math.min(2, x - median(near.map((o) => o.x)))) }];
  });
}

/** General times for India: the evening first, some afternoon and early morning. Only a start: about two reels outweigh it. */
const general = (minute: number) => {
  const h = minute / 60, hill = (c: number, w: number, y: number) => y * Math.exp(-((h - c) ** 2) / (2 * w * w));
  return 0.35 * Math.max(hill(19.5, 1.2, 1), hill(21.5, 1, 0.85), hill(16.5, 1.2, 0.6), hill(13, 1, 0.45), hill(7.5, 0.8, 0.45));
};
const TIMES = Array.from({ length: 32 }, (_, i) => 7 * 60 + i * 30); // 7:00 to 22:30

export function rate(seen: Seen[], series: string | null, date: string, minute: number, now: number) {
  let sum = 2 * general(minute), weight = 2, near = 0;
  for (const s of seen) {
    const dh = (minuteOf(s.at) - minute) / 60;
    if (Math.abs(dh) > 3) continue;
    const w = Math.exp(-(dh * dh) / 2) * (s.series === series ? 1 : 0.5) * (weekend(istDate(s.at)) === weekend(date) ? 1 : 0.6) * 0.5 ** ((now - +s.at) / (60 * DAY));
    sum += w * s.value;
    weight += w;
    if (Math.abs(dh) <= 1) near++;
  }
  return { score: sum / weight, near, weight: weight - 2 };
}

/**
 * One posting time per key on this day, best ones first, at least 2.5 hours apart when the day allows it.
 * Every fifth day one reel tries an hour with little data: without that the bot could never find a better time.
 */
export function planDay(date: string, keys: { key: string; series: string | null }[], seen: Seen[], o: { taken?: Date[]; notBefore?: number; now?: number; explore?: boolean } = {}): Pick[] {
  const now = o.now ?? Date.now();
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY);
  const taken = (o.taken ?? []).map(Number);
  // series take turns at equal times, so a good hour and a good series are not mixed up
  let left = keys.map((_, i) => keys[(i + day) % keys.length]!);
  const out: Pick[] = [];
  const free = (gap: number) => TIMES.map((minute) => ({ minute, at: +atIst(date, minute) })).filter((x) => x.at >= (o.notBefore ?? 0) && taken.every((y) => Math.abs(y - x.at) >= gap * 60_000));
  const take = (k: { key: string }, at: number, why: string) => {
    out.push({ key: k.key, at: new Date(at), why });
    taken.push(at);
    left = left.filter((x) => x !== k);
  };
  if (o.explore !== false && seen.length >= 6 && day % 5 === 4 && left[0]) {
    const k = left[0];
    const rare = free(150).map((x) => ({ x, r: rate(seen, k.series, date, x.minute, now) })).sort((a, b) => a.r.weight - b.r.weight || general(b.x.minute) - general(a.x.minute))[0];
    if (rare) take(k, rare.x.at, "Trying a new hour, to learn from it");
  }
  while (left.length) {
    const times = [150, 60, 30].map(free).find((x) => x.length);
    if (!times) break;
    let best: { k: (typeof left)[number]; at: number; r: ReturnType<typeof rate> } | null = null;
    for (const k of left) for (const x of times) {
      const r = rate(seen, k.series, date, x.minute, now);
      if (!best || r.score > best.r.score + 1e-9) best = { k, at: x.at, r };
    }
    const n = best!.r.near;
    take(best!.k, best!.at, n >= 2 ? `Learned from ${n} of your reels posted around this time` : seen.length >= 6 ? "Good general time; few of your reels were posted around it yet" : "General good time, until enough of your own reels have numbers");
  }
  return out;
}
