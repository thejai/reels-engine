"""Voice + timing for the projectile reels. Usage: proj_audio.py <reel dir with script.json>
Writes audio.wav and timeline.json (line times and 3D event times) next to the script.
Sounds and music come from Generator 2.0; scripts without a voiceId use its earlier free voice."""
import json, math, pathlib, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np

GEN2 = pathlib.Path(__file__).resolve().parents[2] / "generator2" / "engine"
sys.path.insert(0, str(GEN2))
import voice as V  # noqa: E402

SR, FPS = V.SR, 30
T30, T60 = 2 * 20 * math.sin(math.radians(30)) / 10, 2 * 20 * math.sin(math.radians(60)) / 10  # 2.0 s, 3.46 s
GAP = 0.2  # silence between lines: tight, no dead air


def main(d: pathlib.Path):
    sc = json.loads((d / "script.json").read_text())
    voice, speed = sc["voice"], sc.get("speed", 1.1)
    if sc.get("voiceId"):
        # ElevenLabs lines, voiced through the site (vo/<i>.mp3): decode, trim the silence, even loudness
        import subprocess
        clips = []
        for i in range(len(sc["lines"])):
            raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(d / "vo" / f"{i}.mp3"), "-af", f"atempo={sc.get('tempo', 1.1)}", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
            x = np.frombuffer(raw, np.float32).astype(np.float64)
            loud = np.where(np.abs(x) > 0.015)[0]
            x = x[max(0, loud[0] - 480): loud[-1] + 1600]
            x = x / np.sqrt(np.mean(x[np.abs(x) > 0.02] ** 2)) * 0.17
            clips.append(x)
    else:
        import localvoice as L  # the earlier free voice: packages/generator2/setup.sh --local-voice
        tuned = L.VOICES[voice].get("tuned")
        L.CACHE.mkdir(parents=True, exist_ok=True)
        L.make_bank()
        with ProcessPoolExecutor(4) as ex:
            clips = list(ex.map(L.speak, [(l["say"], voice, speed) for l in sc["lines"]]))
        clips = [L.polish(x) if tuned else x for x in clips]

    t, ev, lines, placed, fx = 0.15, {}, [], [], []

    def mark(name, at):
        ev[name] = round(at, 3)
        if name in ("launch", "relaunch"):
            ev["landA" if name == "launch" else "relandA"] = round(at + T30, 3)
            ev["landB" if name == "launch" else "relandB"] = round(at + T60, 3)
            fx.extend([(at, "boom"), (at + 0.04, "whoosh"), (at + T30, "pop"), (at + T60, "slam")])
        elif name == "launchA":
            ev["landA"] = round(at + T30, 3); fx.extend([(at, "boom"), (at + 0.04, "whoosh"), (at + T30, "slam")])
        elif name == "launchB":
            ev["landB"] = round(at + T60, 3); fx.extend([(at, "boom"), (at + 0.04, "whoosh"), (at + T60, "slam")])
        elif name == "answer": fx.append((at, "ding"))
        elif name.startswith("stamp"): fx.append((at, "slam"))
        elif name in ("question", "pillars", "pillarA", "pillarB", "arrows", "formula"): fx.append((at, "whoosh"))
        elif name == "answer80": fx.append((at, "ding"))
        elif name == "cta": fx.append((at, "pop"))
        elif name == "count": fx.extend([(at + k * 0.42, "tick") for k in range(3)])
        elif name.startswith("timer"):
            n = int(name[5:] or 5); fx.extend([(at + k, "tick") for k in range(n)] + [(at + n, "ding")])
        elif name == "guess": fx.extend([(at + k * 0.5, "tick") for k in range(6)])

    for l, x in zip(sc["lines"], clips):
        if l.get("after") and l["after"] in ev:
            t = max(t, ev[l["after"]] + 0.1)
        dur = len(x) / SR
        start, end = t, t + dur
        placed.append((start, x))
        for name, edge, off in l.get("ev", []):
            mark(name, (start if edge == "start" else end) + off)
        lines.append({"start": round(start, 3), "end": round(end, 3), "cap": l["cap"]})
        t = end + GAP + l.get("hold", 0)
    total = t + 0.5
    n = int(total * SR)
    vo, eff = np.zeros(n), np.zeros(n + SR * 2)
    for at, x in placed:
        i = int(at * SR); vo[i:i + len(x)] += x[: n - i]
    for at, k in fx:
        e = V.SFX[k](); i = int(at * SR)
        if 0 <= i < n: eff[i:i + len(e)] += e * 1.3
    talk = np.clip(V.smooth(np.abs(vo), 7200) / 0.035, 0, 1)
    bed = V.music(n, sc.get("music", "epic")) * 0.13
    low = V.eq(bed, [(20, 0), (900, 0), (1800, -9), (5000, -9), (9000, -4)])
    bed = (bed * (1 - talk) + low * talk) * (1 - 0.6 * talk)
    mix = vo + eff[:n] * (1 - 0.45 * talk) + bed
    a = np.abs(mix); mix = np.where(a > 0.7, np.sign(mix) * (0.7 + 0.28 * np.tanh((a - 0.7) / 0.28)), mix)
    import wave
    with wave.open(str(d / "audio.wav"), "wb") as w:
        w.setparams((1, 2, SR, 0, "NONE", "")); w.writeframes((mix * 31000).astype("<i2").tobytes())
    frames = int(math.ceil(total * FPS))
    (d / "timeline.json").write_text(json.dumps({"id": d.name, "fps": FPS, "frames": frames, "total": round(total, 2), "lines": lines, "ev": ev}, ensure_ascii=False, indent=1))
    print(f"{d.name}: {len(lines)} lines, {total:.1f}s, events {sorted(ev)}")


if __name__ == "__main__":
    for p in sys.argv[1:]:
        main(pathlib.Path(p))
