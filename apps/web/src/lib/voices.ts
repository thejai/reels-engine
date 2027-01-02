import { db, schema as t } from "@reels/db";
import { decryptToken } from "@reels/db/crypto";
import { eq } from "drizzle-orm";

export type VoiceOption = { id: string; name: string; note: string; lang: "hi" | "en"; mine: boolean; preview: string | null };

/** Voices from the connected ElevenLabs account: your own cloned voices first, then Hindi/English narrators. */
export async function listVoices(): Promise<VoiceOption[]> {
  const [c] = await db.select().from(t.connectors).where(eq(t.connectors.provider, "elevenlabs")).limit(1);
  if (!c?.enabled) return [];
  try {
    const res = await fetch("https://api.elevenlabs.io/v1/voices", { headers: { "xi-api-key": decryptToken(c.keyEnc) }, next: { revalidate: 600 } });
    if (!res.ok) return [];
    const data = (await res.json()) as { voices: { voice_id: string; name: string; category: string; preview_url?: string; labels?: Record<string, string> }[] };
    const out: VoiceOption[] = [];
    for (const v of data.voices) {
      const l = v.labels ?? {};
      const lang = (l.language ?? "").startsWith("hi") || /hi/.test(l.accent ?? "") ? "hi" : l.language === "en" ? "en" : null;
      if (!lang) continue;
      const mine = v.category === "cloned";
      const useful = mine || ["narrative_story", "social_media", "conversational", "informative_educational", "advertisement"].includes(l.use_case ?? "");
      if (!useful) continue;
      out.push({ id: v.voice_id, name: v.name.split(" - ")[0]!.split(" – ")[0]!.trim(), note: mine ? "your cloned voice" : (v.name.split(/ [-–] /)[1] ?? l.use_case ?? "").trim(), lang, mine, preview: v.preview_url ?? null });
    }
    return out.sort((a, b) => Number(b.mine) - Number(a.mine) || a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}
