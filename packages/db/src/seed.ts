import { hashPassword } from "better-auth/crypto";
import { eq, like } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { encryptToken } from "./crypto";
import { db, pool } from "./index";
import * as t from "./schema";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@reels.local";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe123!";
const DAY = 86_400_000;
// deterministic pseudo-random so the dashboard looks the same on every seed
const rnd = (n: number) => {
  const x = Math.sin(n * 9301 + 49297) * 233280;
  return x - Math.floor(x);
};

// admin user (idempotent)
const existing = await db.query.users.findFirst({ where: eq(t.users.email, ADMIN_EMAIL) });
if (!existing) {
  const id = randomUUID();
  await db.insert(t.users).values({ id, name: "Admin", email: ADMIN_EMAIL, emailVerified: true });
  await db.insert(t.authAccounts).values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: await hashPassword(ADMIN_PASSWORD) });
}

// fake account (wipe + recreate so re-seeding is clean)
await db.delete(t.conversions).where(like(t.conversions.providerRef, "pay_seed_%"));
await db.delete(t.shortLinks).where(like(t.shortLinks.code, "fz%"));
await db.delete(t.igAccounts).where(eq(t.igAccounts.igUserId, "17841400000000001"));
const [acc] = await db
  .insert(t.igAccounts)
  .values({
    igUserId: "17841400000000001",
    username: "fouratoms.health",
    name: "Four Atoms",
    followersCount: 18_420,
    accessTokenEnc: encryptToken("fake-token-for-dev"),
    tokenExpiresAt: new Date(Date.now() + 50 * DAY),
    status: "active",
  })
  .returning();
const accountId = acc!.id;
await db.insert(t.accountStrategy).values({
  accountId,
  niche: "metabolic health",
  audience: "Indian families, 30-60",
  tone: "warm, Hinglish, relatable",
  styleBible: { palette: ["#ff5a1f", "#ffc531", "#4ef06a"], captions: "Anton two-line", characters: ["papa", "beti"] },
  defaultFormat: "3d-cartoon-story",
});
const [offer] = await db
  .insert(t.ctaOffers)
  .values([
    { accountId, type: "product", title: "Sugar Support Fizz", url: "https://fouratoms.in/products/sugar-support-fizz", pricePaise: 39_900 },
    { accountId, type: "lead_magnet", title: "7-day sugar routine PDF", url: "https://fouratoms.in/pages/routine", pricePaise: null },
  ])
  .returning();

const types = ["3d-cartoon-story", "infographic-explainer", "flat-vector-science", "pixel-cutaway-timelapse"] as const;
const hooks = ["family galti", "shocking stat", "why question", "time-lapse"];
const topics = ["4 baje ki neend", "Chai ke baad crash", "Sugar spike after lunch", "Mithai craving", "Walk after meal", "Roti pehle ya sabzi?", "Thanda pasina", "Iron aur chai", "Pair kyun hilta hai", "Sugar ki goli", "Neend aur sugar", "Bachon ka lunch"];

// 12 posts over the last 24 days, with metrics
for (let i = 0; i < 12; i++) {
  const fmt = types[i % 4]!;
  const publishedAt = new Date(Date.now() - (24 - i * 2) * DAY);
  const [plan] = await db
    .insert(t.contentPlan)
    .values({ accountId, scheduledFor: publishedAt.toISOString().slice(0, 10), topic: topics[i]!, format: fmt, tags: { hook_type: hooks[i % 4], format: fmt, length_s: 35 + (i % 3) * 10 }, status: "published" })
    .returning();
  const [video] = await db
    .insert(t.videos)
    .values({ planId: plan!.id, format: fmt, caption: topics[i], commentKeyword: "FIZZ", ctaOfferId: offer!.id, durationS: 35 + (i % 3) * 10, renderStatus: "done" })
    .returning();
  const [post] = await db
    .insert(t.posts)
    .values({ videoId: video!.id, accountId, igMediaId: `seed-media-${i}`, permalink: `https://www.instagram.com/reel/seed${i}/`, caption: topics[i], publishedAt })
    .returning();
  const boost = fmt === "3d-cartoon-story" ? 2.4 : fmt === "infographic-explainer" ? 1.4 : 0.8;
  const views = Math.round((8000 + rnd(i) * 30000) * boost);
  await db.insert(t.metricSnapshots).values({
    postId: post!.id,
    accountId,
    capturedAt: new Date(publishedAt.getTime() + 2 * DAY),
    metrics: {
      views,
      reach: Math.round(views * 0.8),
      likes: Math.round(views * (0.04 + rnd(i + 1) * 0.03)),
      comments: Math.round(views * 0.004),
      shares: Math.round(views * (0.006 + rnd(i + 2) * 0.01) * boost),
      saves: Math.round(views * (0.008 + rnd(i + 3) * 0.01)),
      avg_watch_s: Math.round((9 + rnd(i + 4) * 12 * boost) * 10) / 10,
      skip_rate: Math.round((0.55 - boost * 0.08 + rnd(i + 5) * 0.1) * 100) / 100,
    },
  });
  const code = `fz${i}${Math.round(rnd(i + 6) * 1e4)}`;
  const [link] = await db.insert(t.shortLinks).values({ code, postId: post!.id, ctaOfferId: offer!.id, destinationUrl: offer!.url }).returning();
  const nClicks = Math.round(views * 0.004);
  if (nClicks)
    await db.insert(t.clicks).values(
      Array.from({ length: Math.min(nClicks, 200) }, (_, k) => ({ shortLinkId: link!.id, ts: new Date(publishedAt.getTime() + k * 600_000), ua: "seed", ipHash: `h${k}` })),
    );
  const nConv = Math.round(nClicks * 0.06);
  for (let k = 0; k < nConv; k++)
    await db.insert(t.conversions).values({ shortLinkId: link!.id, postId: post!.id, ctaOfferId: offer!.id, providerRef: `pay_seed_${i}_${k}`, amountPaise: 39_900, status: "captured", ts: new Date(publishedAt.getTime() + (k + 1) * 3_600_000) });
  await db.insert(t.comments).values({ postId: post!.id, igCommentId: `seed-c-${i}`, text: "FIZZ", username: `user_${i}`, matchedKeyword: "FIZZ", dmSentAt: new Date(publishedAt.getTime() + 60_000) });
}

// account-level follower snapshots (30 days)
await db.insert(t.metricSnapshots).values(
  Array.from({ length: 30 }, (_, d) => ({
    accountId,
    capturedAt: new Date(Date.now() - (29 - d) * DAY),
    metrics: { followers: 16_200 + d * 75 + Math.round(rnd(d + 50) * 60), reach: Math.round(20_000 + rnd(d + 70) * 25_000) },
  })),
);

// upcoming plan (next 14 days), alternating formats; day 0 is the real rendered reel
for (let d = 0; d < 14; d++) {
  await db.insert(t.contentPlan).values({
    accountId,
    scheduledFor: new Date(Date.now() + d * DAY).toISOString().slice(0, 10),
    topic: d === 0 ? "Papa roz 4 baje so jaate the" : topics[(d + 3) % topics.length]!,
    idea: d === 0 ? "post-lunch sugar crash, fizz as one routine step" : null,
    productUrl: "https://fouratoms.in/products/sugar-support-fizz",
    format: d % 3 === 1 ? "infographic-explainer" : null,
    status: d === 0 ? "rendered" : "planned",
  });
}
const today = await db.query.contentPlan.findFirst({ where: eq(t.contentPlan.topic, "Papa roz 4 baje so jaate the") });
await db.insert(t.videos).values({ planId: today!.id, reelId: "sugar-crash-3d", format: "3d-cartoon-story", caption: "Papa roz 4 baje so jaate the…", commentKeyword: "FIZZ", ctaOfferId: offer!.id, localPath: "sugar-crash-3d-full.mp4", durationS: 37, renderStatus: "done" });

// one finished example reel per format, so Studio shows what each looks like
const DEMOS = [
  ["demo-3d", "3d-cartoon-story", "4 baje papa phir dher", 22.5],
  ["demo-flat", "flat-vector-science", "Why you crash at 4 PM", 24.2],
  ["demo-info", "infographic-explainer", "4 PM crash: the science", 17.6],
  ["demo-pixel", "pixel-cutaway-timelapse", "Your blood after lunch", 18.6],
] as const;
for (const [reelId, format, topic, durationS] of DEMOS) {
  const [plan] = await db.insert(t.contentPlan).values({ accountId, scheduledFor: new Date(Date.now() - DAY).toISOString().slice(0, 10), topic, format, status: "rendered" }).returning();
  await db.insert(t.videos).values({ planId: plan!.id, reelId, format, caption: topic, commentKeyword: "FIZZ", localPath: `${reelId}.mp4`, durationS, renderStatus: "done", stage: "Ready", progress: 1, scriptBy: "example" });
}

console.log(`seeded. login: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
await pool.end();
process.exit(0);
