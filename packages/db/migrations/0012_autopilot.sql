CREATE TABLE IF NOT EXISTS "autopilot" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"make_at" text DEFAULT '06:00' NOT NULL,
	"per_day" integer DEFAULT 6 NOT NULL,
	"english_per_day" integer DEFAULT 1 NOT NULL,
	"post_times" jsonb DEFAULT '["08:00","11:00","14:00","17:00","19:30","21:30"]'::jsonb NOT NULL,
	"account_id" uuid REFERENCES "ig_accounts"("id") ON DELETE set null,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "post_queue" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"video_id" uuid NOT NULL UNIQUE REFERENCES "videos"("id") ON DELETE cascade,
	"status" text DEFAULT 'review' NOT NULL,
	"batch" date,
	"approved_at" timestamp with time zone,
	"slot" timestamp with time zone UNIQUE,
	"account_id" uuid REFERENCES "ig_accounts"("id") ON DELETE set null,
	"container_id" text,
	"publish_sent" boolean DEFAULT false NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"ig_media_id" text,
	"permalink" text,
	"posted_at" timestamp with time zone,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "post_queue_status_idx" ON "post_queue" ("status", "approved_at");
