-- Analytics page: when the numbers were last read, and "Refresh now" asks the worker for new ones.
ALTER TABLE "autopilot" ADD COLUMN IF NOT EXISTS "insights_asked_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "autopilot" ADD COLUMN IF NOT EXISTS "insights_read_at" timestamp with time zone;
