# Generator 2.0 (recommended)
JEE question in → solved twice → up to 10 reel patterns to choose from → finished Hinglish reel and a follower-focused Instagram caption. The voice is ElevenLabs.

1 Teacher · 2 Notebook · 3 Chat · 4 Cinematic · 5 Quiz Show · 6 Cinematic AI · 7 Story · 8 Galti Pakdo · 9 Formula Lab · 10 Exam Hall

Formula Lab is left out when a question has nothing to vary (matching, naming).

- **Dashboard:** JEE Mains → Generator 2.0 (`apps/web/src/app/(app)/jee/new`). The worker runs `apps/worker/src/gen2.ts`; the AI prompt is `packages/ai/src/jee-gen2.ts` + `RULES.md`.
- **Cost limit:** a JEE reel never costs more than the limit in the autopilot settings (30 rupees at first; Claude, voice and rendering, earlier tries of the same reel included; `apps/worker/src/budget.ts`). Below 90 rupees Claude Sonnet writes, corrections are small edits instead of a new concept, autopilot reels are written for one pattern only, and the voice is ElevenLabs Multilingual when it fits, else Flash (half the price). A step that would go over is not started. Rates: `ELEVENLABS_USD_PER_1K`, `USD_INR`.
- **Mix:** autopilot reels alternate between Generator 2.0 and the 3D generator. 3D only gets questions whose official answer an independent solve confirmed.
- **Three daily series** (migration 0014 replaces the earlier series; copies stay in `jee_series_before_0014` and `jee_episodes_before_0014`, the reels stay). Each opens with "Day N of cracking ...", spoken, shown and first in the caption; the builder adds it (`day_scene`), so the number is always right. The line can be edited on the series page.
  - `hardest`: the hardest unused question.
  - `expected`: the concepts that came most often in the past papers, recent years counting more. It is not a prediction.
  - `scoring`: difficulty 3 to 7, from the chapters with the most questions.
- **Daily autopilot:** JEE Mains → Daily autopilot. Every day it makes the next day of each daily series, plus single reels if "Reels a day" is higher than the number of series, and chooses the pattern and voice itself. You approve a reel (the caption can be edited), and the approved reels go to Instagram at the fixed times, oldest day first and within a day series 1, 2, 3 (Day 2 never before Day 1). Without an approval nothing is posted. If the two solves disagree, the reel is skipped and another question is taken. It stops making new reels while two days' worth are still waiting. Code: `apps/worker/src/autopilot.ts` (making, posting), `apps/worker/src/instagram.ts` (Meta API), tables `autopilot` and `post_queue`.
- **Command line:** `./setup.sh` once, then `.venv/bin/python generator.py patterns bernoulli-valve` and `.venv/bin/python generator.py make bernoulli-valve 5`. Results go to `out/`.
- **Voices:** ElevenLabs, with the key saved in Settings (command line: `ELEVENLABS_API_KEY`). A different voice for each reel: the ones in `generator.json` plus the Hindi and English narrators in the connected account, the one used longest ago first. The command line picks by question, or use `--voice monika` or any ElevenLabs voice id. A reel is about 600 to 1,500 characters. Without credits the reel waits and restarts by itself.
- **All in English:** "Make it in English" in the dashboard, or `--english` with a `reel.en.json`: voice, captions, titles and Instagram caption.
- **Opens with how often it was asked:** "Is type ka sawaal JEE Main mein 7 baar aa chuka hai!" with the years. The app counts it in the papers of the question bank (`apps/worker/src/asked.ts`) and passes it as `"asked": {"years": [2019, 2021], "papers": 84, "from": 2016, "to": 2026}` in `reel.json`, one year per question found. Without `asked`, or with no years, the reel starts with its intro. Never fill it in by guessing.
- **Change it:** patterns, voices and the follow line are in `generator.json`; writing rules in `RULES.md`; layouts in `engine/formats.js`, `engine/formats2.js` and `engine/stage.html`.

A new concept is stopped if the animation crashes, covers text or runs into the captions, if text does not fit, or if it is over two minutes. Otherwise the concept decides the length: about 30 seconds for an easy one, 60 to 90 for a hard one.
