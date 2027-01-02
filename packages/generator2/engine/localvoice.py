"""The earlier free voice (Kokoro, runs on this computer). Generator 2.0 speaks with ElevenLabs now; only the first
projectile reels (packages/video/scripts/proj_audio.py) still use this. Needs ./setup.sh --local-voice."""
import hashlib, json, os, pathlib
import numpy as np
from speech import clear
from voice import CACHE, ROOT, SR, eq, smooth

MODEL = ROOT / "models/kokoro-multi-lang-v1_0"
VOICES = {v["id"]: v for v in json.loads((ROOT / "engine/localvoices.json").read_text())}   # each one is a mix of the model's own speakers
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


def polish(x):
    """For phone speakers: no rumble or boom, consonants forward, quiet word endings lifted."""
    x = eq(x, [(40, -40), (85, -3), (140, 0), (300, -2), (900, 0), (2500, 3), (4500, 3.5), (8000, 1.5), (12000, 0)])
    level = np.sqrt(smooth(x ** 2, SR // 25)) + 1e-6
    x = x * np.clip((.16 / level) ** .3, .75, 1.5) * np.clip(level / .012, 0, 1)
    return x / np.sqrt(np.mean(x[np.abs(x) > .02] ** 2)) * .17
