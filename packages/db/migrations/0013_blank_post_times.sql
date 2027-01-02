ALTER TABLE "autopilot" ALTER COLUMN "post_times" SET DEFAULT '[]'::jsonb;
--> statement-breakpoint
UPDATE "autopilot" SET "post_times" = '[]'::jsonb;
--> statement-breakpoint
ALTER TABLE "autopilot" ADD COLUMN IF NOT EXISTS "deleted_on" date;
--> statement-breakpoint
ALTER TABLE "autopilot" ADD COLUMN IF NOT EXISTS "deleted_count" integer DEFAULT 0 NOT NULL;
