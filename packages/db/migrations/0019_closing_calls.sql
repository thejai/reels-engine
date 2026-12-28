-- The closing call to action has several spoken lines, one on each line of the setting.
ALTER TABLE "jee_settings" ALTER COLUMN "cta" SET DEFAULT $cta$Comment में LINK लिखो, full mock papers भेजेंगे!
IIT Bombay के alumni का बनाया mock paper चाहिए, तो bio के link पर click करो!
रोज़ ऐसे सवालों के लिए follow कर लो!$cta$;--> statement-breakpoint
UPDATE "jee_settings" SET "cta" = CASE
  WHEN btrim("cta") IN ('', $cta$Comment LINK करो, पूरा mock paper भेजेंगे, या bio में link से download करो।$cta$) THEN $cta$Comment में LINK लिखो, full mock papers भेजेंगे!
IIT Bombay के alumni का बनाया mock paper चाहिए, तो bio के link पर click करो!
रोज़ ऐसे सवालों के लिए follow कर लो!$cta$
  -- a call written by the page itself stays, and the mock paper of the bio link comes after it
  ELSE rtrim("cta") || $cta$
IIT Bombay के alumni का बनाया mock paper चाहिए, तो bio के link पर click करो!$cta$ END
WHERE "cta" !~* 'iit bombay';--> statement-breakpoint
-- the hand-written Day 1 reels that are not made yet end with it too
UPDATE "videos" SET "script" = jsonb_set("script", '{reel,cta}', ("script"->'reel'->'cta') || $cta${"say": "कमेंट में लिंक लिखो, full mock papers भेजेंगे!", "cap": "Comment mein LINK likho, full mock papers bhejenge!", "offer": "Full mock papers bhejenge", "more": [{"show": "bio", "say": "और आई आई टी Bombay के alumni का बनाया mock paper चाहिए, तो bio के लिंक पे click करो!", "cap": "IIT Bombay alumni ka mock paper: bio ke link pe click karo!", "offer": "IIT Bombay alumni ka mock paper"}, {"show": "follow", "say": "और रोज़ ऐसे सवालों के लिए, फॉलो कर लो!", "cap": "Roz aise sawaalon ke liye follow kar lo!"}]}$cta$::jsonb)
WHERE "script_by" = 'Generator 2.0 · written by hand' AND "render_status" IN ('pending', 'failed') AND "script"->'reel' ? 'cta';
