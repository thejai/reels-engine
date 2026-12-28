---
name: generator-2
description: Generator 2.0 (recommended). Turns a JEE Physics, Chemistry or Maths question (typed or a photo) into a solved concept, up to 10 reel patterns to choose from, then the finished Hinglish reel and a follower-focused Instagram caption. Use whenever the user gives a JEE question or asks for a JEE reel in chat.
---
# Generator 2.0 in chat
The same generator as the dashboard page JEE Mains > Generator 2.0. Work in `packages/generator2`. The voice is ElevenLabs: `make` needs `ELEVENLABS_API_KEY`. If `.venv` is missing, run `pnpm install` and `./setup.sh`. Finished concepts are in `examples/`. Follow `RULES.md` for everything you write.

1. **Solve.** If the question is unreadable or ambiguous, or the user's answer disagrees with yours, say so before going on.
2. **Write** `examples/<slug>/reel.json`, `visuals.js` and `check.py` (solves independently, compares all options, prints only the correct answer exactly as in reel.json).
3. **Show the patterns, then wait.** Run `.venv/bin/python generator.py patterns <slug>`, look at `out/<slug>/patterns.jpg` and `patterns-2.jpg`, fix problems, send them with the solution and your recommended pattern. Do not render before the user chooses, unless they already named one.
4. **Make it.** Run `.venv/bin/python generator.py make <slug> <1-10> --voice <name>` with a voice you did not use for the last reels (names in `generator.json`, or an ElevenLabs voice id; Teacher and Cinematic take a male one, Chat a female one) and send the mp4 and the text of `caption.txt`. For a reel all in English, write `reel.en.json` beside `reel.json` (same structure, every text in English, see `examples/bernoulli-valve`) and add `--english` to both commands.
