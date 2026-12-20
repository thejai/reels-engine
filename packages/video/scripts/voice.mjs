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
const texts = script.shots.map((s) => s.vo.trim());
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
  if (parts.length === 1) {
    writeFileSync(join(dir, "voice.mp3"), readFileSync(parts[0]));
  } else {
    writeFileSync(join(dir, "voice-list.txt"), parts.map((f) => `file '${f}'`).join("\n"));
    const r = spawnSync("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "voice-list.txt"), "-c", "copy", join(dir, "voice.mp3")]);
    if (r.status !== 0) throw new Error(`ffmpeg concat failed: ${r.stderr}`);
  }
  audio = `reels/${id}/voice.mp3`;
}

// cut on the voice: each shot lasts until the next one's first syllable (a hair early so the picture leads the word)
const LEAD = 0.08;
const shots = texts.map((_, i) => {
  const from = i === 0 ? 0 : Math.max(0, Math.round((starts[i] - LEAD) * FPS));
  const to = i === texts.length - 1 ? Math.ceil(total * FPS) + 12 : Math.round((starts[i + 1] - LEAD) * FPS);
  const shotStart = from / FPS;
  const words = allWords.filter((w) => w.shot === i).map((w) => ({ text: w.text, start: Math.max(0, w.start - shotStart), end: w.end - shotStart }));
  return { from, frames: Math.max(12, to - from), audio: null, words };
});
// make shots contiguous
for (let i = 1; i < shots.length; i++) shots[i].from = shots[i - 1].from + shots[i - 1].frames;
const totalFrames = shots.at(-1).from + shots.at(-1).frames;
shots.forEach((sh, i) => console.log(`shot ${i + 1}: ${(sh.frames / FPS).toFixed(2)}s  ${texts[i]}`));
writeFileSync(join(dir, "timeline.json"), JSON.stringify({ script, fps: FPS, audio, shots, totalFrames }, null, 2));
console.log(`timeline: ${(totalFrames / FPS).toFixed(1)}s, ${shots.length} shots, one continuous take`);
