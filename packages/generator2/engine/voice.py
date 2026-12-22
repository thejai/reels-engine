"""Hindi voice, sound effects and music. Usage: voice.py <reel dir> <out dir>
Writes out/audio.wav and out/timeline.json (every start time the renderer needs)."""
import hashlib, json, os, pathlib, sys, wave
from concurrent.futures import ProcessPoolExecutor
import numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from speech import clear

SR, FPS = 24000, 30
ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = ROOT / "out" / ".voice"
MODEL = ROOT / "models/kokoro-multi-lang-v1_0"
_cfg = json.loads((ROOT / "generator.json").read_text())
VOICES = {v["id"]: v for v in _cfg["voices"] + _cfg["students"]}   # each one is a mix of the model's own speakers
BANK = CACHE / ("voices-" + hashlib.sha1(json.dumps(list(VOICES.values())).encode()).hexdigest()[:10] + ".bin")
_tts = {}

def make_bank():
    """The model reads voices from a file with one block per speaker: write our mixes over the first blocks."""
    if BANK.exists(): return
    src = np.fromfile(MODEL / "voices.bin", np.float32).reshape(-1, 510 * 256); mixed = src.copy()
    for i, v in enumerate(VOICES.values()): mixed[i] = sum(src[int(k)] * w for k, w in v["mix"].items())
    tmp = BANK.with_suffix(f".{os.getpid()}"); mixed.tofile(tmp); tmp.replace(BANK)

def tts(lang):
    if lang not in _tts:
        import sherpa_onnx as s
        m = str(MODEL) + "/"
        _tts[lang] = s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(
            kokoro=s.OfflineTtsKokoroModelConfig(model=m + "model.onnx", voices=str(BANK),
                tokens=m + "tokens.txt", data_dir=m + "espeak-ng-data", lang=lang), num_threads=1)))
    return _tts[lang]

def speak(job):
    text, voice, speed = job; v = VOICES[voice]
    if v.get("tuned") and v.get("lang") != "en": text = clear(text)
    sid, pitch = list(VOICES).index(voice), VOICES[voice].get("pitch", 1)
    f = CACHE / (hashlib.sha1(repr((text, VOICES[voice], speed)).encode()).hexdigest() + ".npy")
    if f.exists():
        return np.load(f)
    r = tts("en-us" if v.get("lang") == "en" else "hi").generate(text, sid=sid, speed=speed / pitch)
    x = np.array(r.samples, dtype=np.float32)
    if r.sample_rate != SR or len(x) < SR * .2:
        raise SystemExit(f"Voice failed for: {text}")
    if pitch != 1:
        x = np.interp(np.arange(0, len(x) - 1, pitch), np.arange(len(x)), x).astype(np.float32)
    loud = np.where(np.abs(x) > .01)[0]                       # trim silence
    x = x[max(0, loud[0] - 480): loud[-1] + 1200]
    x = x / np.sqrt(np.mean(x[np.abs(x) > .02] ** 2)) * .16   # even loudness
    np.save(f, x)
    return x

def smooth(x, n): c = np.cumsum(np.pad(x.astype(np.float64), (n // 2 + 1, n - 1 - n // 2), mode="edge")); return np.maximum(c[n:] - c[:-n], 0) / n
def eq(x, points):
    """Change the tone: points are (frequency in Hz, gain in dB), joined smoothly."""
    n = len(x) + SR; f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1); hz, db = zip(*points)
    return np.fft.irfft(np.fft.rfft(x, n) * 10 ** (np.interp(np.log(f), np.log(hz), db) / 20), n)[:len(x)]
def polish(x):
    """For phone speakers: no rumble or boom, consonants forward, quiet word endings lifted."""
    x = eq(x, [(40, -40), (85, -3), (140, 0), (300, -2), (900, 0), (2500, 3), (4500, 3.5), (8000, 1.5), (12000, 0)])
    level = np.sqrt(smooth(x ** 2, SR // 25)) + 1e-6
    x = x * np.clip((.16 / level) ** .3, .75, 1.5) * np.clip(level / .012, 0, 1)
    return x / np.sqrt(np.mean(x[np.abs(x) > .02] ** 2)) * .17

def env(n, decay): return np.exp(-np.arange(n) / SR / decay)
def tone(f, d, decay): n = int(d * SR); return np.sin(2 * np.pi * f * np.arange(n) / SR) * env(n, decay)
def whoosh():
    n = int(.4 * SR); x = np.random.default_rng(1).normal(size=n)
    return np.convolve(x, np.ones(14) / 14, "same") * np.sin(np.linspace(0, np.pi, n)) ** 2 * .3
def pop():
    n = int(.12 * SR); f = np.linspace(420, 900, n)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, .03) * .2
def ding(): return (tone(1318, 1, .25) + .6 * tone(1976, 1, .2)) * .13
def boom(): return tone(62, .6, .14) * .5
def msg(): return np.concatenate([tone(880, .07, .03), tone(1320, .16, .04)]) * .12
def slam(): return (tone(48, .7, .2) + .3 * tone(96, .7, .1)) * .6
def scratch():
    n = int(.35 * SR); x = np.random.default_rng(3).normal(size=n); return (x - np.convolve(x, np.ones(5) / 5, "same")) * np.abs(np.sin(np.linspace(0, 9, n))) * .05
def tick(): return tone(1500, .05, .008) * .16
SFX = dict(whoosh=whoosh, pop=pop, ding=ding, boom=boom, tick=tick, msg=msg, slam=slam, scratch=scratch)

def music(n, style):
    if style == "lofi": return lofi(n)
    out = np.zeros(n + SR * 4)
    def put(at, x): i = int(at * SR); out[i:i + len(x)] += x[:max(0, len(out) - i)]
    T, b = n / SR, 0
    if style == "acoustic":            # gentle picked guitar, major key, no drums
        ch, step = [(261.6, 329.6, 392, 523.3), (196, 246.9, 293.7, 392), (220, 261.6, 329.6, 440), (174.6, 220, 261.6, 349.2)], .3
        while b * step < T:
            c = ch[b // 8 % 4]; f = c[(0, 2, 1, 3, 2, 1, 3, 2)[b % 8]]; put(b * step, (tone(f, 1.2, .3) + .35 * tone(2 * f, 1.2, .16) + .12 * tone(3 * f, 1.2, .08)) * .55); b += 1
    elif style == "epic":              # low drone, heartbeat drum, ticking
        t = np.arange(n) / SR
        out[:n] += sum(np.sin(2 * np.pi * f * t + 2 * np.sin(.4 * t)) for f in (55, 82.4, 110.4)) * .28 * (1 + .3 * np.sin(.8 * t))
        while b * .55 < T:
            if b % 4 in (0, 1): put(b * .55, tone(50, .6, .16) * 1.5)
            put(b * .55, tone(2100, .04, .008) * .18)
            if b % 8 == 0: put(b * .55, sum(tone(f, 3, 1.1) for f in ((220, 261.6, 329.6) if b % 16 else (174.6, 220, 261.6))) * .22)
            b += 1
    elif style == "funk":              # game show: bouncing bass, claps, brass stabs
        clap = np.random.default_rng(5).normal(size=int(.09 * SR)) * env(int(.09 * SR), .02) * .3
        while b * .25 < T:
            r = (98, 98, 130.8, 146.8)[b // 8 % 4]
            if b % 8 in (0, 3, 4, 6): put(b * .25, tone(r * (2 if b % 8 == 3 else 1), .24, .1) * 1.1)
            if b % 4 == 2: put(b * .25, clap)
            if b % 8 == 7: put(b * .25, sum(tone(r * k, .2, .07) for k in (4, 5, 6)) * .3)
            if b % 2 == 0: put(b * .25, tone(55, .16, .05) * (b % 4 == 0))
            b += 1
    elif style == "chip":              # light, playful bleeps
        mel = (523.3, 659.3, 784, 659.3, 587.3, 698.5, 880, 698.5)
        while b * .2 < T:
            if b % 3 != 2: put(b * .2, np.sign(tone(mel[b // 2 % 8], .1, 9)) * env(int(.1 * SR), .035) * .16)
            if b % 4 == 0: put(b * .2, tone((130.8, 98, 110, 87.3)[b // 16 % 4], .4, .12) * .7)
            b += 1
    return out[:n]

def lofi(n):
    out, beat = np.zeros(n + SR * 2), 60 / 100
    chords = [(220, 261.6, 329.6), (174.6, 220, 261.6), (261.6, 329.6, 392), (196, 246.9, 293.7)]
    for b in range(int(n / SR / beat) + 1):
        c, i = chords[b // 4 % 4], int(b * beat * SR)
        for k in (0, .5):
            j = i + int(k * beat * SR); p = tone(c[int(b * 2 + k * 2) % 3] * 2, .5, .16) * .3
            out[j:j + len(p)] += p
        if b % 2 == 0: p = tone(58, .3, .09); out[i:i + len(p)] += p * .8
        if b % 4 == 0:
            for f in c: p = tone(f, 2, .9) * .12; out[i:i + len(p)] += p
    return out[:n]

def pause(s, k):
    """Silence after a line: time to take it in. Longer after an equation, longest where viewers should think."""
    return s["lines"][k].get("pause", {"board": .4, "concept": .32, "answer": .35}.get(s["type"], .22))

def main(reel_dir, out_dir, estimate=False):
    reel, out = json.loads((reel_dir / "reel.json").read_text()), out_dir
    CACHE.mkdir(parents=True, exist_ok=True)
    fmt, base, speed = reel.get("format", "teacher"), reel.get("voice", next(iter(VOICES))), reel.get("speed", 1.08)
    tuned = VOICES[base].get("tuned")   # newer voices: English words respelled, clearer tone, calmer pace, music further back
    if tuned: speed = round(speed * .94, 3)
    style = reel.get("musicStyle", dict(teacher="lofi", notebook="acoustic", cinema="epic", chat="chip", quiz="funk", movie="epic", story="acoustic", mistake="epic", formula="chip", exam="lofi")[fmt])
    cut = dict(teacher="whoosh", notebook="scratch", cinema="slam", chat=None, quiz="whoosh", movie="boom", story="pop", mistake="slam", formula="tick", exam="whoosh")[fmt]
    jobs = [(l["say"], l.get("voice", base), speed) for s in reel["scenes"] for l in s["lines"]]
    if estimate:   # previews: guess each line's length, no voice needed
        clips = iter([np.zeros(int(len(j[0]) * .075 / j[2] * SR)) for j in jobs])
    else:
        make_bank()
        with ProcessPoolExecutor(4) as ex:
            got = list(ex.map(speak, jobs))
            clips = iter([polish(x) if tuned else x for x in got])
    t, placed, fx, scenes = 0.0, [], [], []
    for i, s in enumerate(reel["scenes"]):
        start = t; t += s.get("lead", .12 if i == 0 else .36 if tuned else .3); lines = []
        if cut: fx.append((start, cut))
        for k, l in enumerate(s["lines"]):
            x = next(clips); d = len(x) / SR
            placed.append((t, x)); lines.append({"start": t - start, "end": t - start + d})
            if l.get("sfx"): fx.append((max(0, t - .12) if tuned else t, l["sfx"]))
            elif fmt == "chat": fx.append((max(0, t - .16) if tuned else t - .08, "msg"))
            t += d + pause(s, k)
        t += s.get("tail", .15)
        scenes.append({"start": start, "dur": t - start, "lines": lines})
    if estimate:
        frames = int(t * FPS)
        (out / "timeline.json").write_text(json.dumps(dict(fps=FPS, frames=frames, scenes=scenes, mouth=[.05] * frames)))
        return
    n = int(t * SR); voice, effects = np.zeros(n), np.zeros(n + SR * 2)
    for at, x in placed: i = int(at * SR); voice[i:i + len(x)] += x[:n - i]
    for at, k in fx: e = SFX[k](); i = int(at * SR); effects[i:i + len(e)] += e
    frames = int(t * FPS)
    mouth = [float(np.sqrt(np.mean(voice[int(f / FPS * SR):int((f + 1.5) / FPS * SR)] ** 2) + 1e-12)) for f in range(frames)]
    if tuned:
        # words always win: music and effects step back while someone speaks, most of all where consonants live
        talk = np.clip(smooth(np.abs(voice), 7200) / .035, 0, 1)
        bed = music(n, style) * .10 if reel.get("music", True) else np.zeros(n)
        low = eq(bed, [(20, 0), (900, 0), (1800, -9), (5000, -9), (9000, -4)])
        bed = (bed * (1 - talk) + low * talk) * (1 - .68 * talk)
        mix = voice + effects[:n] * (1 - .55 * talk) + bed
        a = np.abs(mix); mix = np.where(a > .7, np.sign(mix) * (.7 + .28 * np.tanh((a - .7) / .28)), mix)   # only peaks are rounded
    else:
        level = np.convolve(np.abs(voice), np.ones(4800) / 4800, "same")
        bed = music(n, style) * .10 * (1 - .55 * np.clip(level / .06, 0, 1)) if reel.get("music", True) else 0
        mix = np.tanh((voice + effects[:n] + bed) * 1.15)
    with wave.open(str(out / "audio.wav"), "wb") as w:
        w.setparams((1, 2, SR, 0, "NONE", "")); w.writeframes((mix * 31000).astype("<i2").tobytes())
    (out / "timeline.json").write_text(json.dumps(dict(fps=FPS, frames=frames, scenes=scenes, mouth=mouth)))
    print(f"voice {base}: {len(placed)} lines, {t:.1f}s")

if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), "--estimate" in sys.argv)
