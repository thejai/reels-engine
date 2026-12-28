/**
 * Autopilot: makes the day's reels (Generator 2.0 drawings with the 3D generator's script and voice, unless set otherwise), waits for the user's approval, posts at the fixed times.
 * Nothing is posted without an approval. Runs on the leading worker only.
 *   post_queue.status: review -> approved -> publishing -> posted (or failed / rejected / skipped)
 */
import { db, pool, schema as t } from "@reels/db";
import { decryptToken } from "@reels/db/crypto";
import { dueSlots } from "@reels/db/slots";
import { and, asc, eq, sql } from "drizzle-orm";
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
  const series = await db.select().from(t.jeeSeries).where(and(eq(t.jeeSeries.active, true), eq(t.jeeSeries.autopilot, true))).orderBy(asc(t.jeeSeries.createdAt));
  // waiting for voice credits is not a failure: those reels restart by themselves
  const { rows } = await pool.query(
    `select v.brief->>'seriesId' as series, coalesce(v.brief->>'lang', '') = 'en' as english,
            q.status <> 'skipped' and not (q.status = 'review' and v.render_status = 'failed' and coalesce(v.stage, '') <> 'Cancelled' and coalesce(v.error, '') !~ '^QUOTA:|quota_exceeded') as good
     from post_queue q join videos v on v.id = q.video_id where q.batch = $1`,
    [batch],
  );
  const today = rows as { series: string | null; english: boolean; good: boolean }[];
  // a day whose reel was deleted today keeps its row without a video: it is not made again today
  const deleted = (await pool.query(`select series_id from jee_episodes where date = $1 and video_id is null`, [batch])).rows.map((r) => r.series_id as string);
  const open = series.filter((x) => !deleted.includes(x.id) && !today.some((r) => r.series === x.id && r.good));
  // reels a day beyond the series: single questions
  const extras = Math.max(0, s.perDay - series.length);
  const single = today.filter((r) => !r.series && r.good);
  const singles = single.length + (s.deletedOn === batch ? s.deletedCount : 0);
  const target = series.length + extras;
  let started = today.length;

  // reels nobody has approved or posted yet: do not pay for more on top of two full days
  const stock = (await pool.query(`select count(*)::int as n from post_queue q join videos v on v.id = q.video_id where q.status in ('review', 'approved') and v.render_status <> 'failed' and q.batch < $1`, [batch])).rows[0].n as number;
  if (!started && target && stock >= target * 2) return void (await note(`${stock} earlier reels are still waiting, so no new ones were made today. Approve or reject some.`));

  for (const sr of open) {
    if (started >= target + 3) return void (await note(`Some of today's reels could not be made (see "Being made"). They are tried again tomorrow.`));
    const day = await nextDay(sr);
    if (!day) continue; // every day of this series has its reel
    const id = await queueAuto(sr, day);
    if (!id) return void (await note(NO_QUESTION));
    started++;
    ctx.log(`autopilot: ${sr.name} day ${day} queued ${id}`);
  }
  if (singles < extras) {
    if (started >= target + 3) return void (await note(`Some of today's reels could not be made (see "Being made"). They are tried again tomorrow.`));
    // the last ones of the day, so a small batch stays mostly Hinglish
    const english = s.englishPerDay - single.filter((r) => r.english).length >= extras - singles;
    const id = await queueAuto(null, null, english, ["physics", "chemistry", "maths"][started % 3]);
    if (!id) return void (await note(NO_QUESTION));
    ctx.log(`autopilot: single reel ${singles + 1}/${extras} queued ${id}`);
  }
  await note(null);
}

const NO_QUESTION = "No rated question is left in the question bank. New reels start when more papers are read.";
type Series = typeof t.jeeSeries.$inferSelect;

/** The first day without a usable reel. A rejected, failed or doubtful day comes again, so the count has no holes. */
async function nextDay(sr: Series): Promise<number | null> {
  const { rows } = await pool.query(
    `select e.day from jee_episodes e left join videos v on v.id = e.video_id left join post_queue q on q.video_id = e.video_id
     where e.series_id = $1 and (e.posted_at is not null or (e.video_id is null and e.question_id is null)
       or (v.id is not null and coalesce(q.status, '') not in ('rejected', 'skipped') and (v.render_status <> 'failed' or coalesce(v.error, '') ~ '^QUOTA:|quota_exceeded')))`,
    [sr.id],
  );
  const have = new Set(rows.map((r) => r.day as number));
  for (let d = 1; d <= sr.totalDays; d++) if (!have.has(d)) return d;
  return null;
}

/**
 * hardest: by difficulty. expected: the concepts that came most often, recent years counting more.
 * scoring: chapters with the most questions, but only ones a prepared student can solve.
 */
async function pickFor(kind: Series["pick"], minDifficulty: number, subject: string) {
  const { rows: last } = await pool.query(`select chapter from jee_questions where used_at is not null and chapter is not null order by used_at desc limit 6`);
  const recent = last.map((r) => r.chapter as string);
  if (kind !== "hardest") {
    const scoring = kind === "scoring";
    for (const [verified, avoid] of [[true, recent], [false, recent], [false, []]] as const) {
      const { rows } = await pool.query(
        `with every as (select q.id, q.subject, lower(q.chapter) as ch, lower(q.concept) as co, power(0.85, max(p.year) over () - p.year) as w from jee_questions q join jee_papers p on p.id = q.paper_id),
              chapters as (select subject, ch, sum(w) as w from every where ch is not null group by 1, 2),
              concepts as (select subject, co, sum(w) as w from every where co is not null group by 1, 2)
         select q.id from jee_questions q
           left join chapters c on c.subject = q.subject and c.ch = lower(q.chapter)
           left join concepts o on o.subject = q.subject and o.co = lower(q.concept)
         where q.used_at is null and q.visual_score >= 5 and length(q.text) < 650 and length(coalesce(q.options::text, '')) < 260
           and ($1 = 'all' or q.subject::text = $1) and (not $2 or q.verified) and not (coalesce(q.chapter, '') = any($3))
           and case when $4 then q.difficulty between 3 and 7 else q.difficulty >= $5 end
         order by case when $4 then coalesce(c.w, 0) else 3 * coalesce(o.w, 0) + 0.3 * coalesce(c.w, 0) end desc, q.visual_score desc, q.id limit 1`,
        [subject, verified, avoid, scoring, Math.min(minDifficulty, 6)],
      );
      if (rows[0]) return (await db.select().from(t.jeeQuestions).where(eq(t.jeeQuestions.id, rows[0].id as string)))[0]!;
    }
  }
  return (await pickQuestion(minDifficulty, subject, recent)) ?? (await pickQuestion(minDifficulty, subject)) ?? (await pickQuestion(minDifficulty));
}

/**
 * How the next reel is made. classic: the 3D generator's script and voice, drawn by Generator 2.0. In a mix the generators take turns: with three series a day, each series changes from day to day.
 * The 3D one takes the answer as given, so it only gets questions whose key an independent solve confirmed; and it speaks Hinglish.
 */
async function nextStyle(verified: boolean, english: boolean): Promise<"gen2" | "3d" | "classic"> {
  const style = (await settings())?.style ?? "classic";
  if (style === "classic") return english ? "gen2" : "classic"; // the old script is Hinglish only
  if (!verified || english || style === "gen2") return "gen2";
  if (style === "3d") return "3d";
  const [last] = (await pool.query(`select v.brief->>'kind' as kind from videos v where v.brief->>'auto' = 'true' order by v.created_at desc limit 1`)).rows;
  return last?.kind === "gen2" ? "3d" : "gen2";
}

/** Queue one reel, 3D or Generator 2.0, that waits for approval: a day of a series, or a single question. */
export async function queueAuto(sr: Series | null, day: number | null, english = false, subject?: string): Promise<string | null> {
  const q = (await pickFor(sr?.pick ?? "hardest", sr?.minDifficulty ?? (await jeeSettings()).minDifficulty, sr?.subject ?? subject ?? "all"));
  if (!q) return null;
  const [p] = await db.select().from(t.jeePapers).where(eq(t.jeePapers.id, q.paperId));
  const batch = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const style = await nextStyle(!!q.verified && !!q.answer, english);
  const brief: Gen2Brief | Record<string, unknown> = style === "3d" ? { kind: "jee", auto: true, jeeQuestionId: q.id, seriesId: sr?.id ?? null, day } : {
    kind: "gen2",
    auto: true,
    classic: style === "classic",
    pattern: null,
    lang: english ? "en" : null,
    jeeQuestionId: q.id,
    seriesId: sr?.id ?? null,
    day,
    question: {
      text: q.text,
      options: q.options ?? [],
      answer: (q.options?.length ? q.answer?.toUpperCase() : q.answer) ?? "",
      subject: q.subject,
      figure: q.figure,
      source: p ? `JEE Main ${p.year} · ${p.dateLabel}${p.shift ? ` · Shift ${p.shift}` : ""}` : null,
    },
  };
  return db.transaction(async (tx) => {
    const [v] = await tx
      .insert(t.videos)
      .values({ format: "jee", brief: brief as unknown as Record<string, unknown>, ...(style === "3d" ? { script: { provider: "anthropic" } } : {}), renderStatus: "pending", stage: "Queued by the autopilot", progress: 0.01, caption: `${sr ? `${sr.name} · Day ${day}: ` : ""}${q.concept ?? q.text.replace(/\$/g, "").slice(0, 90)}` })
      .returning({ id: t.videos.id });
    const videoId = v!.id;
    await tx.insert(t.postQueue).values({ videoId, batch });
    await tx.update(t.jeeQuestions).set({ usedAt: new Date(), videoId }).where(eq(t.jeeQuestions.id, q.id));
    if (sr && day) await tx.insert(t.jeeEpisodes).values({ seriesId: sr.id, day, date: batch, questionId: q.id, videoId }).onConflictDoUpdate({ target: [t.jeeEpisodes.seriesId, t.jeeEpisodes.day], set: { questionId: q.id, videoId, date: batch, updatedAt: new Date() } });
    return videoId;
  });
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

/** Patterns to choose from for a new autopilot reel: the three that rested longest. */
export async function restedPatterns(all: string[]): Promise<string[]> {
  const { rows } = await pool.query(`select brief->>'pattern' as p from videos where brief->>'kind' = 'gen2' and brief->>'pattern' is not null order by created_at desc limit 40`);
  const used = rows.map((r) => r.p as string);
  const rest = (p: string) => (used.includes(p) ? used.indexOf(p) : 1000 + Math.random());
  return [...all].sort((a, b) => rest(b) - rest(a)).slice(0, 3);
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
        // the unique slot makes this safe to repeat; oldest day first, and within a day series 1, 2, 3
        await pool.query(
          `update post_queue set status = 'publishing', slot = $1, account_id = $2, attempts = 0, locked_until = null, error = null, updated_at = now()
           where id = (select q.id from post_queue q join videos v on v.id = q.video_id
                       left join jee_episodes e on e.video_id = q.video_id left join jee_series s on s.id = e.series_id
                       where q.status = 'approved' and v.render_status = 'done' and v.brief->>'postedAt' is null
                         -- Day 2 never goes out before Day 1
                         and not (coalesce(s.autopilot, false) and exists (select 1 from jee_episodes b where b.series_id = e.series_id and b.day < e.day and b.posted_at is null))
                       order by coalesce(q.batch, (q.approved_at at time zone 'Asia/Kolkata')::date), s.created_at nulls last, q.approved_at limit 1 for update of q skip locked)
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
