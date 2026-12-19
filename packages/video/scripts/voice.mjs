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
const PAD_FRAMES = 8;
const MIN_FRAMES = 45;
const id = process.argv[2];
if (!id) throw new Error("Usage: node scripts/voice.mjs <reel-id>");
const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "reels", id);
const script = JSON.parse(readFileSync(join(dir, "script.json"), "utf8"));
const apiKey = process.env.ELEVENLABS_API_KEY ?? "proxy-injected";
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
      voice_settings: { stability: 0.4, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true, speed: 1.05 },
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

const shots = [];
let from = 0;
for (const [i, shot] of script.shots.entries()) {
  const audio = `reels/${id}/shot-${String(i + 1).padStart(2, "0")}.mp3`;
  const wordsFile = join(dir, `shot-${String(i + 1).padStart(2, "0")}.words.json`);
  let words;
  let duration;
  if (!process.env.FORCE && existsSync(wordsFile) && existsSync(join(dir, "..", "..", audio))) {
    ({ words, duration } = JSON.parse(readFileSync(wordsFile, "utf8")));
  } else {
    const data = await tts(shot.vo, script.shots[i - 1]?.vo, script.shots[i + 1]?.vo);
    writeFileSync(join(dir, "..", "..", audio), Buffer.from(data.audio_base64, "base64"));
    words = toWords(data.alignment);
    duration = data.alignment.character_end_times_seconds.at(-1) ?? 0;
    writeFileSync(wordsFile, JSON.stringify({ words, duration }, null, 2));
  }
  const frames = Math.max(MIN_FRAMES, Math.ceil(duration * FPS) + PAD_FRAMES);
  shots.push({ from, frames, audio, words });
  console.log(`shot ${i + 1}: ${duration.toFixed(2)}s -> ${frames} frames  ${shot.vo}`);
  from += frames;
}
writeFileSync(join(dir, "timeline.json"), JSON.stringify({ script, fps: FPS, shots, totalFrames: from }, null, 2));
console.log(`timeline: ${(from / FPS).toFixed(1)}s, ${shots.length} shots`);
