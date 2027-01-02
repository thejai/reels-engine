/**
 * Autopilot: makes the day's reels (Generator 2.0 drawings with the 3D generator's script and voice, unless set otherwise), waits for the user's approval, posts each one at its best time (or at fixed times).
 * Nothing is posted without an approval. Runs on the leading worker only.
 *   post_queue.status: review -> approved -> publishing -> posted (or failed / rejected / skipped)
 */
import { db, pool, schema as t } from "@reels/db";
import { decryptToken } from "@reels/db/crypto";
import { compare, istDate, planDay, type Seen } from "@reels/db/besttime";
import { reelResults } from "@reels/db/results";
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
/** Keeps some days of reels ready (3 at first), topped up every day. Reels that failed or whose answer is in doubt are replaced; rejected ones only the next day. */
export async function makeLoop(ctx: JeeCtx) {
  const s = await settings();
  if (!s?.enabled) return;
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString();
  if (ist.slice(11, 16) < s.makeAt) return;
  const keys = await ctx.loadKeys();
  if (!keys.anthropic || !keys.elevenlabs) return void (await note(`Connect ${!keys.anthropic ? "Claude (Anthropic)" : "ElevenLabs"} in Settings: no reels are made until then.`));

  const batch = ist.slice(0, 10);
  const series = await db.select().from(t.jeeSeries).where(and(eq(t.jeeSeries.active, true), eq(t.jeeSeries.autopilot, true))).orderBy(asc(t.jeeSeries.createdAt));
  const extras = Math.max(0, s.perDay - series.length);
  // reels that wait for approval or posting; one rejected today counts until tomorrow, so it is not made again at once.
  // waiting for voice credits is not a failure: those reels restart by themselves
  const { rows } = await pool.query(
    `select v.brief->>'seriesId' as series, coalesce(v.brief->>'lang', '') = 'en' as english, q.batch = $1 as today,
            q.status = 'skipped' or (q.status = 'review' and v.render_status = 'failed' and coalesce(v.stage, '') <> 'Cancelled' and coalesce(v.error, '') !~ '^QUOTA:|quota_exceeded') as bad,
            q.status in ('review', 'approved', 'publishing', 'failed') and v.brief->>'postedAt' is null and (q.batch = $1 or coalesce(v.stage, '') <> 'Cancelled') as waiting, q.status = 'rejected' as rejected
     from post_queue q join videos v on v.id = q.video_id where q.batch is not null and (q.batch = $1 or q.status in ('review', 'approved', 'publishing', 'failed'))`,
    [batch],
  );
  const reels = rows as { series: string | null; english: boolean; today: boolean; bad: boolean; waiting: boolean; rejected: boolean }[];
  const have = reels.filter((r) => !r.bad && (r.waiting || (r.rejected && r.today)));
  // a day whose reel was deleted today keeps its row without a video: it is not made again today
  const deleted = (await pool.query(`select series_id from jee_episodes where date = $1 and video_id is null`, [batch])).rows.map((r) => r.series_id as string);
  // broken reels are replaced, but not for ever
  const failed = reels.filter((r) => r.bad && r.today).length;
  const many = () => note(`Some of today's reels could not be made (see "Being made"). They are tried again tomorrow.`);
  const ahead = Math.max(1, s.daysAhead);

  // one reel for each series in turn: Day 1 of all of them comes before Day 2 of the first
  const count = new Map(series.map((x) => [x.id, have.filter((r) => r.series === x.id).length + deleted.filter((id) => id === x.id).length]));
  const over = new Set<string>();
  // a missing day holds up every later day of its series, so it is made even when enough reels are ready; one rejected or deleted today waits until tomorrow
  for (const sr of series) {
    if (!count.get(sr.id) || deleted.includes(sr.id) || reels.some((r) => r.series === sr.id && r.rejected && r.today)) continue;
    const day = await nextDay(sr);
    const later = day && (await pool.query(`select 1 from jee_episodes where series_id = $1 and day > $2 and posted_at is null limit 1`, [sr.id, day])).rows.length;
    if (!later) continue;
    if (failed >= 3) return void (await many());
    const id = await queueAuto(sr, day);
    if (!id) return void (await note(NO_QUESTION));
    count.set(sr.id, count.get(sr.id)! + 1);
    ctx.log(`autopilot: ${sr.name} missing day ${day} queued ${id}`);
  }
  for (let level = 0; level < ahead; level++)
    for (const sr of series) {
      if (over.has(sr.id) || count.get(sr.id)! > level) continue;
      if (failed >= 3) return void (await many());
      const day = await nextDay(sr);
      if (!day) {
        over.add(sr.id); // every day of this series has its reel
        continue;
      }
      const id = await queueAuto(sr, day);
      if (!id) return void (await note(NO_QUESTION));
      count.set(sr.id, count.get(sr.id)! + 1);
      ctx.log(`autopilot: ${sr.name} day ${day} queued ${id}`);
    }
  const live = new Set(series.map((x) => x.id));
  const single = have.filter((r) => !r.series || !live.has(r.series));
  const singles = single.length + (s.deletedOn === batch ? s.deletedCount : 0);
  if (singles < extras * ahead) {
    if (failed >= 3) return void (await many());
    // the last ones, so a small batch stays mostly Hinglish
    const english = s.englishPerDay * ahead - single.filter((r) => r.english).length >= extras * ahead - singles;
    const id = await queueAuto(null, null, english, ["physics", "chemistry", "maths"][singles % 3]);
    if (!id) return void (await note(NO_QUESTION));
    ctx.log(`autopilot: single reel ${singles + 1}/${extras * ahead} queued ${id}`);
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

export async function postingAccount(accountId: string | null): Promise<Account | null> {
  const all = (await db.select().from(t.igAccounts)).filter((a) => a.accessTokenEnc && a.status === "active");
  if (accountId) return all.find((a) => a.id === accountId) ?? null;
  const handle = (await jeeSettings()).handle.replace(/^@/, "").toLowerCase();
  return all.find((a) => a.username.toLowerCase() === handle) ?? null;
}

/** The next approved reel takes this posting time. only: a series id, or "single" for reels outside the daily series. */
async function claim(slot: Date, accountId: string, only: string | null = null): Promise<string | null> {
  // the unique slot makes this safe to repeat; oldest day first, and within a day series 1, 2, 3
  const { rows } = await pool.query(
    `update post_queue set status = 'publishing', slot = $1, account_id = $2, attempts = 0, locked_until = null, error = null, updated_at = now()
     where id = (select q.id from post_queue q join videos v on v.id = q.video_id
                 left join jee_episodes e on e.video_id = q.video_id left join jee_series s on s.id = e.series_id
                 where q.status = 'approved' and v.render_status = 'done' and v.brief->>'postedAt' is null
                   and ($3::text is null or case when $3 = 'single' then not coalesce(s.autopilot and s.active, false) else s.id::text = $3 end)
                   -- Day 2 never goes out before Day 1, also when Day 1 was deleted and is still to be made again
                   and (not coalesce(s.autopilot, false) or (select count(*) from jee_episodes b where b.series_id = e.series_id and b.day < e.day and b.posted_at is not null) = e.day - 1)
                 order by coalesce(q.batch, (q.approved_at at time zone 'Asia/Kolkata')::date), s.created_at nulls last, e.day, q.approved_at limit 1 for update of q skip locked)
       and not exists (select 1 from post_queue where slot = $1)
     returning video_id`,
    [slot, accountId, only],
  );
  return (rows[0]?.video_id as string) ?? null;
}

/** A post that failed on an earlier day is tried again at today's time: the days after it wait for it, so the series goes on without a gap. */
export async function retryMissed(ctx: JeeCtx, now = Date.now()) {
  const { rows } = await pool.query(
    `update post_queue set status = 'approved', slot = null, attempts = 0, locked_until = null, container_id = case when publish_sent then container_id end, updated_at = now()
     where status = 'failed' and (coalesce(slot, updated_at) at time zone 'Asia/Kolkata')::date < $1::date returning video_id`,
    [istDate(now)],
  );
  for (const r of rows) ctx.log(`autopilot: ${String(r.video_id).slice(0, 8)} was missed, goes out at the next time`);
}

const MISSED_MS = 20 * 60_000;
/** Every series (and every extra single reel) gets the best time of the day for it. A reel approved too late takes the best time that is left. */
export async function bestTimes(ctx: JeeCtx, accountId: string, perDay: number, now = Date.now()) {
  const series = await db.select().from(t.jeeSeries).where(and(eq(t.jeeSeries.active, true), eq(t.jeeSeries.autopilot, true))).orderBy(asc(t.jeeSeries.createdAt));
  const [other] = (await pool.query(
    `select count(*)::int as n from post_queue q join videos v on v.id = q.video_id left join jee_episodes e on e.video_id = q.video_id left join jee_series s on s.id = e.series_id
     where q.status = 'approved' and v.render_status = 'done' and not coalesce(s.autopilot and s.active, false)`,
  )).rows;
  const singles = Math.max(perDay - series.length, other.n ? 1 : 0);
  const keys = [...series.map((x) => ({ key: x.id, series: x.id as string | null })), ...Array.from({ length: Math.max(0, singles) }, (_, i) => ({ key: `single-${i + 1}`, series: null as string | null }))];
  const today = istDate(now), tomorrow = istDate(now + 86_400_000);
  let seen: Seen[] | null = null;
  const learned = async () => (seen ??= compare(await reelResults(accountId)));
  const soon = now + 10 * 60_000;

  for (const date of [today, tomorrow]) {
    const rows = await db.select().from(t.postPlan).where(eq(t.postPlan.date, date));
    // a paused or deleted series leaves its time free
    const gone = rows.filter((r) => !r.done && !r.key.startsWith("single-") && !keys.some((k) => k.key === r.key));
    for (const r of gone) await db.delete(t.postPlan).where(and(eq(t.postPlan.date, date), eq(t.postPlan.key, r.key)));
    const missing = keys.filter((k) => !rows.some((r) => r.key === k.key));
    if (!missing.length) continue;
    const taken = rows.filter((r) => r.at && !gone.includes(r)).map((r) => r.at!);
    const picks = planDay(date, missing, await learned(), { taken, notBefore: soon, now });
    for (const k of missing) {
      const p = picks.find((x) => x.key === k.key);
      await db.insert(t.postPlan).values({ date, key: k.key, at: p?.at ?? null, why: p?.why ?? "No time was left on this day" }).onConflictDoNothing();
    }
    ctx.log(`autopilot: posting times ${date}: ${picks.map((p) => new Date(+p.at + 5.5 * 3600_000).toISOString().slice(11, 16)).join(", ") || "none left"}`);
  }

  const rows = await db.select().from(t.postPlan).where(eq(t.postPlan.date, today));
  for (const r of rows.filter((x) => !x.done && x.at && +x.at <= now).sort((a, b) => +a.at! - +b.at!)) {
    const k = keys.find((x) => x.key === r.key);
    if (!k) continue;
    const videoId = await claim(r.at!, accountId, k.series ?? "single");
    const mine = and(eq(t.postPlan.date, today), eq(t.postPlan.key, r.key));
    if (videoId) await db.update(t.postPlan).set({ done: true, videoId }).where(mine);
    else if (now - +r.at! > MISSED_MS) {
      // nothing was approved in time: the best time that is left today
      const taken = (await db.select().from(t.postPlan).where(eq(t.postPlan.date, today))).filter((x) => x.key !== r.key && x.at).map((x) => x.at!);
      const [p] = planDay(today, [k], await learned(), { taken, notBefore: soon, now, explore: false });
      await db.update(t.postPlan).set({ at: p?.at ?? null, why: p ? "Best time left today; no approved reel was ready at the first one" : "No approved reel was ready today" }).where(mine);
    }
  }
}

let posting = false;
export async function postLoop(ctx: JeeCtx) {
  if (posting) return;
  posting = true;
  try {
    const s = await settings();
    if (s?.enabled) {
      const account = await postingAccount(s.accountId);
      if (account) await retryMissed(ctx);
      if (account && s.postMode === "fixed") for (const slot of dueSlots(s.postTimes)) await claim(slot, account.id);
      if (account && s.postMode !== "fixed") await bestTimes(ctx, account.id, s.perDay);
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
    // a container that Instagram no longer knows (code 100) counts as expired
    let code = container ? await containerStatus(container, token).then((x) => x.code, (e) => { if (e instanceof IgError && e.code === 100) return "EXPIRED"; throw e; }) : null;
    // a publish call whose answer was lost may have worked: look before anything is sent again
    if (row.publishSent && (!code || code === "ERROR" || code === "EXPIRED") && (await findPost(acc.igUserId, token, caption, row.createdAt, true))) code = "PUBLISHED";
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
      const m = await findPost(acc.igUserId, token, caption, row.createdAt);
      mediaId = m?.id ?? null;
      link = m?.permalink ?? null;
    }
    const postedAt = new Date();
    await db.transaction(async (tx) => {
      await tx.update(t.postQueue).set({ status: "posted", igMediaId: mediaId, permalink: link, postedAt, error: null, lockedUntil: null, updatedAt: postedAt }).where(eq(t.postQueue.id, id));
      await tx.update(t.videos).set({ brief: sql`${t.videos.brief} || ${JSON.stringify({ postedAt: postedAt.toISOString() })}::jsonb` }).where(eq(t.videos.id, row.videoId));
      await tx.update(t.jeeEpisodes).set({ postedAt, updatedAt: postedAt }).where(eq(t.jeeEpisodes.videoId, row.videoId));
      if (mediaId) await tx.insert(t.posts).values({ videoId: row.videoId, accountId: acc.id, igMediaId: mediaId, permalink: link, caption, publishedAt: postedAt }).onConflictDoUpdate({ target: t.posts.igMediaId, set: { videoId: row.videoId } });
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
