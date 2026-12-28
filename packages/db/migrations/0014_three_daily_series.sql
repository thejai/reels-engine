ALTER TABLE "jee_series" ADD COLUMN IF NOT EXISTS "autopilot" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "jee_series" ADD COLUMN IF NOT EXISTS "pick" text DEFAULT 'hardest' NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "jee_series_before_0014" AS TABLE "jee_series";
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "jee_episodes_before_0014" AS TABLE "jee_episodes";
--> statement-breakpoint
DELETE FROM "jee_series";
--> statement-breakpoint
INSERT INTO "jee_series" ("name", "brief", "idea", "subject", "min_difficulty", "total_days", "start_date", "active", "color", "autopilot", "pick", "created_at") VALUES
('Hardest question', 'One of the hardest JEE Main questions every day, fully explained.',
 '{"title":"Hardest question of JEE Mains","dayLine":"cracking the *hardest* question of JEE Mains","angle":"Show where most students get stuck on this hard question, and the one idea that opens it up.","dayCounter":true,"hashtags":["#JEEMains","#JEE2027","#IITJEE"]}',
 'all', 8, 100, (now() AT TIME ZONE 'Asia/Kolkata')::date, true, '#ef4444', true, 'hardest', now()),
('Most upcoming question', 'Every day a question of the types that keep coming in JEE Main.',
 '{"title":"Most upcoming question of JEE Mains","dayLine":"cracking the *most upcoming* question of JEE Mains","angle":"Teach how to recognise this type of question in the paper and solve any version of it. Never promise that it will come.","dayCounter":true,"hashtags":["#JEEMains","#JEE2027","#IITJEE"]}',
 'all', 5, 100, (now() AT TIME ZONE 'Asia/Kolkata')::date, true, '#f59e0b', true, 'expected', now() + interval '1 second'),
('Most important question', 'Every day a doable question from a chapter with many marks, to score more.',
 '{"title":"Score more in JEE Mains","dayLine":"cracking the *most important* question that helps you score more","angle":"Teach the clean, quick method that makes these marks safe, and the slip that loses them.","dayCounter":true,"hashtags":["#JEEMains","#JEE2027","#IITJEE"]}',
 'all', 5, 100, (now() AT TIME ZONE 'Asia/Kolkata')::date, true, '#10b981', true, 'scoring', now() + interval '2 seconds');
--> statement-breakpoint
INSERT INTO "autopilot" ("id", "per_day") VALUES (1, 3) ON CONFLICT ("id") DO UPDATE SET "per_day" = 3;
