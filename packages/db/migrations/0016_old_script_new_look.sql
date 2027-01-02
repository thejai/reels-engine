ALTER TABLE "autopilot" ALTER COLUMN "style" SET DEFAULT 'classic';
--> statement-breakpoint
UPDATE "autopilot" SET "style" = 'classic' WHERE "style" = 'mix';
