/**
 * Autopilot: makes the day's reels with Generator 2.0, waits for the user's approval, posts at the fixed times.
 * Nothing is posted without an approval. Runs on the leading worker only.
 *   post_queue.status: review -> approved -> publishing -> posted (or failed / rejected / skipped)
 */
import { db, pool, schema as t } from "@reels/db";
import { decryptToken } from "@reels/db/crypto";
import { dueSlots } from "@reels/db/slots";
import { and, eq, sql } from "drizzle-orm";
import type { Gen2Brief } from "./gen2";
import { containerStatus, createContainer, findPost, IgError, permalink, publish, uploadVideo } from "./instagram";
import { jeeSettings, pickQuestion, type JeeCtx } from "./jee";

const TRIES = 4;
const LEASE_MIN = 15;
const POLL_MS = Number(process.env.META_POLL_MS ?? 20_000);

const settings = async () => (await db.select().from(t.autopilot).where(eq(t.autopilot.id, 1)))[0];
const note = (text: string | null) => pool.query(`update autopilot set note = $1 where id = 1 and note is distinct from $1`, [text]);

// ------------------------------------------------------------------ making
/** Tops up today's batch. Reels that failed or whose answer is in doubt are replaced; rejected ones are not. */
export async function makeLoop(ctx: JeeCtx) {
  const s = await settings();
  if (!s?.enabled) return;
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString();
  if (ist.slice(11, 16) < s.makeAt) return;
  const keys = await ctx.loadKeys();
  if (!keys.anthropic || !keys.elevenlabs) return void (await note(`Connect ${!keys.anthropic ? "Claude (Anthropic)" : "ElevenLabs"} in Settings: no reels are made until then.`));

  const batch = ist.slice(0, 10);
  // waiting for voice credits is not a failure: those reels restart by themselves
  const { rows } = await pool.query(
    `select count(*) filter (where q.batch = $1)::int as started,
            count(*) filter (where q.batch = $1 and q.status <> 'skipped' and not (q.status = 'review' and v.render_status = 'failed' and coalesce(v.stage, '') <> 'Cancelled' and coalesce(v.error, '') !~ '^QUOTA:|quota_exceeded'))::int as good,
            count(*) filter (where q.batch = $1 and v.brief->>'lang' = 'en' and q.status <> 'skipped' and v.render_status <> 'failed')::int as english,
            count(*) filter (where q.status in ('review', 'approved') and v.render_status <> 'failed' and q.batch is distinct from $1)::int as stock
     from post_queue q join videos v on v.id = q.video_id`,
    [batch],
  );
  const n = rows[0] as { started: number; good: number; english: number; stock: number };
  if (s.deletedOn === batch) {
    n.good += s.deletedCount;
    n.started += s.deletedCount;
  }
  if (n.good >= s.perDay) return void (await note(null));
  // reels nobody has approved or posted yet: do not pay for more on top of two full days
  if (!n.started && n.stock >= s.perDay * 2) return void (await note(`${n.stock} earlier reels are still waiting, so no new ones were made today. Approve or reject some.`));
  if (n.started >= s.perDay + 3) return void (await note(`${n.started - n.good} of today's reels could not be made. New ones start tomorrow.`));

  const min = (await jeeSettings()).minDifficulty;
  const recent = (await pool.query(`select q.chapter from jee_questions q where q.used_at is not null and q.chapter is not null order by q.used_at desc limit 6`)).rows.map((r) => r.chapter as string);
  const subject = ["physics", "chemistry", "maths"][n.started % 3]!;
  const q = (await pickQuestion(min, subject, recent)) ?? (await pickQuestion(min, "all", recent)) ?? (await pickQuestion(min));
  if (!q) return void (await note("No rated question is left in the question bank. New reels start when more papers are read."));
  const [p] = await db.select().from(t.jeePapers).where(eq(t.jeePapers.id, q.paperId));
  const brief: Gen2Brief = {
    kind: "gen2",
    auto: true,
    pattern: null,
    // the last ones of the day, so a small batch stays mostly Hinglish
    lang: s.englishPerDay - n.english >= s.perDay - n.good ? "en" : null,
    jeeQuestionId: q.id,
    question: {
      text: q.text,
      options: q.options ?? [],
      answer: (q.options?.length ? q.answer?.toUpperCase() : q.answer) ?? "",
      subject: q.subject,
      figure: q.figure,
      source: p ? `JEE Main ${p.year} · ${p.dateLabel}${p.shift ? ` · Shift ${p.shift}` : ""}` : null,
    },
  };
  const id = await db.transaction(async (tx) => {
    const [v] = await tx
      .insert(t.videos)
      .values({ format: "jee", brief: brief as unknown as Record<string, unknown>, renderStatus: "pending", stage: "Queued by the autopilot", progress: 0.01, caption: q.text.replace(/\$/g, "").slice(0, 90) })
      .returning({ id: t.videos.id });
    await tx.insert(t.postQueue).values({ videoId: v!.id, batch });
    await tx.update(t.jeeQuestions).set({ usedAt: new Date(), videoId: v!.id }).where(eq(t.jeeQuestions.id, q.id));
    return v!.id;
  });
  await note(null);
  ctx.log(`autopilot: reel ${n.good + 1}/${s.perDay} for ${batch} queued ${id}`);
}

/**
 * The pattern for an autopilot reel, chosen among those drawn for its question: the one Claude recommends,
 * unless it was used in the last few reels; then the one that has rested longest.
 */
export async function autoPattern(drawn: string[], best: string): Promise<string | null> {
  const { rows } = await pool.query(`select brief->>'pattern' as p from videos where brief->>'kind' = 'gen2' and brief->>'pattern' is not null order by created_at desc limit 40`);
  const used = rows.map((r) => r.p as string);
  if (drawn.includes(best) && !used.slice(0, 4).includes(best)) return best;
  const rest = (p: string) => (used.includes(p) ? used.indexOf(p) : 1000);
  return [...drawn].sort((a, b) => rest(b) - rest(a))[0] ?? null;
}

/** Two solves gave different answers: this reel must not reach Instagram by itself. */
export const skipReel = (videoId: string, why: string) =>
  db.update(t.postQueue).set({ status: "skipped", error: why.slice(0, 500), updatedAt: new Date() }).where(and(eq(t.postQueue.videoId, videoId), eq(t.postQueue.status, "review")));

// ------------------------------------------------------------------ posting
type Account = typeof t.igAccounts.$inferSelect;

async function postingAccount(accountId: string | null): Promise<Account | null> {
  const all = (await db.select().from(t.igAccounts)).filter((a) => a.accessTokenEnc && a.status === "active");
  if (accountId) return all.find((a) => a.id === accountId) ?? null;
  const handle = (await jeeSettings()).handle.replace(/^@/, "").toLowerCase();
  return all.find((a) => a.username.toLowerCase() === handle) ?? null;
}

let posting = false;
export async function postLoop(ctx: JeeCtx) {
  if (posting) return;
  posting = true;
  try {
    const s = await settings();
    if (s?.enabled) {
      const account = await postingAccount(s.accountId);
      for (const slot of account ? dueSlots(s.postTimes) : []) {
        // the unique slot makes this safe to repeat; the reel approved first goes first
        await pool.query(
          `update post_queue set status = 'publishing', slot = $1, account_id = $2, attempts = 0, locked_until = null, error = null, updated_at = now()
           where id = (select q.id from post_queue q join videos v on v.id = q.video_id
                       where q.status = 'approved' and v.render_status = 'done' and v.brief->>'postedAt' is null
                       order by q.approved_at limit 1 for update of q skip locked)
             and not exists (select 1 from post_queue where slot = $1)`,
          [slot, account!.id],
        );
      }
    }
    // also posts that a restart interrupted; a post already on its way is finished even when the autopilot is turned off
    for (;;) {
      const { rows } = await pool.query(
        `update post_queue set locked_until = now() + interval '${LEASE_MIN} minutes', attempts = attempts + 1, updated_at = now()
         where id = (select id from post_queue where status = 'publishing' and (locked_until is null or locked_until < now()) order by slot limit 1 for update skip locked)
         returning id`,
      );
      if (!rows.length) return;
      await postOne(ctx, rows[0].id as string);
    }
  } finally {
    posting = false;
  }
}

async function postOne(ctx: JeeCtx, id: string) {
  const [row] = await db.select().from(t.postQueue).where(eq(t.postQueue.id, id));
  if (!row) return;
  const save = (v: Partial<typeof t.postQueue.$inferInsert>) => db.update(t.postQueue).set({ ...v, updatedAt: new Date() }).where(eq(t.postQueue.id, id));
  const tag = row.videoId.slice(0, 8);
  try {
    const [acc] = row.accountId ? await db.select().from(t.igAccounts).where(eq(t.igAccounts.id, row.accountId)) : [];
    if (!acc?.accessTokenEnc) throw new IgError("The Instagram account is no longer connected. Connect it again on the Accounts page.", true);
    const token = decryptToken(acc.accessTokenEnc);
    const video = (await db.query.videos.findFirst({ where: eq(t.videos.id, row.videoId) }))!;
    const caption = (video.igCaption ?? "").slice(0, 2200);

    let container = row.containerId;
    let code = container ? (await containerStatus(container, token)).code : null;
    if (code === "ERROR" || code === "EXPIRED") container = code = null;
    // an upload cut off by a restart never finishes: start over. After a publish call the container is kept.
    if (code === "IN_PROGRESS" && !row.publishSent) container = code = null;

    let mediaId: string | null = null;
    let link: string | null = null;
    if (code !== "PUBLISHED") {
      if (!container) {
        const file = await db.query.videoFiles.findFirst({ where: eq(t.videoFiles.videoId, row.videoId) });
        if (!file) throw new IgError("The video file is missing. Make this reel again.", true);
        container = await createContainer(acc.igUserId, token, caption);
        await save({ containerId: container, publishSent: false });
        await uploadVideo(container, token, file.data);
      }
      const end = Date.now() + 8 * 60_000;
      for (;;) {
        const st = await containerStatus(container, token);
        code = st.code;
        if (code === "FINISHED" || code === "PUBLISHED") break;
        if (code === "ERROR" || code === "EXPIRED") throw new IgError(`Instagram could not use the video: ${st.detail || code}`);
        if (Date.now() > end) throw new IgError("Instagram is still processing the video");
        await new Promise((r) => setTimeout(r, POLL_MS));
      }
      if (code === "FINISHED") {
        await save({ publishSent: true });
        mediaId = await publish(acc.igUserId, container, token);
      }
    }
    if (mediaId) link = await permalink(mediaId, token);
    else {
      // published by an earlier call whose answer was lost
      const m = await findPost(acc.igUserId, token, caption, row.slot ?? row.createdAt);
      mediaId = m?.id ?? null;
      link = m?.permalink ?? null;
    }
    const postedAt = new Date();
    await db.transaction(async (tx) => {
      await tx.update(t.postQueue).set({ status: "posted", igMediaId: mediaId, permalink: link, postedAt, error: null, lockedUntil: null, updatedAt: postedAt }).where(eq(t.postQueue.id, id));
      await tx.update(t.videos).set({ brief: sql`${t.videos.brief} || ${JSON.stringify({ postedAt: postedAt.toISOString() })}::jsonb` }).where(eq(t.videos.id, row.videoId));
      await tx.update(t.jeeEpisodes).set({ postedAt, updatedAt: postedAt }).where(eq(t.jeeEpisodes.videoId, row.videoId));
      if (mediaId) await tx.insert(t.posts).values({ videoId: row.videoId, accountId: acc.id, igMediaId: mediaId, permalink: link, caption, publishedAt: postedAt }).onConflictDoNothing();
    });
    ctx.log(`autopilot: ${tag} posted to @${acc.username} ${link ?? ""}`);
  } catch (e) {
    const msg = (e instanceof Error ? e.message : String(e)).slice(0, 600);
    const stop = (e instanceof IgError && e.final) || row.attempts >= TRIES;
    // 3, 6, 9 minutes between tries
    await save(stop ? { status: "failed", error: msg, lockedUntil: null } : { error: msg, lockedUntil: new Date(Date.now() + row.attempts * 3 * 60_000) });
    ctx.log(`autopilot: ${tag} not posted (try ${row.attempts}${stop ? ", stopped" : ""}): ${msg}`);
  }
}
