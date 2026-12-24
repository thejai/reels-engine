/** What a video cost to make: stored as integer paise, shown in rupees (and dollars). */
export type VideoCost = { claudeUsd?: number; voiceUsd?: number; computeUsd?: number; totalUsd?: number; usdInr?: number; runs?: number; last?: { voiceChars?: number; cpuMinutes?: number } };

export const rupees = (paise: number | null | undefined) =>
  paise === null || paise === undefined ? null : `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const dollars = (usd: number | undefined) => (usd === undefined ? "" : `$${usd < 0.01 ? usd.toFixed(3) : usd.toFixed(2)}`);

/** one line: "₹12.40 · Claude ₹9.10 · voice ₹2.50 · render ₹0.80" */
export function costLine(paise: number | null | undefined, c: VideoCost | null | undefined) {
  const total = rupees(paise);
  if (!total) return null;
  const r = c?.usdInr ?? 85;
  const part = (usd: number | undefined) => `₹${((usd ?? 0) * r).toFixed(2)}`;
  return { total, usd: dollars(c?.totalUsd), parts: [`Claude ${part(c?.claudeUsd)}`, `voice ${part(c?.voiceUsd)}`, `render ${part(c?.computeUsd)}`], runs: c?.runs ?? 1 };
}
