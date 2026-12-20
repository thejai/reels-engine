import { generateImage } from "./images";
import { getModel, type ProviderId } from "./providers";

/** Cheapest possible live check that a key works. Returns null on success, else the error. */
export async function testConnector(provider: ProviderId | "elevenlabs" | "kie", key: string, model?: string | null, opts: { images?: boolean } = {}): Promise<string | null> {
  try {
    if (provider === "kie") {
      // account credits endpoint: proves the key without spending credits
      const r = await fetch("https://api.kie.ai/api/v1/chat/credit", { headers: { authorization: `Bearer ${key}` } });
      const j = (await r.json().catch(() => ({}))) as { code?: number; msg?: string; data?: number };
      return r.ok && j.code === 200 ? null : `Kie.ai ${r.status}/${j.code}: ${j.msg ?? "check the key"}`;
    }
    if (provider === "elevenlabs") {
      const r = await fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": key } });
      return r.ok ? null : `ElevenLabs ${r.status}: ${(await r.text()).slice(0, 200)}`;
    }
    const out = await getModel(provider, key, model).generateJson({
      system: "Reply with JSON only.",
      prompt: 'Return {"ok": true}',
      schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false },
    });
    if (JSON.parse(out).ok !== true) return `unexpected reply: ${out.slice(0, 120)}`;
    // Gemini/OpenAI also draw the reel images: prove that works too
    if (opts.images && (provider === "gemini" || provider === "openai")) {
      try {
        await generateImage({ [provider]: { key, model: null } }, "A single red apple on a plain white table, simple illustration.");
      } catch (e) {
        return `text OK, but images failed: ${e instanceof Error ? e.message.slice(0, 250) : e}`;
      }
    }
    return null;
  } catch (e) {
    return e instanceof Error ? e.message.slice(0, 300) : String(e);
  }
}
