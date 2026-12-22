# Generator 2.0 (recommended)
JEE question in → solved twice → up to 10 reel patterns to choose from → finished Hinglish reel and a follower-focused Instagram caption. The voice is free and runs on the server.

1 Teacher · 2 Notebook · 3 Chat · 4 Cinematic · 5 Quiz Show · 6 Cinematic AI · 7 Story · 8 Galti Pakdo · 9 Formula Lab · 10 Exam Hall

Formula Lab is left out when a question has nothing to vary (matching, naming).

- **Dashboard:** JEE Mains → Generator 2.0 (`apps/web/src/app/(app)/jee/new`). The worker runs `apps/worker/src/gen2.ts`; the AI prompt is `packages/ai/src/jee-gen2.ts` + `RULES.md`.
- **Command line:** `./setup.sh` once, then `.venv/bin/python generator.py patterns bernoulli-valve` and `.venv/bin/python generator.py make bernoulli-valve 5`. Results go to `out/`.
- **Voices:** 15 Hinglish voices and 4 English ones, a different one for each reel. The dashboard takes the one that was used longest ago; the command line picks by question, or use `--voice kavya`.
- **All in English:** "Make it in English" in the dashboard, or `--english` with a `reel.en.json`: voice, captions, titles and Instagram caption.
- **Change it:** patterns, voices and the follow line are in `generator.json`; writing rules in `RULES.md`; layouts in `engine/formats.js`, `engine/formats2.js` and `engine/stage.html`.

A new concept is stopped if the animation crashes, covers text or runs into the captions, if text does not fit, or if it is over two minutes. Otherwise the concept decides the length: about 30 seconds for an easy one, 60 to 90 for a hard one.
