/**
 * The most one JEE reel may cost (autopilot setting, 30 rupees at first), earlier tries of the same reel included.
 * Every paid step asks first: Claude gets a token limit that fits, the voice uses the cheaper ElevenLabs model
 * when the best one does not fit, and a step that would go over is not started.
 */
import { costOf, currentMeter, RATES } from "@reels/ai";
import { db, schema as t } from "@reels/db";
import { eq } from "drizzle-orm";
import { cpus } from "node:os";

export const BEST_VOICE = "eleven_multilingual_v2";
export const CHEAP_VOICE = "eleven_flash_v2_5";
/** drawing and rendering that is still to come, US dollars */
export const RENDER = { gen2: 0.02, "3d": 0.045 };

export const cpuMinutes = (ms: number) => (ms / 60000) * Math.min(8, cpus().length) * 0.85;
export const voiceUsd = (chars: number, cheap = true) => ((chars / 1000) * RATES.voicePer1k) / (cheap ? 2 : 1);

export async function budget(videoId: string) {
  const [row] = await db.select({ max: t.autopilot.maxCostInr }).from(t.autopilot).where(eq(t.autopilot.id, 1));
  const inr = row?.max ?? 30;
  const v = await db.query.videos.findFirst({ where: eq(t.videos.id, videoId), columns: { cost: true } });
  const before = (v?.cost as { totalUsd?: number } | null)?.totalUsd ?? 0;
  const start = Date.now();
  /** US dollars that this reel may still cost */
  const left = () => {
    const m = currentMeter();
    return inr / RATES.usdInr - before - (m ? costOf(m).totalUsd : 0) - cpuMinutes(Date.now() - start) * RATES.cpuMinute;
  };
  return {
    inr,
    left,
    /** the best voice model that still fits */
    voice: (chars: number, render: number) => {
      const set = process.env.ELEVENLABS_MODEL;
      const rest = left() - render;
      if ((!set || set === BEST_VOICE) && voiceUsd(chars, false) <= rest) return BEST_VOICE;
      if (voiceUsd(chars) <= rest) return set && /flash|turbo/.test(set) ? set : CHEAP_VOICE;
      throw new Error(`BUDGET: this reel would cost more than ₹${inr}, so it was stopped before the voice. Raise "Most a reel may cost" in Daily autopilot, or make a new reel.`);
    },
  };
}
