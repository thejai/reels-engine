/**
 * Reads the numbers of the account's reels from Instagram (views, reach, likes…), so the autopilot can learn the best posting
 * times and which openings work. Also fills the Overview and What's working pages. Runs on the leading worker only.
 */
import { db, pool, schema as t } from "@reels/db";
import { compare } from "@reels/db/besttime";
import { decryptToken } from "@reels/db/crypto";
import { reelResults } from "@reels/db/results";
import { eq, sql } from "drizzle-orm";
import { postingAccount } from "./autopilot";
import { IgError, listMedia, reelInsights } from "./instagram";
import type { JeeCtx } from "./jee";

const HOUR = 3600_000;
/** new reels often, old ones seldom */
const due = (age: number, since: number | null) => since === null || since > (age < 96 * HOUR ? 3 * HOUR : age < 336 * HOUR ? 24 * HOUR : 168 * HOUR);
const PER_RUN = 60;
const note = (text: string | null) => pool.query(`update autopilot set insights_note = $1 where id = 1 and insights_note is distinct from $1`, [text]);

let busy = false;
export async function insightsLoop(ctx: JeeCtx) {
  if (busy) return;
  busy = true;
  try {
    const [s] = await db.select().from(t.autopilot).where(eq(t.autopilot.id, 1));
    const acc = await postingAccount(s?.accountId ?? null);
    if (!acc?.accessTokenEnc) return;
    const token = decryptToken(acc.accessTokenEnc);
    try {
      const reels = (await listMedia(acc.igUserId, token, 150)).filter((m) => m.media_product_type === "REELS");
      const { rows } = await pool.query(`select p.id, p.ig_media_id, max(s.captured_at) as last from posts p left join metric_snapshots s on s.post_id = p.id where p.account_id = $1 group by p.id`, [acc.id]);
      const known = new Map(rows.map((r) => [r.ig_media_id as string, { id: r.id as string, last: r.last ? +new Date(r.last) : null }]));
      let read = 0;
      let denied: string | null = null;
      for (const m of reels) {
        const at = new Date(m.timestamp);
        let p = known.get(m.id);
        if (!p) {
          const [row] = await db
            .insert(t.posts)
            .values({ accountId: acc.id, igMediaId: m.id, permalink: m.permalink, thumbnailUrl: m.thumbnail_url, caption: m.caption, publishedAt: at })
            .onConflictDoUpdate({ target: t.posts.igMediaId, set: { permalink: sql`coalesce(${t.posts.permalink}, excluded.permalink)` } })
            .returning({ id: t.posts.id });
          p = { id: row!.id, last: null };
        }
        if (read >= PER_RUN || !due(Date.now() - +at, p.last === null ? null : Date.now() - p.last)) continue;
        read++;
        // likes and comments come with the list, even without the insights permission
        const metrics: Record<string, number> = {};
        if (typeof m.like_count === "number") metrics.likes = m.like_count;
        if (typeof m.comments_count === "number") metrics.comments = m.comments_count;
        if (!denied) {
          try {
            Object.assign(metrics, await reelInsights(m.id, token));
          } catch (e) {
            if (!(e instanceof IgError)) throw e;
            if (e.code === 190) throw e;
            if (e.final) denied = "Instagram does not let the app read views and reach yet, so best times are learned from likes only. Connect the account again on the Accounts page and allow insights.";
            else ctx.log("insights", m.id, e.message);
          }
        }
        if (Object.keys(metrics).length) await db.insert(t.metricSnapshots).values({ postId: p.id, accountId: acc.id, capturedAt: new Date(), metrics });
      }
      if (read) {
        await note(denied);
        ctx.log(`insights: ${read} reels of @${acc.username} read${denied ? " (likes only)" : ""}`);
      }
    } catch (e) {
      await note(`Instagram's numbers could not be read: ${(e instanceof Error ? e.message : String(e)).slice(0, 250)}`);
      throw e;
    }
  } finally {
    busy = false;
  }
}

/** For the writer: openings that did much better or worse than the reels around them. Empty until enough reels have numbers. */
export async function whatWorked(): Promise<string> {
  const [s] = await db.select().from(t.autopilot).where(eq(t.autopilot.id, 1));
  const acc = await postingAccount(s?.accountId ?? null);
  if (!acc) return "";
  const line = (r: { hook: string | null; caption: string | null }) => (r.hook ?? r.caption ?? "").split("\n").find((x) => x.trim() && !/^Day \d+ of/.test(x))?.replace(/\s+/g, " ").trim().slice(0, 90) ?? "";
  const all = compare(await reelResults(acc.id)).map((r) => ({ value: r.value, text: line(r) })).filter((r) => r.text).sort((a, b) => b.value - a.value);
  if (all.length < 8) return "";
  const best = all.filter((r) => r.value > 0.25).slice(0, 3), weak = all.filter((r) => r.value < -0.25).slice(-3);
  if (!best.length) return "";
  return `Openings of this page that got the most views: ${best.map((r) => JSON.stringify(r.text)).join("; ")}.${weak.length ? ` The fewest: ${weak.map((r) => JSON.stringify(r.text)).join("; ")}.` : ""} Learn from their style; never copy them, and promise only what the reel shows.`;
}
