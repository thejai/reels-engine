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
import { followersOf, IgError, listMedia, reelInsights } from "./instagram";
import type { JeeCtx } from "./jee";

const HOUR = 3600_000;
/** new reels often, old ones seldom */
const due = (age: number, since: number | null) => since === null || since > (age < 96 * HOUR ? 3 * HOUR : age < 336 * HOUR ? 24 * HOUR : 168 * HOUR);
const PER_RUN = 60;
const note = (text: string | null) => pool.query(`update autopilot set insights_note = $1 where id = 1 and insights_note is distinct from $1`, [text]);

/** Followers four times a day, for the growth chart. */
async function followers(ctx: JeeCtx, acc: { id: string; igUserId: string }, token: string, force: boolean) {
  const { rows } = await pool.query(`select captured_at from metric_snapshots where account_id = $1 and post_id is null order by captured_at desc limit 1`, [acc.id]);
  if (rows[0] && Date.now() - +new Date(rows[0].captured_at) < (force ? 10 * 60_000 : 6 * HOUR)) return;
  try {
    const n = await followersOf(acc.igUserId, token);
    if (n === null) return;
    await db.insert(t.metricSnapshots).values({ postId: null, accountId: acc.id, capturedAt: new Date(), metrics: { followers: n } });
    await db.update(t.igAccounts).set({ followersCount: n }).where(eq(t.igAccounts.id, acc.id));
  } catch (e) {
    // the reels are still read; an expired login shows up there as well
    ctx.log("insights followers", e instanceof Error ? e.message : e);
  }
}

/** "Refresh now" on the Analytics page. */
export async function insightsAsked(ctx: JeeCtx) {
  if (busy) return;
  const { rows } = await pool.query(`select 1 from autopilot where id = 1 and insights_asked_at is not null`);
  if (!rows.length) return;
  try {
    await insightsLoop(ctx, true);
  } finally {
    // the page waits until this is gone
    await pool.query(`update autopilot set insights_asked_at = null where id = 1`);
  }
}

let busy = false;
export async function insightsLoop(ctx: JeeCtx, force = false) {
  if (busy) return;
  busy = true;
  try {
    const [s] = await db.select().from(t.autopilot).where(eq(t.autopilot.id, 1));
    const acc = await postingAccount(s?.accountId ?? null);
    if (!acc?.accessTokenEnc) return;
    const token = decryptToken(acc.accessTokenEnc);
    try {
      await followers(ctx, acc, token, force);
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
        const since = p.last === null ? null : Date.now() - p.last;
        if (read >= PER_RUN || !(force ? since === null || since > 10 * 60_000 : due(Date.now() - +at, since))) continue;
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
      await pool.query(`update autopilot set insights_read_at = now() where id = 1`);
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
