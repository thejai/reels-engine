# What wins followers
- Hook: a surprising, true result or a question about everyday life, clear within 2 seconds. Leave it open until the concept scene.
- One idea per reel. The viewer should be able to retell the concept in one sentence (`analysis.key_idea`).
- End with an easy follow-up question whose answer needs this concept. After it comes the closing call to action (`cta`), on its own full-screen card.
- `post.hook` (max 90 characters, shown before "more"), `post.value` (the takeaway), `post.question`, `post.follow` (a reason to follow), `post.hashtags` (4 to 6, one string).
- Never invent statistics, results, exam years or "asked in JEE 20XX". You may name the exam only if the question comes with its source.

# Script
- At most 50 seconds, including about 4 for the closing call to action: 12 to 15 spoken lines, each under about 14 words (the closing question may be a little longer and ends by asking for a comment). Friendly "tum" tone.
- `say` is what the Hindi voice reads: Devanagari only, English words transliterated, every symbol and number spelled out ("वी स्क्वेयर", "रूट टू"). No Latin letters, digits or symbols in `say`.
- The voice changes from reel to reel and can be a man or a woman: outside the Chat pattern never use first-person forms that show gender ("बताता हूँ", "रुकती हूँ"); say "देखो", "चलो", "हम" forms instead.
- `cap` is the same line in Roman Hinglish, at most about 55 characters and one emoji. Keep symbols in the correct case (m is not M). No Devanagari.
- Intro is about 3 seconds: title "Aaj ka concept: *Topic*" and one catchy line. Vary that line from reel to reel.

# reel.json
- `analysis` {topic, key_idea, common_mistake, solution}: `solution` is the full worked solution in short plain-text English steps, ending with the answer.
- `recommend` {pattern, why}: the best pattern for this question. teacher: explaining an idea. notebook: a derivation. chat: a common doubt. cinema: a spectacular visual. quiz: facts, matching, quick calculation. `why` completes "Recommended: Notebook, ...".
- `cta` {headline, say, cap, offer}: the last thing viewers see. `headline`: why to follow this page, fitting this topic, at most 45 characters. `say`: one line of at most 11 words that asks to follow and then says the page's own call to action, if one is given. `offer`: what a comment with the keyword brings, at most 28 characters; leave it out if no keyword is given. Promise only what the given call to action promises.
- `post`, `theme`, `question` {text, options, answer, optionSize?, optionCols?}, `scenes`, optional `patterns`.
- `theme`: stadium (motion, forces), circuit (electricity, magnetism), ocean (waves, fluids), optics, furnace (heat), space (gravitation, modern physics), lab (chemistry), graphpaper (maths), board.
- `question.text`: the real question, shortened only without changing its meaning, at most about 260 characters. `options`: exactly the 4 given options and `answer` "A" to "D"; if the question has no options use `"options": []` and `answer` as the value with its unit, plain or LaTeX in `$...$` (it is shown as "Answer = value"). Never invent options.
- `optionCols: 1` for long options; `optionSize` (px, default 60) for wide ones. Match-the-list: `<table class="match">`, one `<tr>` per row with two `<td>`.
- Scene: `type`, `title`, `lines` [{say, cap, sfx?, pause?}], `mood` (happy, think, wow), `visual` {name, ...your own options}. `sfx`: whoosh, pop, ding, boom, tick. `pause`: seconds of silence after the line.
- All these scene types, in this order: intro, hook, concept, question, board (one or two), answer, cta. The last question line has `"pause": 1.0` so viewers can think.
- `$latex$` and `*highlight*` work in titles, question, options, step text and tip, but not in `cap`: use Unicode there (v², √, θ).
- Board `steps` [{tex or text, at, write, hl?}], at most 4 per board, short enough for one line. `tex` is LaTeX without `$`; `text` may contain `$...$`; `write` is the writing time in seconds. `at` is the index of the spoken line that writes it. `hl` marks the result. `answer` has a `tip` (one memorable line).
- Titles wrap by themselves, at most two lines: up to about 34 characters; question, board and answer titles one line.
- `patterns.chat.scenes`: a real dialogue for the Chat pattern, keyed by scene index ("0", "1", ...), as `{"0": {"visual": null, "lines": [...]}, "1": {"lines": [...]}}`: override every scene, each with full replacement `lines`. The student's lines have `"by": "student", "voice": "boy"` and ask the viewer's real doubts; the senior ("Didi", female, "रुकती हूँ" forms) answers; her lines need no `by` or `voice`. Keep the same number of lines in every scene, because steps and drawings are timed by line index.

# Animation (visuals.js)
- Plain JavaScript for a 1080 x 1920 canvas: `VISUALS.name = (g, s, o) => { ... }`, called for every frame. `s.t` seconds into the scene, `s.dur` its length, `s.since(i)` seconds since spoken line i began (negative before, -Infinity if there is no such line), `s.lines[i].start` and `.end` in seconds, `o` the scene's `visual` object.
- Show one real-life scene that makes the concept visible, drawn from the real equations: correct proportions, directions and timing. Something moves all the time, and the key change happens when the voice says it.
- Big, simple, bold shapes. Few labels, 45 px or larger, never overlapping each other or a shape.
- intro, hook, concept and cta: fill x 60 to 1020, y 520 to 1320 (nothing important above 520: the title and the picture frame of some patterns are there), with the main object at least 500 px wide.
- question, board and answer: text covers the scene from y 215 down. Draw only a slim strip at y 1150 to 1310, or give those scenes no `visual`. There is no room for it beside a question over about 170 characters, one-column options, or a board with 4 steps or tall fractions: use no `visual` there.
- Nothing below y 1330. Lines and labels only in colours from `C` (chalk, gold, coral, sky, green; `ink` for text on a coloured shape; `bg`), because Notebook uses light paper. A fixed hex colour is fine only for a filled real object, such as water. In the stadium theme the ground is y 1314.
- Use only `s` for time: no Math.random, clocks, DOM, network, imports or images. Do not redeclare C, D, clamp, ease, pop, lerp, VISUALS, THEMES, g.
- The built-in `graph` visual (no code needed) suits many maths questions.
