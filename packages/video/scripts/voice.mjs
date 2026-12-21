#!/usr/bin/env node
/**
 * Voice a reel script: one ElevenLabs call per shot, then write the timeline the renderer reads.
 * Usage: node scripts/voice.mjs <reel-id>   (reads public/reels/<id>/script.json)
 * Env: ELEVENLABS_API_KEY (in the cloud sandbox the proxy injects it), ELEVENLABS_MODEL, FORCE=1 to re-voice.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FPS = 30;
// tight pacing: the reference reels cut every 1-2.5 s with almost no air between lines
const id = process.argv[2];
if (!id) throw new Error("Usage: node scripts/voice.mjs <reel-id>");
const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "reels", id);
const script = JSON.parse(readFileSync(join(dir, "script.json"), "utf8"));
const apiKey = process.env.ELEVENLABS_API_KEY ?? "proxy-injected";
/** VOICE=off renders captions-only with estimated timings (no ElevenLabs key needed). */
const voiceOff = process.env.VOICE === "off";
const model = process.env.ELEVENLABS_MODEL ?? "eleven_multilingual_v2";

async function tts(text, prev, next, attempt = 1) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${script.voiceId}/with-timestamps?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": apiKey, "content-type": "application/json" },
    body: JSON.stringify({
      text,
      model_id: model,
      previous_text: prev,
      next_text: next,
      voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.3, use_speaker_boost: true, speed: 1.08, ...(script.voiceSettings ?? {}) },
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    if ((res.status >= 500 || res.status === 429) && attempt < 4) {
      await new Promise((r) => setTimeout(r, 2000 * attempt));
      return tts(text, prev, next, attempt + 1);
    }
    throw new Error(`ElevenLabs ${res.status}: ${body}`);
  }
  return res.json();
}

function toWords(a) {
  const words = [];
  let cur = null;
  a.characters.forEach((ch, i) => {
    if (/\s/.test(ch)) {
      if (cur) words.push(cur);
      cur = null;
      return;
    }
    if (!cur) cur = { text: "", start: a.character_start_times_seconds[i], end: 0, ci: i };
    cur.text += ch;
    cur.end = a.character_end_times_seconds[i];
  });
  if (cur) words.push(cur);
  return words;
}

/**
 * The whole narration is voiced as ONE continuous take (like a real narrator), then cut into shots
 * from the character timestamps. Voicing shot by shot resets the intonation on every line and
 * sounds robotic. Very long scripts are voiced in a few chunks with previous/next-text context.
 */
const MAX_CHARS = 4500;

/**
 * Pronunciation layer: what is SENT to the voice can differ from what is SHOWN in captions.
 * ElevenLabs reads "ॐ" as "ए ऊं" and swallows the nasal in seed mantras (श्रीं -> श्री);
 * respelled with a halant they come out right ("ओम् ह्रीम् श्रीम्"). A shot can also carry its own
 * \`say\` text, edited by the user on the storyboard.
 */
const SPEAK = {
  "ॐ": "ओम्", "ओं": "ओम्", "ओ३म्": "ओम्",
  "श्रीं": "श्रीम्", "ह्रीं": "ह्रीम्", "क्लीं": "क्लीम्", "ऐं": "ऐम्", "क्रीं": "क्रीम्", "स्त्रीं": "स्त्रीम्",
  "हूं": "हूम्", "हुं": "हुम्", "हुम": "हुम्", "गं": "गम्", "दुं": "दुम्", "ग्लौं": "ग्लौम्", "हौं": "हौम्", "क्ष्रौं": "क्ष्रौम्",
  "भ्रां": "भ्राम्", "भ्रीं": "भ्रीम्", "भ्रौं": "भ्रौम्", "प्रां": "प्राम्", "प्रीं": "प्रीम्", "प्रौं": "प्रौम्", "बुं": "बुम्", "रां": "राम्", "रीं": "रीम्",
};
const speakable = (t) =>
  t
    .split(/(\s+)/)
    .map((tok) => {
      const m = tok.match(/^(["“'(]*)(.*?)([,।.!?;:"”')]*)$/u);
      if (!m) return tok;
      return m[1] + (SPEAK[m[2]] ?? m[2]) + m[3];
    })
    .join("");
const texts = script.shots.map((s) => speakable((s.say || s.vo).trim()));
const chunks = [];
{
  let cur = [];
  let len = 0;
  texts.forEach((t, i) => {
    if (len + t.length > MAX_CHARS && cur.length) {
      chunks.push(cur);
      cur = [];
      len = 0;
    }
    cur.push(i);
    len += t.length + 1;
  });
  if (cur.length) chunks.push(cur);
}

const starts = new Array(texts.length).fill(0);
const allWords = [];
let total = 0;
let audio = null;
if (voiceOff) {
  let t = 0;
  texts.forEach((txt, i) => {
    starts[i] = t;
    for (const w of txt.split(/\s+/).filter(Boolean)) {
      allWords.push({ text: w, start: t, end: t + 0.33, shot: i });
      t += 0.36;
    }
    t += 0.15;
  });
  total = t;
} else {
  const parts = [];
  let offset = 0;
  for (const [c, idxs] of chunks.entries()) {
    const joined = idxs.map((i) => texts[i]).join(" ");
    const prev = c > 0 ? chunks[c - 1].map((i) => texts[i]).join(" ").slice(-600) : undefined;
    const next = c < chunks.length - 1 ? chunks[c + 1].map((i) => texts[i]).join(" ").slice(0, 600) : undefined;
    const data = await tts(joined, prev, next);
    const file = join(dir, `voice-${c}.mp3`);
    writeFileSync(file, Buffer.from(data.audio_base64, "base64"));
    parts.push(file);
    const al = data.alignment;
    // character offset where each shot begins inside this chunk
    let pos = 0;
    const shotAt = idxs.map((i) => {
      const p = pos;
      pos += texts[i].length + 1;
      return p;
    });
    for (const [k, i] of idxs.entries()) starts[i] = offset + (al.character_start_times_seconds[Math.min(shotAt[k], al.characters.length - 1)] ?? 0);
    for (const w of toWords(al)) {
      // which shot does this word belong to? (by its first character index)
      const ci = w.ci;
      let k = 0;
      while (k + 1 < shotAt.length && shotAt[k + 1] <= ci) k++;
      allWords.push({ text: w.text, start: offset + w.start, end: offset + w.end, shot: idxs[k] });
    }
    offset += al.character_end_times_seconds.at(-1) ?? 0;
  }
  total = offset;
  const raw = join(dir, "voice-raw.mp3");
  if (parts.length === 1) {
    writeFileSync(raw, readFileSync(parts[0]));
  } else {
    writeFileSync(join(dir, "voice-list.txt"), parts.map((f) => `file '${f}'`).join("\n"));
    const r = spawnSync("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "voice-list.txt"), "-c", "copy", raw]);
    if (r.status !== 0) throw new Error(`ffmpeg concat failed: ${r.stderr}`);
  }
  /**
   * Tighten the breathing: narrators (devotional ones especially) leave 0.6-1.4 s of silence at
   * every comma, which reads as dead air in a reel. Every gap between words is cut down to a
   * natural breath (0.18 s inside a sentence, 0.32 s after a full stop), and all timings shift.
   */
  // real silences from the audio itself (the voice's word timings stretch into the pauses)
  const sd = spawnSync("ffmpeg", ["-hide_banner", "-i", raw, "-af", "silencedetect=noise=-38dB:d=0.22", "-f", "null", "-"], { encoding: "utf8" });
  const silences = [];
  let s0 = null;
  for (const line of (sd.stderr || "").split("\n")) {
    const a = line.match(/silence_start: ([\d.]+)/);
    const b = line.match(/silence_end: ([\d.]+)/);
    if (a) s0 = Number(a[1]);
    if (b && s0 !== null) {
      silences.push([s0, Number(b[1])]);
      s0 = null;
    }
  }
  const cuts = [];
  for (const [a0, a1] of silences) {
    if (a0 < 0.05 || a1 > total - 0.05) continue;
    // a breath after a full stop stays a little longer than one inside a sentence
    const before = allWords.filter((w) => w.start < a0).at(-1);
    const keep = before && /[।.!?]$/.test(before.text) ? 0.34 : 0.2;
    if (a1 - a0 > keep + 0.06) cuts.push([a0 + keep / 2, a1 - keep / 2]);
  }
  const lead = silences[0] && silences[0][0] < 0.05 ? silences[0][1] : 0;
  if (lead > 0.15) cuts.unshift([0.03, lead - 0.05]);
  if (cuts.length) {
    const keepSegs = [];
    let cur = 0;
    for (const [c0, c1] of cuts) {
      keepSegs.push([cur, c0]);
      cur = c1;
    }
    keepSegs.push([cur, total + 1]);
    const filt = keepSegs.map(([x0, x1], i) => `[0:a]atrim=${x0.toFixed(3)}:${x1.toFixed(3)},asetpts=PTS-STARTPTS[s${i}]`).join(";") + `;${keepSegs.map((_, i) => `[s${i}]`).join("")}concat=n=${keepSegs.length}:v=0:a=1[out]`;
    const r = spawnSync("ffmpeg", ["-y", "-v", "error", "-i", raw, "-filter_complex", filt, "-map", "[out]", "-c:a", "libmp3lame", "-b:a", "160k", join(dir, "voice.mp3")]);
    if (r.status !== 0) throw new Error(`ffmpeg pause trim failed: ${r.stderr}`);
    const shift = (t) => {
      let removed = 0;
      for (const [c0, c1] of cuts) {
        if (t >= c1) removed += c1 - c0;
        else if (t > c0) removed += t - c0;
      }
      return t - removed;
    };
    for (const w of allWords) {
      w.start = shift(w.start);
      w.end = shift(w.end);
    }
    for (let i = 0; i < starts.length; i++) starts[i] = shift(starts[i]);
    const before = total;
    total = shift(total);
    console.log(`pauses: removed ${(before - total).toFixed(1)} s of silence in ${cuts.length} gaps`);
  } else {
    writeFileSync(join(dir, "voice.mp3"), readFileSync(raw));
  }
  audio = `reels/${id}/voice.mp3`;
}

// timer holds: a shot can ask for N silent seconds after its line (the "pause and solve" countdown)
const holds = script.shots.map((sh) => Math.max(0, Number(sh.hold ?? 0)));
if (audio && holds.some((h) => h > 0)) {
  const file = join(dir, "voice.mp3");
  const bounds = holds.map((h, i) => (h > 0 ? (i === holds.length - 1 ? total : starts[i + 1]) - 0.05 : null));
  const parts2 = [];
  let prev = 0;
  let filt = "";
  let n = 0;
  holds.forEach((h, i) => {
    if (!h) return;
    const b = bounds[i];
    filt += `[0:a]atrim=${prev.toFixed(3)}:${b.toFixed(3)},asetpts=PTS-STARTPTS[a${n}];anullsrc=r=44100:cl=mono,atrim=0:${h}[z${n}];`;
    parts2.push(`[a${n}]`, `[z${n}]`);
    prev = b;
    n++;
  });
  filt += `[0:a]atrim=${prev.toFixed(3)},asetpts=PTS-STARTPTS[a${n}];`;
  parts2.push(`[a${n}]`);
  filt += `${parts2.map((x) => `${x}aresample=44100,aformat=channel_layouts=mono`).length ? "" : ""}`;
  const norm = parts2.map((x, k) => `${x}aresample=44100,aformat=sample_fmts=fltp:channel_layouts=mono[n${k}]`).join(";");
  const graph = `${filt}${norm};${parts2.map((_, k) => `[n${k}]`).join("")}concat=n=${parts2.length}:v=0:a=1[out]`;
  const tmp = join(dir, "voice-held.mp3");
  const r = spawnSync("ffmpeg", ["-y", "-v", "error", "-i", file, "-filter_complex", graph, "-map", "[out]", "-c:a", "libmp3lame", "-b:a", "160k", tmp]);
  if (r.status !== 0) throw new Error(`ffmpeg hold failed: ${r.stderr}`);
  writeFileSync(file, readFileSync(tmp));
  const shiftH = (t) => t + holds.reduce((acc, h, i) => acc + (h && t >= bounds[i] ? h : 0), 0);
  for (const w of allWords) {
    w.start = shiftH(w.start);
    w.end = shiftH(w.end);
  }
  for (let i = 0; i < starts.length; i++) starts[i] = shiftH(starts[i]);
  total = total + holds.reduce((a, b) => a + b, 0);
  console.log(`holds: +${holds.reduce((a, b) => a + b, 0)} s of silence for the timer`);
} else if (voiceOff && holds.some((h) => h > 0)) {
  let add = 0;
  texts.forEach((_, i) => {
    starts[i] += add;
    for (const w of allWords) if (w.shot === i) { w.start += add; w.end += add; }
    add += holds[i];
  });
  total += add;
}

// cut on the voice: each shot lasts until the next one's first syllable (a hair early so the picture leads the word)
const LEAD = 0.08;
const shots = texts.map((_, i) => {
  const from = i === 0 ? 0 : Math.max(0, Math.round((starts[i] - LEAD) * FPS));
  const to = i === texts.length - 1 ? Math.ceil(total * FPS) + 12 : Math.round((starts[i + 1] - LEAD) * FPS);
  const shotStart = from / FPS;
  const words = allWords.filter((w) => w.shot === i).map((w) => ({ text: w.text, start: Math.max(0, w.start - shotStart), end: w.end - shotStart }));
  return { from, frames: Math.max(12, to - from), audio: null, words, hold: holds[i] || undefined };
});
// make shots contiguous
for (let i = 1; i < shots.length; i++) shots[i].from = shots[i - 1].from + shots[i - 1].frames;
const totalFrames = shots.at(-1).from + shots.at(-1).frames;
shots.forEach((sh, i) => console.log(`shot ${i + 1}: ${(sh.frames / FPS).toFixed(2)}s  ${texts[i]}`));
writeFileSync(join(dir, "timeline.json"), JSON.stringify({ script, fps: FPS, audio, shots, totalFrames }, null, 2));
console.log(`timeline: ${(totalFrames / FPS).toFixed(1)}s, ${shots.length} shots, one continuous take`);
