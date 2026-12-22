CREATE TABLE "jee_previews" (
	"video_id" uuid NOT NULL,
	"pattern" text NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jee_previews_video_id_pattern_pk" PRIMARY KEY("video_id","pattern")
);
--> statement-breakpoint
ALTER TABLE "jee_previews" ADD CONSTRAINT "jee_previews_video_id_videos_id_fk" FOREIGN KEY ("video_id") REFERENCES "public"."videos"("id") ON DELETE cascade ON UPDATE no action;