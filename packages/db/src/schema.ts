import { relations } from "drizzle-orm";
import { boolean, customType, date, index, integer, jsonb, pgEnum, pgTable, primaryKey, real, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

const ts = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
};

// ---------- auth (Better Auth) ----------
export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  ...ts,
});
export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  ...ts,
});
export const authAccounts = pgTable("auth_accounts", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  ...ts,
});
export const verifications = pgTable("verifications", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ...ts,
});

// ---------- enums ----------
export const igStatus = pgEnum("ig_status", ["active", "token_expired", "disconnected"]);
export const offerType = pgEnum("offer_type", ["product", "lead_magnet", "app_install"]);
export const planStatus = pgEnum("plan_status", ["planned", "scripted", "rendered", "approved", "published", "failed", "skipped"]);
export const renderStatus = pgEnum("render_status", ["pending", "voicing", "rendering", "done", "failed", "storyboard", "approved"]);
export const videoFormat = pgEnum("video_format", ["3d-cartoon-story", "flat-vector-science", "infographic-explainer", "pixel-cutaway-timelapse", "toon", "jee"]);
export const scriptProvider = pgEnum("script_provider", ["auto", "anthropic", "gemini", "openai", "openrouter", "template"]);
export const connectorProvider = pgEnum("connector_provider", ["anthropic", "gemini", "openai", "openrouter", "elevenlabs", "kie"]);

// ---------- instagram + strategy ----------
export const igAccounts = pgTable("ig_accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  igUserId: text("ig_user_id").notNull().unique(),
  username: text("username").notNull(),
  name: text("name"),
  profilePicUrl: text("profile_pic_url"),
  followersCount: integer("followers_count").notNull().default(0),
  /** AES-256-GCM ciphertext (see crypto.ts); never log */
  accessTokenEnc: text("access_token_enc"),
  tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
  /** Unified Login: the client business portfolio the token belongs to */
  metaBusinessId: text("meta_business_id"),
  status: igStatus("status").notNull().default("active"),
  ...ts,
});

export const accountStrategy = pgTable("account_strategy", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").notNull().unique().references(() => igAccounts.id, { onDelete: "cascade" }),
  niche: text("niche"),
  audience: text("audience"),
  tone: text("tone"),
  styleBible: jsonb("style_bible").$type<Record<string, unknown>>().notNull().default({}),
  postingTime: text("posting_time").notNull().default("19:00"),
  autoPost: boolean("auto_post").notNull().default(false),
  exploreRatio: real("explore_ratio").notNull().default(0.2),
  /** default video format and generation settings for this account */
  defaultFormat: videoFormat("default_format").notNull().default("3d-cartoon-story"),
  scriptProvider: scriptProvider("script_provider").notNull().default("auto"),
  scriptModel: text("script_model"),
  voiceId: text("voice_id").notNull().default("FZkK3TvQ0pjyDmT8fzIW"),
  ...ts,
});

export const ctaOffers = pgTable("cta_offers", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").notNull().references(() => igAccounts.id, { onDelete: "cascade" }),
  type: offerType("type").notNull(),
  title: text("title").notNull(),
  url: text("url").notNull(),
  /** integer paise */
  pricePaise: integer("price_paise"),
  active: boolean("active").notNull().default(true),
  ...ts,
});

export const contentPlan = pgTable(
  "content_plan",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id").notNull().references(() => igAccounts.id, { onDelete: "cascade" }),
    scheduledFor: date("scheduled_for").notNull(),
    topic: text("topic").notNull(),
    idea: text("idea"),
    productUrl: text("product_url"),
    /** null = use the account's default format */
    format: videoFormat("format"),
    tags: jsonb("tags").$type<{ niche?: string; hook_type?: string; format?: string; length_s?: number; template?: string }>().notNull().default({}),
    status: planStatus("status").notNull().default("planned"),
    ...ts,
  },
  (t) => [index("content_plan_account_day_idx").on(t.accountId, t.scheduledFor)],
);

export const videos = pgTable("videos", {
  id: uuid("id").primaryKey().defaultRandom(),
  planId: uuid("plan_id").references(() => contentPlan.id, { onDelete: "set null" }),
  reelId: text("reel_id"),
  format: videoFormat("format").notNull().default("3d-cartoon-story"),
  script: jsonb("script").$type<Record<string, unknown>>(),
  /** ready-to-paste Instagram caption with hashtags */
  igCaption: text("ig_caption"),
  /** what making this video cost (Claude + voice + render), integer paise; retries add up */
  costPaise: integer("cost_paise"),
  cost: jsonb("cost"),
  /** the brief this video was made from (code-drawn "toon" videos) */
  brief: jsonb("brief").$type<Record<string, unknown>>(),
  caption: text("caption"),
  hashtags: text("hashtags"),
  commentKeyword: text("comment_keyword"),
  ctaOfferId: uuid("cta_offer_id").references(() => ctaOffers.id, { onDelete: "set null" }),
  r2Key: text("r2_key"),
  localPath: text("local_path"),
  durationS: real("duration_s"),
  renderStatus: renderStatus("render_status").notNull().default("pending"),
  /** 0..1 for the dashboard loader, with a human-readable stage */
  progress: real("progress").notNull().default(0),
  stage: text("stage"),
  /** which model actually wrote the script (auto routing may fall back) */
  scriptBy: text("script_by"),
  error: text("error"),
  ...ts,
});

export const posts = pgTable(
  "posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    videoId: uuid("video_id").references(() => videos.id, { onDelete: "set null" }),
    accountId: uuid("account_id").notNull().references(() => igAccounts.id, { onDelete: "cascade" }),
    igMediaId: text("ig_media_id").notNull().unique(),
    permalink: text("permalink"),
    thumbnailUrl: text("thumbnail_url"),
    mediaType: text("media_type").notNull().default("REELS"),
    caption: text("caption"),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
    ...ts,
  },
  (t) => [index("posts_account_published_idx").on(t.accountId, t.publishedAt)],
);

export const metricSnapshots = pgTable(
  "metric_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    postId: uuid("post_id").references(() => posts.id, { onDelete: "cascade" }),
    accountId: uuid("account_id").notNull().references(() => igAccounts.id, { onDelete: "cascade" }),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
    metrics: jsonb("metrics").$type<Record<string, number>>().notNull(),
  },
  (t) => [index("metric_snapshots_account_idx").on(t.accountId, t.capturedAt), index("metric_snapshots_post_idx").on(t.postId, t.capturedAt)],
);

export const comments = pgTable("comments", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  igCommentId: text("ig_comment_id").notNull().unique(),
  text: text("text").notNull(),
  username: text("username"),
  matchedKeyword: text("matched_keyword"),
  dmSentAt: timestamp("dm_sent_at", { withTimezone: true }),
  ...ts,
});

export const shortLinks = pgTable("short_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  postId: uuid("post_id").references(() => posts.id, { onDelete: "set null" }),
  ctaOfferId: uuid("cta_offer_id").references(() => ctaOffers.id, { onDelete: "set null" }),
  destinationUrl: text("destination_url").notNull(),
  ...ts,
});

export const clicks = pgTable(
  "clicks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    shortLinkId: uuid("short_link_id").notNull().references(() => shortLinks.id, { onDelete: "cascade" }),
    ts: timestamp("ts", { withTimezone: true }).notNull().defaultNow(),
    ua: text("ua"),
    ipHash: text("ip_hash"),
    referrer: text("referrer"),
  },
  (t) => [index("clicks_link_ts_idx").on(t.shortLinkId, t.ts)],
);

export const conversions = pgTable(
  "conversions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    shortLinkId: uuid("short_link_id").references(() => shortLinks.id, { onDelete: "set null" }),
    postId: uuid("post_id").references(() => posts.id, { onDelete: "set null" }),
    ctaOfferId: uuid("cta_offer_id").references(() => ctaOffers.id, { onDelete: "set null" }),
    provider: text("provider").notNull().default("razorpay"),
    providerRef: text("provider_ref").notNull(),
    amountPaise: integer("amount_paise").notNull(),
    status: text("status").notNull(),
    ts: timestamp("ts", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("conversions_provider_ref_uq").on(t.providerRef)],
);

export const igAccountsRelations = relations(igAccounts, ({ one, many }) => ({
  strategy: one(accountStrategy, { fields: [igAccounts.id], references: [accountStrategy.accountId] }),
  posts: many(posts),
}));
export const postsRelations = relations(posts, ({ one, many }) => ({
  account: one(igAccounts, { fields: [posts.accountId], references: [igAccounts.id] }),
  snapshots: many(metricSnapshots),
}));
export const metricSnapshotsRelations = relations(metricSnapshots, ({ one }) => ({
  post: one(posts, { fields: [metricSnapshots.postId], references: [posts.id] }),
}));

/** API keys for script models and voice, encrypted with ENCRYPTION_KEY. Never log key_enc. */
export const connectors = pgTable("connectors", {
  id: uuid("id").primaryKey().defaultRandom(),
  provider: connectorProvider("provider").notNull().unique(),
  keyEnc: text("key_enc").notNull(),
  /** optional model override, e.g. gemini-3.8-flash */
  model: text("model"),
  enabled: boolean("enabled").notNull().default(true),
  lastOkAt: timestamp("last_ok_at", { withTimezone: true }),
  lastError: text("last_error"),
  ...ts,
});

/** Rendered MP4s, so the worker and web services can share files without object storage (until R2). */
export const videoFiles = pgTable("video_files", {
  videoId: uuid("video_id").primaryKey().references(() => videos.id, { onDelete: "cascade" }),
  mime: text("mime").notNull().default("video/mp4"),
  size: integer("size").notNull(),
  data: bytea("data").notNull(),
  /** a JPEG frame for galleries */
  thumb: bytea("thumb"),
  ...ts,
});

/** Generator 2.0: one preview strip (hook, question, solution) per pattern, shown while the user chooses. */
export const jeePreviews = pgTable(
  "jee_previews",
  {
    videoId: uuid("video_id").notNull().references(() => videos.id, { onDelete: "cascade" }),
    pattern: text("pattern").notNull(),
    data: bytea("data").notNull(),
    ...ts,
  },
  (t) => [primaryKey({ columns: [t.videoId, t.pattern] })],
);

/** Researched product briefs + the real product photo, cached per product URL. */
export const products = pgTable("products", {
  id: uuid("id").primaryKey().defaultRandom(),
  url: text("url").notNull().unique(),
  title: text("title").notNull(),
  brief: jsonb("brief").$type<Record<string, unknown>>().notNull(),
  imageData: bytea("image_data"),
  /** public URL of the product photo (reference image for URL-based image models) */
  imageUrl: text("image_url"),
  imageMime: text("image_mime"),
  ...ts,
});

// ------------------------------------------------------------------ JEE Mains module
export const jeePaperStatus = pgEnum("jee_paper_status", ["discovered", "extracting", "extracted", "rating", "rated", "failed"]);
export const jeeSubject = pgEnum("jee_subject", ["physics", "chemistry", "maths"]);

/** One JEE Main shift paper (e.g. 2025, 2 April, Shift 1). */
export const jeePapers = pgTable(
  "jee_papers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    year: integer("year").notNull(),
    /** "2 April", "21 January", "Set A" */
    dateLabel: text("date_label").notNull(),
    shift: integer("shift"),
    sourceUrl: text("source_url").notNull(),
    status: jeePaperStatus("status").notNull().default("discovered"),
    pages: integer("pages"),
    questionCount: integer("question_count").notNull().default(0),
    error: text("error"),
    ...ts,
  },
  (t) => [index("jee_papers_status_idx").on(t.status, t.year)],
);

/** One question, read from the paper, tagged, solved and rated. */
export const jeeQuestions = pgTable(
  "jee_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    paperId: uuid("paper_id").notNull().references(() => jeePapers.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    subject: jeeSubject("subject").notNull(),
    chapter: text("chapter"),
    concept: text("concept"),
    /** mcq | numerical */
    kind: text("kind").notNull().default("mcq"),
    /** question text with LaTeX between $...$ */
    text: text("text").notNull(),
    options: jsonb("options").$type<string[]>(),
    /** official / published answer: "a".."d" or a number */
    answer: text("answer"),
    /** the figure, described in words (for the 3D scene) */
    figure: text("figure"),
    page: integer("page"),
    /** 1 (easy) .. 10 (hardest) */
    difficulty: real("difficulty"),
    /** 1..10: how well the question can be SHOWN physically/visually */
    visualScore: real("visual_score"),
    /** combined ranking used for the daily pick */
    reelScore: real("reel_score"),
    rating: jsonb("rating").$type<Record<string, unknown>>(),
    /** our independent solution agrees with the published answer */
    verified: boolean("verified"),
    usedAt: timestamp("used_at", { withTimezone: true }),
    videoId: uuid("video_id").references(() => videos.id, { onDelete: "set null" }),
    ...ts,
  },
  (t) => [index("jee_questions_pick_idx").on(t.usedAt, t.reelScore), uniqueIndex("jee_questions_paper_num_uq").on(t.paperId, t.subject, t.number)],
);

/** Module settings (single row). */
export const jeeSettings = pgTable("jee_settings", {
  id: integer("id").primaryKey().default(1),
  /** daily auto-generation on/off */
  enabled: boolean("enabled").notNull().default(true),
  /** local time (Asia/Kolkata) the daily reel is generated, "06:00" */
  dailyAt: text("daily_at").notNull().default("06:00"),
  cta: text("cta").notNull().default("Comment में LINK लिखो, full mock papers भेजेंगे!\nIIT Bombay के alumni का बनाया mock paper चाहिए, तो bio के link पर click करो!\nरोज़ ऐसे सवालों के लिए follow कर लो!"),
  ctaKeyword: text("cta_keyword").notNull().default("LINK"),
  handle: text("handle").notNull().default("@crackjeemains.in"),
  language: text("language").notNull().default("hinglish"),
  voiceId: text("voice_id"),
  minDifficulty: real("min_difficulty").notNull().default(8),
  ingestEnabled: boolean("ingest_enabled").notNull().default(true),
  lastDailyRun: date("last_daily_run"),
  ...ts,
});

/** A reel series: "Crack JEE Mains in 30 days", "Day N of the hardest Physics question"... one reel per day each. */
export const jeeSeries = pgTable("jee_series", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** the user's brief, in their words */
  brief: text("brief").notNull().default(""),
  /** AI ideation: title, hook pattern, angle, caption style, hashtags, day themes */
  idea: jsonb("idea").$type<Record<string, unknown>>().notNull().default({}),
  /** "all" | "physics" | "chemistry" | "maths" */
  subject: text("subject").notNull().default("all"),
  minDifficulty: real("min_difficulty").notNull().default(8),
  totalDays: integer("total_days").notNull().default(30),
  startDate: date("start_date").notNull(),
  /** local IST time this series makes its reel */
  dailyAt: text("daily_at").notNull().default("06:00"),
  active: boolean("active").notNull().default(true),
  /** made by the daily autopilot with Generator 2.0 (approve, then posted); otherwise the 3D reel at dailyAt */
  autopilot: boolean("autopilot").notNull().default(false),
  /** how the day's question is chosen */
  pick: text("pick").$type<"hardest" | "expected" | "scoring">().notNull().default("hardest"),
  /** overrides the module CTA when set */
  cta: text("cta"),
  color: text("color").notNull().default("#8b5cf6"),
  ...ts,
});

/** One day of a series: which question, which reel, posted or not. */
export const jeeEpisodes = pgTable(
  "jee_episodes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    seriesId: uuid("series_id").notNull().references(() => jeeSeries.id, { onDelete: "cascade" }),
    day: integer("day").notNull(),
    date: date("date").notNull(),
    questionId: uuid("question_id").references(() => jeeQuestions.id, { onDelete: "set null" }),
    videoId: uuid("video_id").references(() => videos.id, { onDelete: "set null" }),
    postedAt: timestamp("posted_at", { withTimezone: true }),
    ...ts,
  },
  (t) => [uniqueIndex("jee_episodes_series_day_uq").on(t.seriesId, t.day)],
);

// ------------------------------------------------------------------ autopilot: reels made daily, approved by the user, posted at fixed times
/** Settings (single row). */
export const autopilot = pgTable("autopilot", {
  id: integer("id").primaryKey().default(1),
  enabled: boolean("enabled").notNull().default(false),
  /** IST time the day's reels are started */
  makeAt: text("make_at").notNull().default("06:00"),
  perDay: integer("per_day").notNull().default(6),
  /** how many of them are all in English */
  englishPerDay: integer("english_per_day").notNull().default(1),
  /** classic: script and voice of the 3D generator, drawn by Generator 2.0; mix: the two generators take turns */
  style: text("style").$type<"classic" | "mix" | "gen2" | "3d">().notNull().default("classic"),
  /** the most one reel may cost, rupees */
  maxCostInr: integer("max_cost_inr").notNull().default(30),
  /** IST posting times; each one posts the approved reel that has waited longest */
  postTimes: jsonb("post_times").$type<string[]>().notNull().default([]),
  /** auto: the best time for each reel, see besttime.ts; fixed: postTimes */
  postMode: text("post_mode").$type<"auto" | "fixed">().notNull().default("auto"),
  /** how many days of reels are kept ready */
  daysAhead: integer("days_ahead").notNull().default(3),
  /** why Instagram's numbers cannot be read, for the page */
  insightsNote: text("insights_note"),
  /** "Refresh now" on the Analytics page; the worker clears it */
  insightsAskedAt: timestamp("insights_asked_at", { withTimezone: true }),
  insightsReadAt: timestamp("insights_read_at", { withTimezone: true }),
  /** null = the connected account with the handle from the JEE settings */
  accountId: uuid("account_id").references(() => igAccounts.id, { onDelete: "set null" }),
  /** what is stopping the worker right now, for the page */
  note: text("note"),
  /** reels of this day's batch that the user deleted: they are not made again */
  deletedOn: date("deleted_on"),
  deletedCount: integer("deleted_count").notNull().default(0),
  ...ts,
});

/** The chosen posting time of each series (key: its id) or single reel ("single-1") on an IST day. at null: no time left that day. */
export const postPlan = pgTable(
  "post_plan",
  {
    date: date("date").notNull(),
    key: text("key").notNull(),
    at: timestamp("at", { withTimezone: true }),
    why: text("why").notNull().default(""),
    videoId: uuid("video_id").references(() => videos.id, { onDelete: "set null" }),
    /** a reel took it */
    done: boolean("done").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.date, t.key] })],
);

export type PostStatus = "review" | "approved" | "publishing" | "posted" | "failed" | "rejected" | "skipped";

/** One row per reel that is meant for Instagram. */
export const postQueue = pgTable(
  "post_queue",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    videoId: uuid("video_id").notNull().unique().references(() => videos.id, { onDelete: "cascade" }),
    status: text("status").$type<PostStatus>().notNull().default("review"),
    /** IST day the autopilot made it for; null when added by hand */
    batch: date("batch"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    /** the posting time it took; unique, so one time never posts two reels */
    slot: timestamp("slot", { withTimezone: true }).unique(),
    accountId: uuid("account_id").references(() => igAccounts.id, { onDelete: "set null" }),
    containerId: text("container_id"),
    /** the publish call was sent: from here on the container is checked before anything is sent again */
    publishSent: boolean("publish_sent").notNull().default(false),
    attempts: integer("attempts").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    igMediaId: text("ig_media_id"),
    permalink: text("permalink"),
    postedAt: timestamp("posted_at", { withTimezone: true }),
    error: text("error"),
    ...ts,
  },
  (t) => [index("post_queue_status_idx").on(t.status, t.approvedAt)],
);
