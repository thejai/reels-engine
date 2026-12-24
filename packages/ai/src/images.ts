import type { Keys } from "./providers";

/** url: a public URL for the same image (Kie.ai takes reference images by URL) */
export type RefImage = { data: Buffer; mime: string; url?: string };
export type ImageResult = { data: Buffer; mime: string; by: string; url?: string };

/** Newest first; the first one the key can use is remembered for the process. */
const GEMINI_IMAGE_MODELS = ["gemini-3.1-flash-image", "gemini-nano-banana-2.1", "gemini-3.1-flash-image-preview", "gemini-3-pro-image", "gemini-3-pro-image-preview", "gemini-2.5-flash-image"];
let geminiModel: string | null = null;

async function geminiImage(key: string, prompt: string, refs: RefImage[], preferred?: string | null): Promise<ImageResult> {
  const candidates = [preferred, geminiModel, ...GEMINI_IMAGE_MODELS].filter((m, i, a): m is string => !!m && a.indexOf(m) === i && /image|banana/.test(m));
  let lastErr = "";
  const body = JSON.stringify({
    contents: [{ role: "user", parts: [...refs.map((r) => ({ inline_data: { mime_type: r.mime, data: r.data.toString("base64") } })), { text: prompt }] }],
    generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "9:16" } },
  });
  for (const model of candidates) {
    let res!: Response;
    // overloaded (503) or rate-limited (429): back off, then try the next model
    for (let attempt = 0; attempt < 3; attempt++) {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body,
      });
      if (res.status !== 503 && res.status !== 429) break;
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
    if (res.status === 429) {
      lastErr = `${model}: no image quota on this Gemini key (429). Free-tier keys can't generate images; enable billing in Google AI Studio or connect Kie.ai`;
      continue;
    }
    if (res.status === 503) {
      lastErr = `${model} overloaded (503)`;
      continue;
    }
    if (res.status === 404 || res.status === 400) {
      lastErr = `${model} ${res.status}: ${(await res.text()).slice(0, 200)}`;
      if (res.status === 404 || /not found|not supported|unknown model/i.test(lastErr)) continue;
      throw new Error(lastErr);
    }
    if (!res.ok) throw new Error(`Gemini image ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json()) as { candidates?: { content?: { parts?: { inlineData?: { mimeType: string; data: string }; inline_data?: { mime_type: string; data: string } }[] } }[] };
    const part = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData || p.inline_data);
    const inline = part?.inlineData ?? (part?.inline_data ? { mimeType: part.inline_data.mime_type, data: part.inline_data.data } : undefined);
    if (!inline) throw new Error(`Gemini returned no image (${model})`);
    geminiModel = model;
    return { data: Buffer.from(inline.data, "base64"), mime: inline.mimeType, by: `gemini/${model}` };
  }
  throw new Error(`No Gemini image model available: ${lastErr}`);
}

async function openaiImage(key: string, prompt: string, refs: RefImage[], model?: string | null): Promise<ImageResult> {
  const m = model && /image/.test(model) ? model : "gpt-image-1";
  let res: Response;
  if (refs.length) {
    const form = new FormData();
    form.set("model", m);
    form.set("prompt", prompt);
    form.set("size", "1024x1536");
    refs.forEach((r, i) => form.append("image[]", new Blob([new Uint8Array(r.data)], { type: r.mime }), `ref${i}.png`));
    res = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { authorization: `Bearer ${key}` }, body: form });
  } else {
    res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model: m, prompt, size: "1024x1536" }),
    });
  }
  if (!res.ok) throw new Error(`OpenAI image ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as { data?: { b64_json?: string }[] };
  const b64 = data.data?.[0]?.b64_json;
  if (!b64) throw new Error("OpenAI returned no image");
  return { data: Buffer.from(b64, "base64"), mime: "image/png", by: `openai/${m}` };
}

/** Kie.ai: Google's Nano Banana 3 via an async task API; reference images by public URL. */
async function kieImage(key: string, prompt: string, refs: RefImage[], model?: string | null): Promise<ImageResult> {
  const m = model || "nano-banana-3";
  const headers = { authorization: `Bearer ${key}`, "content-type": "application/json" };
  const create = await fetch("https://api.kie.ai/api/v1/jobs/createTask", {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: m,
      input: { prompt, image_input: refs.map((r) => r.url).filter(Boolean), aspect_ratio: "9:16", resolution: "1K", output_format: "png" },
    }),
  });
  const created = (await create.json().catch(() => ({}))) as { code?: number; msg?: string; data?: { taskId?: string } };
  const taskId = created.data?.taskId;
  if (!create.ok || !taskId) throw new Error(`Kie.ai createTask ${create.status}/${created.code}: ${created.msg ?? "no taskId"}`);
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 2000));
    const res = await fetch(`https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(taskId)}`, { headers });
    const info = (await res.json().catch(() => ({}))) as { data?: { state?: string; resultJson?: string; failMsg?: string; failCode?: string } };
    const st = info.data?.state;
    if (st === "fail") throw new Error(`Kie.ai task failed: ${info.data?.failMsg ?? info.data?.failCode ?? "unknown"}`);
    if (st === "success") {
      const url = (JSON.parse(info.data?.resultJson || "{}") as { resultUrls?: string[] }).resultUrls?.[0];
      if (!url) throw new Error("Kie.ai returned no image URL");
      const img = await fetch(url);
      if (!img.ok) throw new Error(`Kie.ai image download ${img.status}`);
      return { data: Buffer.from(await img.arrayBuffer()), mime: img.headers.get("content-type") ?? "image/png", by: `kie/${m}`, url };
    }
  }
  throw new Error("Kie.ai task timed out after 3 minutes");
}

export const hasImageModel = (keys: Keys) => !!(keys.kie || keys.gemini || keys.openai);

/** Generate one 9:16 image with whichever image model is connected (Gemini first), retrying once. */
export async function generateImage(keys: Keys, prompt: string, refs: RefImage[] = []): Promise<ImageResult> {
  const tries: (() => Promise<ImageResult>)[] = [];
  if (keys.kie) tries.push(() => kieImage(keys.kie!.key, prompt, refs, keys.kie!.model));
  if (keys.gemini) tries.push(() => geminiImage(keys.gemini!.key, prompt, refs, keys.gemini!.model));
  if (keys.openai) tries.push(() => openaiImage(keys.openai!.key, prompt, refs, keys.openai!.model));
  const errors: string[] = [];
  for (const t of tries) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await t();
      } catch (e) {
        errors.push(e instanceof Error ? e.message : String(e));
      }
    }
  }
  throw new Error(`Image generation failed: ${errors.join(" | ").slice(0, 600)}`);
}
