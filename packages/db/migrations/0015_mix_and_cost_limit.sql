ALTER TABLE "autopilot" ADD COLUMN IF NOT EXISTS "style" text DEFAULT 'mix' NOT NULL;
--> statement-breakpoint
ALTER TABLE "autopilot" ADD COLUMN IF NOT EXISTS "max_cost_inr" integer DEFAULT 30 NOT NULL;
