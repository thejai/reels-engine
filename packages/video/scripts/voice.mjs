#!/usr/bin/env node
/**
 * Voice a reel script: one ElevenLabs call per shot, then write the timeline the renderer reads.
 * Usage: node scripts/voice.mjs <reel-id>   (reads public/reels/<id>/script.json)
 * Env: ELEVENLABS_API_KEY (in the cloud sandbox the proxy injects it), ELEVENLABS_MODEL, FORCE=1 to re-voice.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FPS = 30;
// tight pacing: the reference reels cut every 1-2.5 s with almost no air between lines
const PAD_FRAMES = 3;
const MIN_FRAMES = 30;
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
      voice_settings: { stability: 0.32, similarity_boost: 0.8, style: 0.55, use_speaker_boost: true, speed: 1.15 },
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
    if (!cur) cur = { text: "", start: a.character_start_times_seconds[i], end: 0 };
    cur.text += ch;
    cur.end = a.character_end_times_seconds[i];
  });
  if (cur) words.push(cur);
  return words;
}

// voice every shot in parallel (5 at a time): a 12-shot reel takes ~3 s instead of ~20 s
async function voiceShot(shot, i) {
  const name = `shot-${String(i + 1).padStart(2, "0")}`;
  const audio = `reels/${id}/${name}.mp3`;
  const wordsFile = join(dir, `${name}.words.json`);
  if (voiceOff) {
    // ~2.8 words per second, like a fast reel narrator
    const toks = shot.vo.split(/\s+/).filter(Boolean);
    return { audio: null, words: toks.map((text, k) => ({ text, start: k / 2.8, end: (k + 1) / 2.8 })), duration: toks.length / 2.8 };
  }
  if (!process.env.FORCE && existsSync(wordsFile) && existsSync(join(dir, `${name}.mp3`))) {
    const { words, duration } = JSON.parse(readFileSync(wordsFile, "utf8"));
    return { audio, words, duration };
  }
  const data = await tts(shot.vo, script.shots[i - 1]?.vo, script.shots[i + 1]?.vo);
  writeFileSync(join(dir, `${name}.mp3`), Buffer.from(data.audio_base64, "base64"));
  const words = toWords(data.alignment);
  const duration = data.alignment.character_end_times_seconds.at(-1) ?? 0;
  writeFileSync(wordsFile, JSON.stringify({ words, duration }, null, 2));
  return { audio, words, duration };
}

const results = new Array(script.shots.length);
let next = 0;
await Promise.all(
  Array.from({ length: Math.min(5, script.shots.length) }, async () => {
    while (next < script.shots.length) {
      const i = next++;
      results[i] = await voiceShot(script.shots[i], i);
    }
  }),
);

const shots = [];
let from = 0;
for (const [i, r] of results.entries()) {
  const frames = Math.max(MIN_FRAMES, Math.ceil(r.duration * FPS) + PAD_FRAMES);
  shots.push({ from, frames, audio: r.audio, words: r.words });
  console.log(`shot ${i + 1}: ${r.duration.toFixed(2)}s -> ${frames} frames  ${script.shots[i].vo}`);
  from += frames;
}
writeFileSync(join(dir, "timeline.json"), JSON.stringify({ script, fps: FPS, shots, totalFrames: from }, null, 2));
console.log(`timeline: ${(from / FPS).toFixed(1)}s, ${shots.length} shots`);
