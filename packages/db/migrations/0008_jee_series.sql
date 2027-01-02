CREATE TABLE "jee_episodes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"series_id" uuid NOT NULL,
	"day" integer NOT NULL,
	"date" date NOT NULL,
	"question_id" uuid,
	"video_id" uuid,
	"posted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "jee_series" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"brief" text DEFAULT '' NOT NULL,
	"idea" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"subject" text DEFAULT 'all' NOT NULL,
	"min_difficulty" real DEFAULT 8 NOT NULL,
	"total_days" integer DEFAULT 30 NOT NULL,
	"start_date" date NOT NULL,
	"daily_at" text DEFAULT '06:00' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"cta" text,
	"color" text DEFAULT '#8b5cf6' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "jee_settings" ALTER COLUMN "handle" SET DEFAULT '@crackjeemains.in';--> statement-breakpoint
ALTER TABLE "jee_settings" ALTER COLUMN "min_difficulty" SET DEFAULT 8;--> statement-breakpoint
ALTER TABLE "video_files" ADD COLUMN "thumb" "bytea";--> statement-breakpoint
ALTER TABLE "videos" ADD COLUMN "ig_caption" text;--> statement-breakpoint
ALTER TABLE "jee_episodes" ADD CONSTRAINT "jee_episodes_series_id_jee_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."jee_series"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jee_episodes" ADD CONSTRAINT "jee_episodes_question_id_jee_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."jee_questions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jee_episodes" ADD CONSTRAINT "jee_episodes_video_id_videos_id_fk" FOREIGN KEY ("video_id") REFERENCES "public"."videos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "jee_episodes_series_day_uq" ON "jee_episodes" USING btree ("series_id","day");--> statement-breakpoint
UPDATE "jee_settings" SET "min_difficulty" = 8 WHERE "min_difficulty" < 8;
