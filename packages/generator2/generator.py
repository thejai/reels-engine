"""Generator 2.0. <concept> is a folder with reel.json + visuals.js, or a name inside examples/.
  generator.py patterns <concept>          check the answer, then draw every pattern that fits it, to choose from
  generator.py make <concept> <number | name> [--voice name] [--english]  render the chosen pattern + its Instagram caption
--english uses <concept>/reel.en.json, the same reel with every word in English, and an English voice.
Without --voice, the voice is picked from the question, so different reels sound different."""
import copy, hashlib, json, os, pathlib, shutil, subprocess, sys
ROOT = pathlib.Path(__file__).resolve().parent
CFG = json.loads((ROOT / "generator.json").read_text())
PATTERNS = {p["id"]: p for p in CFG["patterns"]}

ENGLISH = "--english" in sys.argv
if ENGLISH: CFG["cta"].update(CFG["english"]["cta"])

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

def pick_voice(base, pid):
    want = PATTERNS[pid]["voices"]; pool = [v["id"] for v in CFG["voices"] if want in ("any", v["gender"]) and (v.get("lang") == "en") == ENGLISH]
    if "--voice" in sys.argv:
        v = (sys.argv[sys.argv.index("--voice") + 1:] or [""])[0].lower()
        return v if v in pool else stop(f"{pid} needs one of these voices: " + ", ".join(pool))
    return pool[seed(base["question"]["text"] + pid) % len(pool)]

def seed(text): return int(hashlib.sha1(text.encode()).hexdigest(), 16)

def fits(base, pid): return not PATTERNS[pid].get("needs") or bool(base.get(PATTERNS[pid]["needs"]))

def build(d, base, pid, out):
    """One concept file -> the version for this pattern, in <out>/<pattern>/"""
    p, r = PATTERNS[pid], copy.deepcopy(base)
    r.update(format=pid, voice=pick_voice(base, pid), speed=p["speed"]); r["theme"] = p.get("theme", r["theme"])
    if pid == "chat":
        r["chat"] = {"name": CFG["english"]["labels"]["JEE wali Didi"] if ENGLISH else "JEE wali Didi", "sub": "online"}
        for s in r["scenes"]:
            s.setdefault("crop", [440, 1330])
            if s["type"] == "hook": s["lines"][-1].update(by="student", voice="boy")   # the viewer's doubt
    over = r.pop("patterns", {}).get(pid, {})
    for i, change in over.pop("scenes", {}).items(): r["scenes"][int(i)].update(change)
    r.update(over)
    lab, wrong, types = r.pop("lab", None), r.pop("mistake", None), [s["type"] for s in r["scenes"]]
    last = lambda t: len(types) - types[::-1].index(t)
    if pid == "formula":     # an extra scene: turn the value, watch the result
        r["scenes"].insert(last("concept"), {"type": "concept", "title": lab.pop("title"), "lines": lab.pop("lines"), "visual": {**lab, "name": "lab"}, "special": True})
    if pid == "mistake":     # an extra scene: the solution most students write, and where it breaks
        r["scenes"].insert(last("question"), {"type": "board", "title": wrong["title"], "lines": wrong["lines"], "steps": wrong["steps"], "wrongAt": wrong["wrongStep"], "special": True})
    student = CFG["students"][seed(r["question"]["text"]) % len(CFG["students"])]["id"]
    for s in r["scenes"]:
        for l in s["lines"]:
            if l.get("by") == "student" and not ENGLISH: l["voice"] = student
            elif l.get("by") == "student": l["voice"] = next(v["id"] for v in CFG["voices"] if v.get("lang") == "en" and v["gender"] == "male")
            else: l.pop("voice", None)
    c = r["cta"] = {**CFG["cta"], **r.get("cta", {})}   # the closing call to action, spoken and full screen
    r["scenes"][-1]["lines"].append({"say": c["say"], "cap": c["cap"], "sfx": "whoosh", "pause": 1.1, "end": True})
    o = out / pid; shutil.rmtree(o, ignore_errors=True); o.mkdir(parents=True)
    for f in d.iterdir():
        if f.is_file() and f.name not in ("reel.json", "reel.en.json", "check.py"): shutil.copy(f, o)
    if ENGLISH: r["labels"] = {**CFG["english"]["labels"], **base.get("labels", {})}
    (o / "reel.json").write_text(json.dumps(r, ensure_ascii=False, indent=1))
    return o

def run(*cmd):
    if subprocess.run([str(c) for c in cmd]).returncode: sys.exit(1)

def caption(reel):
    q, c = reel["post"], {**CFG["cta"], **reel.get("cta", {})}
    ask = (f'💬 Comment "{c["keyword"]}": {c["offer"]}\n' if c["keyword"] and c["offer"] else "") + c["handle"]
    return "\n\n".join([q["hook"], q["value"], q["question"], q["follow"], ask, q["hashtags"]]) + "\n"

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
    run(sys.executable, ROOT / "engine/voice.py", o, o); run("node", ROOT / "engine/render.js", o, o, *sys.argv[4:])
    if "--stills" in sys.argv: return
    mp4 = o.parent / f"{d.name}-{pid}.mp4"; (o / f"{pid}.mp4").replace(mp4)
    (o.parent / "caption.txt").write_text(caption(reel)); print("voice:  ", json.loads((o / "reel.json").read_text())["voice"]); print("reel:   ", mp4); print("caption:", o.parent / "caption.txt")

main()
