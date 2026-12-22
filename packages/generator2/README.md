# Generator 2.0 (recommended)
JEE question in → solved twice → 5 reel patterns to choose from → finished Hinglish reel and a follower-focused Instagram caption. The voice is free and runs on the server.

1 Teacher · 2 Notebook · 3 Chat · 4 Cinematic · 5 Quiz Show

- **Dashboard:** JEE Mains → Generator 2.0 (`apps/web/src/app/(app)/jee/new`). The worker runs `apps/worker/src/gen2.ts`; the AI prompt is `packages/ai/src/jee-gen2.ts` + `RULES.md`.
- **Command line:** `./setup.sh` once, then `.venv/bin/python generator.py patterns bernoulli-valve` and `.venv/bin/python generator.py make bernoulli-valve 5`. Results go to `out/`.
- **Voices:** 11 Hindi voices, a different one for each reel. The dashboard takes the one that was used longest ago; the command line picks by question, or use `--voice kavya`.
- **Change it:** patterns, voices and the follow line are in `generator.json`; writing rules in `RULES.md`; layouts in `engine/formats.js` and `engine/stage.html`.

A new concept is stopped if the animation crashes, covers text or runs into the captions, if text does not fit, or if it is far too long. Final reels are kept to about 50 seconds.
