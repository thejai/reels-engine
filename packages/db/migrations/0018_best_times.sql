ALTER TABLE "autopilot" ADD COLUMN IF NOT EXISTS "post_mode" text DEFAULT 'auto' NOT NULL;
--> statement-breakpoint
ALTER TABLE "autopilot" ADD COLUMN IF NOT EXISTS "days_ahead" integer DEFAULT 3 NOT NULL;
--> statement-breakpoint
ALTER TABLE "autopilot" ADD COLUMN IF NOT EXISTS "insights_note" text;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "post_plan" (
	"date" date NOT NULL,
	"key" text NOT NULL,
	"at" timestamp with time zone,
	"why" text DEFAULT '' NOT NULL,
	"video_id" uuid REFERENCES "videos"("id") ON DELETE set null,
	"done" boolean DEFAULT false NOT NULL,
	PRIMARY KEY ("date", "key")
);
