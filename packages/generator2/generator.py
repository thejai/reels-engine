"""Generator 2.0. <concept> is a folder with reel.json + visuals.js, or a name inside examples/.
  generator.py patterns <concept>          check the answer, then draw every pattern that fits it, to choose from
  generator.py make <concept> <number | name> [--voice name] [--english]  render the chosen pattern + its Instagram caption
--english uses <concept>/reel.en.json, the same reel with every word in English, and an English voice.
"make" records with ElevenLabs and needs ELEVENLABS_API_KEY. --voice (and --student, for the Chat pattern) takes a name from
generator.json or any ElevenLabs voice id. Without it the voice is picked from the question, so different reels sound different."""
import copy, hashlib, json, os, pathlib, re, shutil, subprocess, sys
ROOT = pathlib.Path(__file__).resolve().parent
CFG = json.loads((ROOT / "generator.json").read_text())
PATTERNS = {p["id"]: p for p in CFG["patterns"]}

ENGLISH = "--english" in sys.argv
if ENGLISH: CFG["cta"].update(CFG["english"]["cta"])

KEY = os.environ.pop("ELEVENLABS_API_KEY", None)   # only the voice step gets the key, never the browser that runs AI-written drawings

def stop(msg): sys.exit("STOP: " + msg)

def load(slug):
    d = pathlib.Path(slug).resolve() if "/" in slug else ROOT / "examples" / slug
    if not (d / "reel.json").exists(): stop(f"no reel called {slug}")
    if ENGLISH and not (d / "reel.en.json").exists(): stop(f"{slug} has no English version: write reel.en.json first")
    reel = json.loads((d / ("reel.en.json" if ENGLISH else "reel.json")).read_text())
    if ENGLISH: reel["lang"] = "en"
    if (d / "check.py").exists():   # hand-made concepts prove their answer here; the app solves twice with AI instead
        r = subprocess.run([sys.executable, str(d / "check.py")], capture_output=True, text=True)
        got = (r.stdout.strip().splitlines() or [""])[-1]
        if r.returncode or got != reel["question"]["answer"]:
            stop(f"answer check failed: reel says {reel['question']['answer']}, check.py computed '{got}'\n{r.stderr[-600:]}")
        print("answer check:", got, "matches")
    missing = [k for k in ("topic", "key_idea", "common_mistake") if not reel.get("analysis", {}).get(k)] + \
              [k for k in ("hook", "value", "question", "follow", "hashtags") if not reel.get("post", {}).get(k)]
    if missing: stop("reel.json is missing " + ", ".join(missing))
    if len(reel["post"]["hook"]) > 90: stop("post.hook is over 90 characters: Instagram hides the rest behind 'more'")
    if reel.get("recommend", {}).get("pattern") not in PATTERNS: stop("recommend.pattern must be one of " + ", ".join(PATTERNS))
    return d, reel, (d / "out" if "/" in slug else ROOT / "out" / slug)

def named(flag):
    if flag not in sys.argv: return None
    v = (sys.argv[sys.argv.index(flag) + 1:] or [""])[0]
    known = next((x for x in CFG["voices"] if v.lower() in (x["name"].lower(), x["id"].lower())), None)
    if known: return known
    return {"id": v, "name": v} if re.fullmatch("[A-Za-z0-9]{15,40}", v) else stop(f"no voice '{v}': use an ElevenLabs voice id or " + ", ".join(x["name"] for x in CFG["voices"]))

def voices(want):
    """Voices of this language, and of this gender if there are any."""
    pool = [v for v in CFG["voices"] if (v["lang"] == "en") == ENGLISH]
    return [v for v in pool if want == "any" or v["gender"] == want] or pool

def pick_voice(base, pid):
    pool = voices(PATTERNS[pid]["voices"])
    return named("--voice") or pool[seed(base["question"]["text"] + pid) % len(pool)]

HINDI = ("शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस "
         "तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास").split()

ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
def words(n):
    if n < 20: return ONES[n]
    if n < 100: return "twenty thirty forty fifty sixty seventy eighty ninety".split()[n // 10 - 2] + (" " + ONES[n % 10] if n % 10 else "")
    return ONES[n // 100] + " hundred" + (" " + words(n % 100) if n % 100 else "")

def day_scene(s):
    """The first thing in a daily series: "Day 7 of cracking the *hardest* question of JEE Mains", spoken, shown and captioned the same way."""
    n, line = s["day"], s["line"].strip(); plain = line.replace("*", ""); crack = plain.lower().startswith("cracking ")
    full = f"Day {n} of {plain}"; w = full.split(); parts = [full]
    if len(full) > 54:   # two captions, broken near the middle
        k = min(range(1, len(w)), key=lambda i: abs(len(" ".join(w[:i])) - len(full) / 2)); parts = [" ".join(w[:k]), " ".join(w[k:])]
    lines = [{"say": p.replace(f"Day {n} ", f"Day {words(n)} ", 1) if i == 0 else p, "cap": p, "pause": .05} for i, p in enumerate(parts)]
    for l in lines[:-1]: l["say"] += "\u200b"; l["pause"] = 0
    lines[0]["sfx"] = "boom"; lines[-1].update(pause=.45, say=lines[-1]["say"] + "!", cap=lines[-1]["cap"] + " 🔥")
    return {"type": "hook", "title": f"*Day {n}*" + (" of cracking" if crack else ""), "mood": "wow", "crop": [440, 1330], "lines": lines, "visual": {"name": "day", "n": n, "line": line[9:] if crack else line}}

def asked_scene(a):
    """The opening: how often this type of question came in JEE Main. The app counts it in real papers; it is never written by AI."""
    years = {}
    for y in a["years"]: years[y] = years.get(y, 0) + 1
    n = len(a["years"]); last = max(years); big = n > 50; shown = "50+" if big else str(n)
    if ENGLISH:
        when = f"in JEE Main {last}" if n == 1 else f"{'more than 50' if big else n} times in JEE Main"
        say = f"This type of question was asked {when}!"; cap = say.replace("more than 50", "50+") + " 🔥"
        title, unit = "Asked in *JEE Main*", "JEE MAIN" if n == 1 else "TIMES"
    else:
        when = f"दो हज़ार {HINDI[last % 100]} में" if n == 1 else f"{'पचास से ज़्यादा' if big else HINDI[n]} बार"
        say = f"इस टाइप का सवाल जेईई मेन में, {when} आ चुका है!" if n > 1 else f"इस टाइप का सवाल जेईई मेन, {when} आ चुका है!"
        cap = f"Is type ka sawaal JEE Main {last} mein aa chuka hai! 🔥" if n == 1 else f"Is type ka sawaal JEE Main mein {shown} baar aa chuka hai! 🔥"
        title, unit = ("*JEE Main* ka sawaal!", "MEIN AAYA THA") if n == 1 else ("*JEE Main* mein kitni baar?", "BAAR AAYA")
    return {"type": "hook", "title": title, "mood": "wow", "crop": [440, 1330], "lines": [{"say": say, "cap": cap, "sfx": "boom", "pause": .7}],
            "visual": {"name": "asked", "n": last if n == 1 else min(n, 50), "plus": big, "unit": unit, "years": sorted(years.items())[-12:] if n > 1 else [], "from": f"{a['papers']} papers, {a['from']}-{a['to']}"}}

def seed(text): return int(hashlib.sha1(text.encode()).hexdigest(), 16)

def fits(base, pid): return not PATTERNS[pid].get("needs") or bool(base.get(PATTERNS[pid]["needs"]))

def build(d, base, pid, out):
    """One concept file -> the version for this pattern, in <out>/<pattern>/"""
    p, r = PATTERNS[pid], copy.deepcopy(base)
    r.update(format=pid, voice=pick_voice(base, pid)["id"], speed=p["speed"]); r["theme"] = p.get("theme", r["theme"])
    if pid == "chat":
        r["chat"] = {"name": CFG["english"]["labels"]["JEE wali Didi"] if ENGLISH else "JEE wali Didi", "sub": "online"}
        for s in r["scenes"]:
            s.setdefault("crop", [440, 1330])
            if s["type"] == "hook": s["lines"][-1].update(by="student")   # the viewer's doubt
    over = r.pop("patterns", {}).get(pid, {})
    for i, change in over.pop("scenes", {}).items(): r["scenes"][int(i)].update(change)
    r.update(over)
    lab, wrong, types = r.pop("lab", None), r.pop("mistake", None), [s["type"] for s in r["scenes"]]
    last = lambda t: len(types) - types[::-1].index(t)
    if pid == "formula":     # an extra scene: turn the value, watch the result
        r["scenes"].insert(last("concept"), {"type": "concept", "title": lab.pop("title"), "lines": lab.pop("lines"), "visual": {**lab, "name": "lab"}, "special": True})
    if pid == "mistake":     # an extra scene: the solution most students write, and where it breaks
        r["scenes"].insert(last("question"), {"type": "board", "title": wrong["title"], "lines": wrong["lines"], "steps": wrong["steps"], "wrongAt": wrong["wrongStep"], "special": True})
    asked = r.pop("asked", None)
    if asked and asked["years"]: r["scenes"].insert(0, asked_scene(asked))
    series = r.pop("series", None)
    if series: r["scenes"].insert(0, day_scene(series))
    old = r.pop("classic", None)   # script of the 3D generator: its speed and short breaths, and a countdown after the question
    if old:
        r.update(speed=old["speed"], tight=True)
        [s for s in r["scenes"] if s["type"] == "question"][-1]["timer"] = old["timer"]
        for l in (l for s in r["scenes"] for l in s["lines"]): l.pop("pause", None) if not l["say"].endswith("\u200b") else None; l["say"] = re.sub(r"\bJEE\b", "जे ई ई", l["say"])
    student = (named("--student") or voices("male")[0])["id"]
    for l in (l for s in r["scenes"] for l in s["lines"]):
        l.pop("voice", None)
        if l.get("by") == "student": l["voice"] = student
    c = r["cta"] = closing(r.get("cta", {}))   # the closing call to action, spoken and full screen
    more = c.get("more") or []   # further calls, one line each: the bio link, following the page
    r["scenes"][-1]["lines"].append({"say": c["say"], "cap": c["cap"], "sfx": "whoosh", "pause": .25 if more else 1.1, "end": True})
    for k, l in enumerate(more): r["scenes"][-1]["lines"].append({"say": l["say"], "cap": l["cap"], "pause": 1.1 if k == len(more) - 1 else .25, **({"sfx": "pop"} if l.get("show") == "bio" else {})})
    o = out / pid; shutil.rmtree(o, ignore_errors=True); o.mkdir(parents=True)
    for f in d.iterdir():
        if f.is_file() and f.name not in ("reel.json", "reel.en.json", "check.py"): shutil.copy(f, o)
    if ENGLISH: r["labels"] = {**CFG["english"]["labels"], **base.get("labels", {})}
    (o / "reel.json").write_text(json.dumps(r, ensure_ascii=False, indent=1))
    return o

def run(*cmd, env=None):
    if subprocess.run([str(c) for c in cmd], env=env).returncode: sys.exit(1)

def closing(own):   # a reel's own call to action never gets the default further lines
    return {**CFG["cta"], **({"more": []} if own else {}), **own}

def caption(reel):
    q, c = reel["post"], closing(reel.get("cta", {}))
    ask = (f'💬 Comment "{c["keyword"]}": {c["offer"]}\n' if c["keyword"] and c["offer"] else "") + "".join(f"🔗 {l['offer']}: link in bio\n" for l in c.get("more") or [] if l.get("show") == "bio" and l.get("offer")) + c["handle"]
    s = reel.get("series"); first = [f"Day {s['day']} of {s['line'].replace('*', '')} 🔥"] if s else []
    return "\n\n".join(first + [q["hook"], q["value"], q["question"], q["follow"], ask, q["hashtags"]]) + "\n"

def main():
    if len(sys.argv) < 3 or sys.argv[1] not in ("patterns", "make"): sys.exit(__doc__)
    d, reel, out = load(sys.argv[2])
    if sys.argv[1] == "patterns":
        only = sys.argv[sys.argv.index("--only") + 1] if "--only" in sys.argv else None
        for f in out.glob("preview-*.jpg"): f.unlink()
        dirs = [build(d, reel, p, out) for p in PATTERNS if fits(reel, p) and only in (None, p)]
        for o in dirs: run(sys.executable, ROOT / "engine/voice.py", o, o, "--estimate")
        secs = json.loads((dirs[0] / "timeline.json").read_text())["frames"] / 30
        if secs > 130: sys.exit(f"LAYOUT PROBLEMS:\n- the reel would be about {secs:.0f} s, nobody watches that long: keep one idea and stay under 100 s")   # otherwise the concept decides the length
        run("node", ROOT / "engine/sheet.js", ROOT / "generator.json", dirs[0] / "reel.json", out / "patterns.jpg", *dirs)
        return
    c = sys.argv[3] if len(sys.argv) > 3 else stop("choose a pattern: a number or " + ", ".join(PATTERNS))
    pid = list(PATTERNS)[int(c) - 1] if c.isdigit() and 1 <= int(c) <= len(PATTERNS) else c.lower()
    if pid not in PATTERNS: stop(f"no pattern '{c}'")
    if not fits(reel, pid): stop(f"{pid} needs \"{PATTERNS[pid]['needs']}\" in reel.json")
    o = build(d, reel, pid, out)
    run(sys.executable, ROOT / "engine/voice.py", o, o, env={**os.environ, **({"ELEVENLABS_API_KEY": KEY} if KEY else {})}); run("node", ROOT / "engine/render.js", o, o, *sys.argv[4:])
    if "--stills" in sys.argv: return
    mp4 = o.parent / f"{d.name}-{pid}.mp4"; (o / f"{pid}.mp4").replace(mp4)
    (o.parent / "caption.txt").write_text(caption(reel)); print("voice:  ", json.loads((o / "reel.json").read_text())["voice"]); print("reel:   ", mp4); print("caption:", o.parent / "caption.txt")

main()
