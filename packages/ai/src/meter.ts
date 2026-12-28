/**
 * What a video costs to make. Every Claude client is created through claude(); its fetch reads the token
 * usage Anthropic reports on each response (plain JSON or streamed) and adds it to the meter of the job
 * that is running (AsyncLocalStorage, so parallel jobs never mix). Voice characters and render minutes
 * are added by the worker. Money leaves this module as integer paise.
 */
import Anthropic from "@anthropic-ai/sdk";
import { AsyncLocalStorage } from "node:async_hooks";

export type Meter = {
  claude: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number; searches: number }>;
  /** characters at the full price: the cheaper ElevenLabs models count half */
  voiceChars: number;
  renderCpuMinutes: number;
};
export const newMeter = (): Meter => ({ claude: {}, voiceChars: 0, renderCpuMinutes: 0 });

const store = new AsyncLocalStorage<Meter>();
export const withMeter = <T>(m: Meter, fn: () => Promise<T>) => store.run(m, fn);
export const currentMeter = () => store.getStore();
export const addVoiceChars = (n: number) => {
  const m = store.getStore();
  if (m && n > 0) m.voiceChars += n;
};

/** US dollars per million tokens (Anthropic list prices) */
export function price(model: string): { in: number; out: number } {
  if (model.includes("fable") || model.includes("mythos")) return model.includes("5-1") || model.endsWith("fable-5") ? { in: 10, out: 50 } : { in: 8, out: 40 };
  if (model.includes("opus-5-5") || model.includes("opus-5-6")) return { in: 4, out: 20 };
  if (model.includes("opus")) return { in: 5, out: 25 };
  if (model.includes("sonnet-4")) return { in: 3, out: 15 };
  if (model.includes("sonnet")) return { in: 2, out: 10 };
  if (model.includes("haiku-5")) return { in: 0.1, out: 0.5 };
  if (model.includes("haiku")) return { in: 1, out: 5 };
  return { in: 4, out: 20 };
}

/** share of the input price that a cache read costs */
const cacheRead = (model: string) => (/(opus|sonnet)-5-[56]/.test(model) ? 0.05 : model.includes("fable-5-2") ? 0.025 : 0.1);

type U = { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number; server_tool_use?: { web_search_requests?: number } };
function add(m: Meter, model: string | undefined, u: U | undefined, outputOnly = false) {
  if (!u) return;
  const k = model || "claude";
  const r = (m.claude[k] ??= { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, searches: 0 });
  if (!outputOnly) {
    r.input += u.input_tokens ?? 0;
    r.cacheRead += u.cache_read_input_tokens ?? 0;
    r.cacheWrite += u.cache_creation_input_tokens ?? 0;
  }
  r.output += u.output_tokens ?? 0;
  r.searches += u.server_tool_use?.web_search_requests ?? 0;
}

async function readStream(body: ReadableStream<Uint8Array>, m: Meter) {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let model: string | undefined;
  let last: U | undefined;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i: number;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line.startsWith("data:")) continue;
        try {
          const ev = JSON.parse(line.slice(5));
          if (ev.type === "message_start") {
            model = ev.message?.model;
            add(m, model, { ...ev.message?.usage, output_tokens: 0 });
          } else if (ev.type === "message_delta" && ev.usage) last = ev.usage; // output_tokens is cumulative
        } catch {
          /* not JSON */
        }
      }
    }
  } finally {
    if (last) add(m, model, last, true);
  }
}

const meteredFetch: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  const m = store.getStore();
  if (!m || !res.ok) return res;
  const ct = res.headers.get("content-type") ?? "";
  if (ct.includes("text/event-stream") && res.body) {
    const [a, b] = res.body.tee();
    void readStream(b, m).catch(() => undefined);
    return new Response(a, { status: res.status, statusText: res.statusText, headers: res.headers });
  }
  if (ct.includes("application/json")) {
    res
      .clone()
      .json()
      .then((j) => add(m, (j as { model?: string }).model, (j as { usage?: U }).usage))
      .catch(() => undefined);
  }
  return res;
};

/** the one way to make a Claude client: usage is metered for the job that is running */
export const claude = (apiKey: string) => new Anthropic({ apiKey, fetch: meteredFetch });

export const RATES = {
  /** ElevenLabs multilingual, US dollars per 1,000 characters (Creator plan: $22 for 100,000); flash and turbo cost half */
  voicePer1k: Number(process.env.ELEVENLABS_USD_PER_1K ?? 0.22),
  /** Railway, US dollars per vCPU-minute ($20 per vCPU-month) */
  cpuMinute: Number(process.env.RAILWAY_USD_PER_VCPU_MIN ?? 20 / 43200),
  webSearch: 0.01,
  usdInr: Number(process.env.USD_INR ?? 93),
};

export type CostBreakdown = { claudeUsd: number; voiceUsd: number; computeUsd: number; totalUsd: number; paise: number; usdInr: number; meter: Meter };
export function costOf(m: Meter): CostBreakdown {
  let claudeUsd = 0;
  for (const [model, r] of Object.entries(m.claude)) {
    const p = price(model);
    claudeUsd += (r.input * p.in + r.cacheWrite * p.in * 1.25 + r.cacheRead * p.in * cacheRead(model) + r.output * p.out) / 1e6 + r.searches * RATES.webSearch;
  }
  const voiceUsd = (m.voiceChars / 1000) * RATES.voicePer1k;
  const computeUsd = m.renderCpuMinutes * RATES.cpuMinute;
  const totalUsd = claudeUsd + voiceUsd + computeUsd;
  return { claudeUsd, voiceUsd, computeUsd, totalUsd, paise: Math.round(totalUsd * RATES.usdInr * 100), usdInr: RATES.usdInr, meter: m };
}
