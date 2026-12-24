import { db, schema as t } from "@reels/db";
import { decryptToken } from "@reels/db/crypto";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";

/**
 * Voice tools that use the ElevenLabs key saved in Settings (the key never leaves the server).
 * GET  → { left, limit, used, tier }: the credit balance
 * POST { text, voiceId, modelId?, settings?, previousText?, nextText? } → ElevenLabs with-timestamps JSON
 *      (audio_base64 + character alignment), for voice previews and hand-made reels.
 */
async function key() {
  const c = await db.query.connectors.findFirst({ where: eq(t.connectors.provider, "elevenlabs") });
  return c?.enabled ? decryptToken(c.keyEnc) : (process.env.ELEVENLABS_API_KEY ?? null);
}

export async function GET(req: Request) {
  if (!(await auth.api.getSession({ headers: req.headers }))) return new Response("Unauthorized", { status: 401 });
  const k = await key();
  if (!k) return Response.json({ error: "Connect ElevenLabs in Settings" }, { status: 400 });
  const r = await fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": k } });
  if (!r.ok) return Response.json({ error: `ElevenLabs ${r.status}` }, { status: 502 });
  const d = (await r.json()) as { character_count?: number; character_limit?: number; tier?: string };
  return Response.json({ tier: d.tier, used: d.character_count, limit: d.character_limit, left: (d.character_limit ?? 0) - (d.character_count ?? 0) });
}

export async function POST(req: Request) {
  if (!(await auth.api.getSession({ headers: req.headers }))) return new Response("Unauthorized", { status: 401 });
  const k = await key();
  if (!k) return Response.json({ error: "Connect ElevenLabs in Settings" }, { status: 400 });
  const b = (await req.json()) as { text?: string; voiceId?: string; modelId?: string; settings?: Record<string, unknown>; previousText?: string; nextText?: string };
  if (!b.text || !b.voiceId || !/^[A-Za-z0-9]{10,40}$/.test(b.voiceId) || b.text.length > 3000) return Response.json({ error: "text (≤3000 chars) and voiceId required" }, { status: 400 });
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${b.voiceId}/with-timestamps?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": k, "content-type": "application/json" },
    body: JSON.stringify({ text: b.text, model_id: b.modelId ?? "eleven_multilingual_v2", voice_settings: b.settings, previous_text: b.previousText, next_text: b.nextText }),
  });
  if (!r.ok) return Response.json({ error: `ElevenLabs ${r.status}: ${(await r.text()).slice(0, 300)}` }, { status: r.status });
  return Response.json(await r.json());
}
