ALTER TYPE "public"."video_format" ADD VALUE 'toon';--> statement-breakpoint
ALTER TABLE "videos" ADD COLUMN "brief" jsonb;