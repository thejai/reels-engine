import { db, schema as t } from "@reels/db";
import { and, desc, eq, isNull } from "drizzle-orm";

export type PostRow = {
  id: string;
  caption: string | null;
  permalink: string | null;
  publishedAt: Date;
  format: string | null;
  hook: string | null;
  m: Record<string, number>;
  clicks: number;
  revenuePaise: number;
};

/** Posts with their latest snapshot, clicks and revenue (fine for seed-scale data). */
export async function postsWithMetrics(accountId: string): Promise<PostRow[]> {
  const posts = await db
    .select({ p: t.posts, v: t.videos, plan: t.contentPlan })
    .from(t.posts)
    .leftJoin(t.videos, eq(t.videos.id, t.posts.videoId))
    .leftJoin(t.contentPlan, eq(t.contentPlan.id, t.videos.planId))
    .where(eq(t.posts.accountId, accountId))
    .orderBy(desc(t.posts.publishedAt));
  const snaps = await db.select().from(t.metricSnapshots).where(eq(t.metricSnapshots.accountId, accountId)).orderBy(desc(t.metricSnapshots.capturedAt));
  const links = await db.select().from(t.shortLinks);
  const clicks = await db.select({ l: t.clicks.shortLinkId }).from(t.clicks);
  const convs = await db.select().from(t.conversions);
  return posts.map(({ p, v, plan }) => {
    const snap = snaps.find((s) => s.postId === p.id);
    const myLinks = links.filter((l) => l.postId === p.id).map((l) => l.id);
    return {
      id: p.id,
      caption: p.caption,
      permalink: p.permalink,
      publishedAt: p.publishedAt,
      format: v?.format ?? null,
      hook: (plan?.tags as { hook_type?: string } | undefined)?.hook_type ?? null,
      m: snap?.metrics ?? {},
      clicks: clicks.filter((c) => myLinks.includes(c.l)).length,
      revenuePaise: convs.filter((c) => c.postId === p.id && c.status === "captured").reduce((s, c) => s + c.amountPaise, 0),
    };
  });
}

export async function accountSnapshots(accountId: string) {
  return db
    .select()
    .from(t.metricSnapshots)
    .where(and(eq(t.metricSnapshots.accountId, accountId), isNull(t.metricSnapshots.postId)))
    .orderBy(t.metricSnapshots.capturedAt);
}
