/** ElevenLabs voices for Generator 2.0: the ones in generator.json plus the suitable ones in the connected account. */
export type Voice = { id: string; name: string; gender: string; lang: string };

/** The voice of the 3D reels, unless another one is set in the JEE settings. */
export const BUNTY = "FZkK3TvQ0pjyDmT8fzIW";

const API = process.env.ELEVENLABS_BASE_URL ?? "https://api.elevenlabs.io";
const USES = ["narrative_story", "social_media", "conversational", "informative_educational", "advertisement"];

/** Never fails: without an answer from ElevenLabs the voices in generator.json are used. */
export async function accountVoices(key: string, known: Voice[]): Promise<Voice[]> {
  try {
    const res = await fetch(`${API}/v1/voices`, { headers: { "xi-api-key": key }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return known;
    const { voices } = (await res.json()) as { voices: { voice_id: string; name: string; labels?: Record<string, string> | null }[] };
    const more = voices.flatMap((v): Voice[] => {
      const l = v.labels ?? {};
      const lang = /^hi/.test(l.language ?? "") ? "hi" : /^en/.test(l.language ?? "") ? "en" : null;
      if (!lang || !["male", "female"].includes(l.gender ?? "") || !USES.includes(l.use_case ?? "")) return [];
      return [{ id: v.voice_id, name: v.name.split(/ [-–] /)[0]!.trim(), gender: l.gender!, lang }];
    });
    return [...known, ...more.filter((v) => !known.some((k) => k.id === v.id))];
  } catch {
    return known;
  }
}

/** The voice that fits and was used longest ago, so reels in a row never sound the same. Language first, then gender. */
export function nextVoice(all: Voice[], want: string, english: boolean, used: Map<string, string>, not: string[] = []): Voice | undefined {
  const lang = all.filter((v) => (v.lang === "en") === english && !not.includes(v.id));
  const fit = lang.filter((v) => want === "any" || v.gender === want);
  return (fit.length ? fit : lang).reduce<Voice | undefined>((a, b) => (a && (used.get(a.id) ?? "") <= (used.get(b.id) ?? "") ? a : b), undefined);
}
