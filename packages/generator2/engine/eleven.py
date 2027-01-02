"""ElevenLabs narration. Lines in a row by one speaker are recorded as one take, so the voice flows like a real
narrator, and then cut into lines with the timestamps ElevenLabs returns. Recordings are kept: a second try is free."""
import base64, hashlib, json, os, re, subprocess, time, urllib.error, urllib.request
import numpy as np

API = os.environ.get("ELEVENLABS_BASE_URL", "https://api.elevenlabs.io")
MODEL = os.environ.get("ELEVENLABS_MODEL", "eleven_multilingual_v2")
SETTINGS = {"stability": .45, "similarity_boost": .8, "style": .3, "use_speaker_boost": True}
MAX = 4500   # characters in one take

def spoken(text, lang):
    """What the voice gets; captions keep the real text. JEE is read as a word unless it is spelled out."""
    text = re.sub("जे\\s*ई\\s*ई", "जे ई ई", re.sub(r"\bJEE\b", "J E E", text))
    text = " ".join(text.split())
    if text[-1] == "\u200b": return text[:-1]   # the sentence goes on in the next line: no stop, no breath
    return text if text[-1] in "।.!?…" else text + ("." if lang == "en" else "।")

def ask(voice, body):
    key = os.environ.get("ELEVENLABS_API_KEY")
    if not key: raise SystemExit("Connect ElevenLabs in Settings to record the voice (ELEVENLABS_API_KEY is not set)")
    req = urllib.request.Request(f"{API}/v1/text-to-speech/{voice}/with-timestamps?output_format=mp3_44100_128", json.dumps(body).encode(), {"xi-api-key": key, "content-type": "application/json"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=180) as r: return json.load(r)
        except urllib.error.HTTPError as e:
            why = f"ElevenLabs {e.code}: {e.read().decode(errors='replace')[:400]}"
            if re.search("voice_not_found|voice_not_available|voice_not_fine_tuned|voice_access|paid_plan_required|free_users_not_allowed", why): raise SystemExit(f"VOICE {voice} cannot be used: {why}")
            again = (e.code == 429 or e.code >= 500) and "quota_exceeded" not in why
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e: why, again = f"ElevenLabs could not be reached: {e}", True
        if not again or attempt == 3: raise SystemExit(why)
        time.sleep(2 * 2 ** attempt)

def take(lines, voice, speed, before, after, cache, sr):
    """One recording of several lines -> one clip per line."""
    text = " ".join(lines)
    body = {"text": text, "model_id": MODEL, "voice_settings": {**SETTINGS, "speed": round(min(1.2, max(.7, speed)), 2)}}
    if before: body["previous_text"] = before[-600:]
    if after: body["next_text"] = after[:600]
    f = cache / ("el-" + hashlib.sha1(json.dumps([voice, body]).encode()).hexdigest() + ".json")
    if f.exists(): got = json.loads(f.read_text())
    else:
        got = ask(voice, body); print(f"ELEVENLABS_CHARS {-(-len(text) // 2) if re.search('flash|turbo', MODEL) else len(text)}", flush=True)   # read by the worker's cost meter; flash and turbo cost half
        tmp = f.with_suffix(f".{os.getpid()}"); tmp.write_text(json.dumps(got)); tmp.replace(f)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", "-", "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"], input=base64.b64decode(got["audio_base64"]), capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64); al = got["alignment"]
    n = len(al["characters"]); at = lambda k: min(n - 1, round(k * n / len(text))); wide = 0 if n == len(text) else .35   # timings for a slightly different text: look around more
    level = np.sqrt(np.convolve(x ** 2, np.ones(sr // 50) / (sr // 50), "same"))
    cuts, pos = [0], 0
    for a in lines[:-1]:       # cut at the quietest moment around the gap between two lines
        pos += len(a) + 1
        i = int(max(0, al["character_end_times_seconds"][at(pos - 2)] - .12 - wide) * sr); j = int((al["character_start_times_seconds"][at(pos)] + .06 + wide) * sr)
        i, j = max(i, cuts[-1] + 1), min(j, len(x)); cuts.append(i + int(np.argmin(level[i:j])) if j > i else i)
    out = []
    for a, i, j in zip(lines, cuts, cuts[1:] + [len(x)]):
        y = x[i:j]; loud = np.where(np.abs(y) > .012)[0]
        if len(loud) < sr * .02: raise SystemExit(f"ElevenLabs recorded nothing for: {a}")
        y = y[max(0, loud[0] - 480): loud[-1] + 1600].copy()
        n = min(120, len(y) // 2); y[:n] *= np.linspace(0, 1, n); y[-n:] *= np.linspace(1, 0, n)   # no clicks
        out.append(y)
    whole = np.concatenate(out); gain = .17 / np.sqrt(np.mean(whole[np.abs(whole) > .02] ** 2))    # one level for the take: a soft line stays soft
    return [y * gain for y in out]

def record(jobs, lang, cache, sr):
    """jobs: (text, ElevenLabs voice id, speed) for every line, in order."""
    jobs = [(spoken(t, lang), v, s) for t, v, s in jobs]; runs = []
    for t, v, s in jobs:
        if runs and runs[-1][1:] == [v, s] and sum(map(len, runs[-1][0])) + len(runs[-1][0]) + len(t) < MAX: runs[-1][0].append(t)
        else: runs.append([[t], v, s])
    return [c for k, (ls, v, s) in enumerate(runs) for c in take(ls, v, s, " ".join(runs[k - 1][0]) if k else "", " ".join(runs[k + 1][0]) if k + 1 < len(runs) else "", cache, sr)]
