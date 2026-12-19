import Anthropic from "@anthropic-ai/sdk";

/** One interface for every script model; pick with --provider or the dashboard. */
export type ProviderId = "anthropic" | "gemini" | "openai" | "openrouter";
export type GenerateArgs = { system: string; prompt: string; schema: Record<string, unknown> };
export interface ScriptModel {
  id: ProviderId;
  model: string;
  generateJson(args: GenerateArgs): Promise<string>;
}

const env = (k: string) => process.env[k];

class AnthropicModel implements ScriptModel {
  id = "anthropic" as const;
  constructor(public model = env("ANTHROPIC_MODEL") ?? "claude-opus-5-5") {}
  async generateJson({ system, prompt, schema }: GenerateArgs) {
    const client = new Anthropic();
    const stream = client.messages.stream({
      model: this.model,
      max_tokens: 32000,
      output_config: { effort: "high", format: { type: "json_schema", schema } },
      system,
      messages: [{ role: "user", content: prompt }],
    });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal") throw new Error(`Claude declined: ${msg.stop_details?.explanation ?? "refusal"}`);
    return msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  }
}

class GeminiModel implements ScriptModel {
  id = "gemini" as const;
  constructor(public model = env("GEMINI_MODEL") ?? "gemini-2.5-pro") {}
  async generateJson({ system, prompt, schema }: GenerateArgs) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env("GEMINI_API_KEY") ?? "proxy-injected" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema },
      }),
    });
    if (!res.ok) throw new Error(`Gemini ${res.status}: ${await res.text()}`);
    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    return data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  }
}

/** OpenAI and OpenRouter share the chat-completions shape. */
class OpenAICompatModel implements ScriptModel {
  constructor(
    public id: "openai" | "openrouter",
    public model: string,
    private base: string,
    private key: string | undefined,
  ) {}
  async generateJson({ system, prompt, schema }: GenerateArgs) {
    const res = await fetch(`${this.base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.key ?? "proxy-injected"}` },
      body: JSON.stringify({
        model: this.model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: prompt },
        ],
        response_format: { type: "json_schema", json_schema: { name: "reel_script", schema } },
      }),
    });
    if (!res.ok) throw new Error(`${this.id} ${res.status}: ${await res.text()}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return data.choices?.[0]?.message?.content ?? "";
  }
}

export function getModel(id: ProviderId, model?: string): ScriptModel {
  switch (id) {
    case "anthropic":
      return new AnthropicModel(model);
    case "gemini":
      return new GeminiModel(model);
    case "openai":
      return new OpenAICompatModel("openai", model ?? env("OPENAI_MODEL") ?? "gpt-5", "https://api.openai.com/v1", env("OPENAI_API_KEY"));
    case "openrouter":
      return new OpenAICompatModel("openrouter", model ?? env("OPENROUTER_MODEL") ?? "anthropic/claude-opus-5-5", "https://openrouter.ai/api/v1", env("OPENROUTER_API_KEY"));
  }
}
