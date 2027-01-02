CREATE TYPE "public"."connector_provider" AS ENUM('anthropic', 'gemini', 'openai', 'openrouter', 'elevenlabs');--> statement-breakpoint
ALTER TYPE "public"."script_provider" RENAME TO "script_provider_old";--> statement-breakpoint
CREATE TYPE "public"."script_provider" AS ENUM('auto', 'anthropic', 'gemini', 'openai', 'openrouter', 'template');--> statement-breakpoint
ALTER TABLE "account_strategy" ALTER COLUMN "script_provider" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "account_strategy" ALTER COLUMN "script_provider" TYPE "public"."script_provider" USING "script_provider"::text::"public"."script_provider";--> statement-breakpoint
DROP TYPE "public"."script_provider_old";--> statement-breakpoint
CREATE TABLE "connectors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" "connector_provider" NOT NULL,
	"key_enc" text NOT NULL,
	"model" text,
	"enabled" boolean DEFAULT true NOT NULL,
	"last_ok_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "connectors_provider_unique" UNIQUE("provider")
);
--> statement-breakpoint
CREATE TABLE "video_files" (
	"video_id" uuid PRIMARY KEY NOT NULL,
	"mime" text DEFAULT 'video/mp4' NOT NULL,
	"size" integer NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account_strategy" ALTER COLUMN "script_provider" SET DEFAULT 'auto';--> statement-breakpoint
ALTER TABLE "videos" ADD COLUMN "progress" real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "videos" ADD COLUMN "stage" text;--> statement-breakpoint
ALTER TABLE "videos" ADD COLUMN "script_by" text;--> statement-breakpoint
ALTER TABLE "video_files" ADD CONSTRAINT "video_files_video_id_videos_id_fk" FOREIGN KEY ("video_id") REFERENCES "public"."videos"("id") ON DELETE cascade ON UPDATE no action;