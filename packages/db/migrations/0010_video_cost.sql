ALTER TABLE "videos" ADD COLUMN IF NOT EXISTS "cost_paise" integer;
--> statement-breakpoint
ALTER TABLE "videos" ADD COLUMN IF NOT EXISTS "cost" jsonb;
