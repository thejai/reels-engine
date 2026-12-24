import Anthropic from "@anthropic-ai/sdk";
import { claude as claudeClient } from "./meter";

/** One interface for every script model; picked per account/video, or automatically. */
export type ProviderId = "anthropic" | "gemini" | "openai" | "openrouter";
export type ProviderChoice = ProviderId | "auto" | "template";
export type GenerateArgs = { system: string; prompt: string; schema: Record<string, unknown> };
export type Keys = Partial<Record<ProviderId | "elevenlabs" | "kie", { key: string; model?: string | null }>>;
export interface ScriptModel {
  id: ProviderId;
  model: string;
  generateJson(args: GenerateArgs): Promise<string>;
  /** plain completion, used when a provider rejects the JSON schema */
  generateText(system: string, prompt: string): Promise<string>;
}

/** Best-first order for writing reel scripts (quality of Hinglish + instruction following). */
export const AUTO_ORDER: ProviderId[] = ["anthropic", "openai", "gemini", "openrouter"];
export const DEFAULT_MODELS: Record<ProviderId, string> = {
  anthropic: "claude-opus-5-5",
  openai: "gpt-5",
  gemini: "gemini-3.8-flash",
  openrouter: "anthropic/claude-opus-5-5",
};

class AnthropicModel implements ScriptModel {
  id = "anthropic" as const;
  constructor(private key: string, public model: string) {}
  /** Claude: plain JSON reply validated in code (strict-schema mode was ~4x slower for this large schema). */
  async generateJson({ system, prompt, schema }: GenerateArgs) {
    const text = await this.generateText(system, `${prompt}\n\nReturn ONLY one JSON object matching this JSON Schema. No prose, no code fences.\n${JSON.stringify(schema)}`);
    const a = text.indexOf("{");
    const b = text.lastIndexOf("}");
    return a >= 0 && b > a ? text.slice(a, b + 1) : text;
  }
  async generateText(system: string, prompt: string) {
    const client = claudeClient(this.key);
    const msg = await client.messages.stream({ model: this.model, max_tokens: 32000, output_config: { effort: "low" }, system, messages: [{ role: "user", content: prompt }] }).finalMessage();
    return msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  }
}

/** Newest first; Google retires old ids for new keys, so walk the list on 404. */
const GEMINI_TEXT_MODELS = ["gemini-3.8-flash", "gemini-3.5-flash", "gemini-3-flash", "gemini-3-pro", "gemini-2.5-flash"];

class GeminiModel implements ScriptModel {
  id = "gemini" as const;
  constructor(private key: string, public model: string) {}
  private async call(body: Record<string, unknown>): Promise<string> {
    const models = [this.model, ...GEMINI_TEXT_MODELS].filter((m, i, a) => a.indexOf(m) === i);
    let last = "";
    for (const m of models) {
      let res: Response | null = null;
      // overloaded (503) or rate-limited (429): wait and retry, then move to the next model
      for (let attempt = 0; attempt < 3; attempt++) {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": this.key },
          body: JSON.stringify(body),
        });
        if (res.status !== 503 && res.status !== 429) break;
        last = `Gemini ${res.status} (busy) for ${m}`;
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      }
      if (!res || res.status === 404 || res.status === 503 || res.status === 429) {
        if (res?.status === 404) last = `Gemini 404 for ${m}`;
        continue;
      }
      if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
      this.model = m;
      const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      return data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    }
    throw new Error(`${last}: no available Gemini text model`);
  }
  generateJson({ system, prompt, schema }: GenerateArgs) {
    return this.call({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema },
    });
  }
  generateText(system: string, prompt: string) {
    return this.call({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json" } });
  }
}

/** OpenAI and OpenRouter share the chat-completions shape. */
class OpenAICompatModel implements ScriptModel {
  constructor(
    public id: "openai" | "openrouter",
    private key: string,
    public model: string,
    private base: string,
  ) {}
  async generateJson({ system, prompt, schema }: GenerateArgs) {
    const res = await fetch(`${this.base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.key}` },
      body: JSON.stringify({
        model: this.model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: prompt },
        ],
        response_format: { type: "json_schema", json_schema: { name: "reel_script", schema } },
      }),
    });
    if (!res.ok) throw new Error(`${this.id} ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return data.choices?.[0]?.message?.content ?? "";
  }
  async generateText(system: string, prompt: string) {
    const res = await fetch(`${this.base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.key}` },
      body: JSON.stringify({ model: this.model, messages: [{ role: "system", content: system }, { role: "user", content: prompt }], response_format: { type: "json_object" } }),
    });
    if (!res.ok) throw new Error(`${this.id} ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return data.choices?.[0]?.message?.content ?? "";
  }
}

export function getModel(id: ProviderId, key: string, model?: string | null): ScriptModel {
  const m = model || DEFAULT_MODELS[id];
  switch (id) {
    case "anthropic":
      return new AnthropicModel(key, m);
    case "gemini":
      return new GeminiModel(key, m);
    case "openai":
      return new OpenAICompatModel("openai", key, m, "https://api.openai.com/v1");
    case "openrouter":
      return new OpenAICompatModel("openrouter", key, m, "https://openrouter.ai/api/v1");
  }
}

/** Keys from env (local dev) merged under keys saved in the dashboard. */
export function envKeys(): Keys {
  const k: Keys = {};
  const add = (id: ProviderId | "elevenlabs" | "kie", env: string) => {
    const v = process.env[env];
    if (v) k[id] = { key: v };
  };
  add("anthropic", "ANTHROPIC_API_KEY");
  add("gemini", "GEMINI_API_KEY");
  add("openai", "OPENAI_API_KEY");
  add("openrouter", "OPENROUTER_API_KEY");
  add("elevenlabs", "ELEVENLABS_API_KEY");
  add("kie", "KIE_API_KEY");
  return k;
}

/** Which models to try, in order, for a given choice. */
export function routeFor(choice: ProviderChoice, keys: Keys, model?: string | null): ScriptModel[] {
  if (choice === "template") return [];
  const order = choice === "auto" ? AUTO_ORDER : [choice, ...AUTO_ORDER.filter((p) => p !== choice)];
  return order.flatMap((id) => {
    const k = keys[id];
    if (!k) return [];
    return [getModel(id, k.key, id === choice ? model || k.model : k.model)];
  });
}
