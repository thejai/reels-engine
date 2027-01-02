#!/usr/bin/env node
/**
 * ElevenLabs text-to-speech with character timings.
 * Usage: node scripts/tts.mjs <out-id> <voice-id> "<text>"
 * Writes public/audio/<out-id>.mp3 and public/audio/<out-id>.words.json
 * The API key comes from ELEVENLABS_API_KEY (in the cloud sandbox a proxy injects it).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [, , id, voiceId, text] = process.argv;
if (!id || !voiceId || !text) {
  console.error('Usage: node scripts/tts.mjs <out-id> <voice-id> "<text>"');
  process.exit(1);
}
const apiKey = process.env.ELEVENLABS_API_KEY ?? "proxy-injected";
const model = process.env.ELEVENLABS_MODEL ?? "eleven_multilingual_v2";

const res = await fetch(
  `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps?output_format=mp3_44100_128`,
  {
    method: "POST",
    headers: { "xi-api-key": apiKey, "content-type": "application/json" },
    body: JSON.stringify({
      text,
      model_id: model,
      voice_settings: { stability: 0.4, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true, speed: 1.05 },
    }),
  },
);
if (!res.ok) {
  console.error(`ElevenLabs error ${res.status}: ${await res.text()}`);
  process.exit(1);
}
const data = await res.json();
const a = data.alignment;

// group characters into words with start/end seconds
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

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "audio");
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, `${id}.mp3`), Buffer.from(data.audio_base64, "base64"));
const duration = a.character_end_times_seconds.at(-1) ?? 0;
writeFileSync(join(outDir, `${id}.words.json`), JSON.stringify({ text, voiceId, model, duration, words }, null, 2));
console.log(`wrote ${id}.mp3 (${duration.toFixed(2)}s, ${words.length} words)`);
