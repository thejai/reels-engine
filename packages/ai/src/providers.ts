import Anthropic from "@anthropic-ai/sdk";

/** One interface for every script model; picked per account/video, or automatically. */
export type ProviderId = "anthropic" | "gemini" | "openai" | "openrouter";
export type ProviderChoice = ProviderId | "auto" | "template";
export type GenerateArgs = { system: string; prompt: string; schema: Record<string, unknown> };
export type Keys = Partial<Record<ProviderId | "elevenlabs", { key: string; model?: string | null }>>;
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
  gemini: "gemini-2.5-pro",
  openrouter: "anthropic/claude-opus-5-5",
};

class AnthropicModel implements ScriptModel {
  id = "anthropic" as const;
  constructor(private key: string, public model: string) {}
  async generateJson({ system, prompt, schema }: GenerateArgs) {
    const client = new Anthropic({ apiKey: this.key });
    const stream = client.messages.stream({
      model: this.model,
      max_tokens: 32000,
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      system,
      messages: [{ role: "user", content: prompt }],
    });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal") throw new Error(`Claude declined: ${msg.stop_details?.explanation ?? "refusal"}`);
    return msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  }
  async generateText(system: string, prompt: string) {
    const client = new Anthropic({ apiKey: this.key });
    const msg = await client.messages.stream({ model: this.model, max_tokens: 32000, output_config: { effort: "low" }, system, messages: [{ role: "user", content: prompt }] }).finalMessage();
    return msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  }
}

class GeminiModel implements ScriptModel {
  id = "gemini" as const;
  constructor(private key: string, public model: string) {}
  async generateJson({ system, prompt, schema }: GenerateArgs) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": this.key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema },
      }),
    });
    if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    return data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  }
  async generateText(system: string, prompt: string) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": this.key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json" } }),
    });
    if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    return data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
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
  const add = (id: ProviderId | "elevenlabs", env: string) => {
    const v = process.env[env];
    if (v) k[id] = { key: v };
  };
  add("anthropic", "ANTHROPIC_API_KEY");
  add("gemini", "GEMINI_API_KEY");
  add("openai", "OPENAI_API_KEY");
  add("openrouter", "OPENROUTER_API_KEY");
  add("elevenlabs", "ELEVENLABS_API_KEY");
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
