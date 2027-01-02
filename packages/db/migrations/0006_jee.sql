CREATE TYPE "public"."jee_paper_status" AS ENUM('discovered', 'extracting', 'extracted', 'rating', 'rated', 'failed');--> statement-breakpoint
CREATE TYPE "public"."jee_subject" AS ENUM('physics', 'chemistry', 'maths');--> statement-breakpoint
ALTER TYPE "public"."video_format" ADD VALUE 'jee';--> statement-breakpoint
CREATE TABLE "jee_papers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"year" integer NOT NULL,
	"date_label" text NOT NULL,
	"shift" integer,
	"source_url" text NOT NULL,
	"status" "jee_paper_status" DEFAULT 'discovered' NOT NULL,
	"pages" integer,
	"question_count" integer DEFAULT 0 NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jee_papers_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "jee_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"paper_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"subject" "jee_subject" NOT NULL,
	"chapter" text,
	"concept" text,
	"kind" text DEFAULT 'mcq' NOT NULL,
	"text" text NOT NULL,
	"options" jsonb,
	"answer" text,
	"figure" text,
	"page" integer,
	"difficulty" real,
	"visual_score" real,
	"reel_score" real,
	"rating" jsonb,
	"verified" boolean,
	"used_at" timestamp with time zone,
	"video_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "jee_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"daily_at" text DEFAULT '06:00' NOT NULL,
	"cta" text DEFAULT 'Comment LINK करो, पूरा mock paper भेजेंगे, या bio में link से download करो।' NOT NULL,
	"cta_keyword" text DEFAULT 'LINK' NOT NULL,
	"handle" text DEFAULT '@crackjeemains' NOT NULL,
	"language" text DEFAULT 'hinglish' NOT NULL,
	"voice_id" text,
	"min_difficulty" real DEFAULT 7 NOT NULL,
	"ingest_enabled" boolean DEFAULT true NOT NULL,
	"last_daily_run" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "jee_questions" ADD CONSTRAINT "jee_questions_paper_id_jee_papers_id_fk" FOREIGN KEY ("paper_id") REFERENCES "public"."jee_papers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jee_questions" ADD CONSTRAINT "jee_questions_video_id_videos_id_fk" FOREIGN KEY ("video_id") REFERENCES "public"."videos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "jee_papers_status_idx" ON "jee_papers" USING btree ("status","year");--> statement-breakpoint
CREATE INDEX "jee_questions_pick_idx" ON "jee_questions" USING btree ("used_at","reel_score");--> statement-breakpoint
CREATE UNIQUE INDEX "jee_questions_paper_num_uq" ON "jee_questions" USING btree ("paper_id","subject","number");