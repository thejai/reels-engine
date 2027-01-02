import { sql } from "drizzle-orm";
import type { Result } from "./besttime";
import { db } from "./index";

export type ReelResult = Result & { postId: string; videoId: string | null; caption: string | null; hook: string | null };

/** Posted reels of an account with their numbers about 48 hours after posting; for older reels the latest ones. Demo data is left out. */
export async function reelResults(accountId: string): Promise<ReelResult[]> {
  const { rows } = await db.execute(sql`
    select p.id, p.video_id, p.published_at, p.caption, v.brief->>'seriesId' as series, v.script->'reel'->'post'->>'hook' as hook, m.metrics, m.early
    from posts p left join videos v on v.id = p.video_id
    join lateral (
      select s.metrics, s.captured_at - p.published_at between interval '36 hours' and interval '96 hours' as early
      from metric_snapshots s where s.post_id = p.id and s.captured_at >= p.published_at + interval '36 hours'
      order by early desc, case when s.captured_at <= p.published_at + interval '96 hours' then abs(extract(epoch from s.captured_at - p.published_at - interval '48 hours')) end nulls last, s.captured_at desc limit 1
    ) m on true
    where p.account_id = ${accountId} and p.media_type = 'REELS' and p.ig_media_id not like 'seed%'
    order by p.published_at desc limit 300`);
  return (rows as Record<string, unknown>[]).map((r) => ({ postId: r.id as string, videoId: r.video_id as string | null, at: new Date(r.published_at as string), series: (r.series as string) ?? null, caption: r.caption as string | null, hook: r.hook as string | null, m: r.metrics as Result["m"], early: !!r.early }));
}
