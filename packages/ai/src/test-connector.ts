import { getModel, type ProviderId } from "./providers";

/** Cheapest possible live check that a key works. Returns null on success, else the error. */
export async function testConnector(provider: ProviderId | "elevenlabs", key: string, model?: string | null): Promise<string | null> {
  try {
    if (provider === "elevenlabs") {
      const r = await fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": key } });
      return r.ok ? null : `ElevenLabs ${r.status}: ${(await r.text()).slice(0, 200)}`;
    }
    const out = await getModel(provider, key, model).generateJson({
      system: "Reply with JSON only.",
      prompt: 'Return {"ok": true}',
      schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false },
    });
    return JSON.parse(out).ok === true ? null : `unexpected reply: ${out.slice(0, 120)}`;
  } catch (e) {
    return e instanceof Error ? e.message.slice(0, 300) : String(e);
  }
}
