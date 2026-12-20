import { db, schema as t } from "@reels/db";
import { encryptToken, decryptToken } from "@reels/db/crypto";
import { testConnector } from "@reels/ai";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { SubmitButton } from "./SubmitButton";

const PROVIDERS = [
  { id: "anthropic", name: "Claude (Anthropic)", hint: "console.anthropic.com → API keys", model: "claude-opus-5-5" },
  { id: "openai", name: "OpenAI", hint: "platform.openai.com → API keys", model: "gpt-5" },
  { id: "gemini", name: "Google Gemini (scripts + AI images)", hint: "aistudio.google.com → Get API key", model: "gemini-3.8-flash" },
  { id: "openrouter", name: "OpenRouter (any model)", hint: "openrouter.ai → Keys", model: "anthropic/claude-opus-5-5" },
  { id: "kie", name: "Kie.ai (AI images, recommended)", hint: "kie.ai → API key · Nano Banana 3", model: "nano-banana-3" },
  { id: "elevenlabs", name: "ElevenLabs (voice)", hint: "elevenlabs.io → Profile → API key", model: "" },
] as const;
type Pid = (typeof PROVIDERS)[number]["id"];

async function save(fd: FormData) {
  "use server";
  const provider = String(fd.get("provider")) as Pid;
  const key = String(fd.get("key") ?? "").trim();
  const model = String(fd.get("model") ?? "").trim() || null;
  const existing = await db.query.connectors.findFirst({ where: eq(t.connectors.provider, provider) });
  if (!key && !existing) return;
  const keyEnc = key ? encryptToken(key) : existing!.keyEnc;
  // save first, so the key is never lost because a provider is slow or busy
  await db
    .insert(t.connectors)
    .values({ provider, keyEnc, model, enabled: true, lastError: "testing…" })
    .onConflictDoUpdate({ target: t.connectors.provider, set: { keyEnc, model, enabled: true, lastError: "testing…" } });
  // quick live check, capped at 20 s (a busy provider must not hang the page)
  const err = await Promise.race([
    testConnector(provider, key || decryptToken(existing!.keyEnc), model, { images: false }),
    new Promise<string>((r) => setTimeout(() => r("saved — the provider was slow to answer the test (busy). It will be used for reels; try Save & test later to confirm."), 20_000)),
  ]);
  await db
    .insert(t.connectors)
    .values({ provider, keyEnc, model, enabled: true, lastOkAt: err ? null : new Date(), lastError: err })
    .onConflictDoUpdate({ target: t.connectors.provider, set: { keyEnc, model, enabled: true, lastOkAt: err ? null : new Date(), lastError: err } });
  revalidatePath("/settings");
  revalidatePath("/studio");
}

async function remove(fd: FormData) {
  "use server";
  await db.delete(t.connectors).where(eq(t.connectors.provider, String(fd.get("provider")) as Pid));
  revalidatePath("/settings");
}

export async function Connectors() {
  const rows = await db.select().from(t.connectors);
  return (
    <div id="connectors" className="card space-y-4">
      <div>
        <div className="text-lg font-semibold">Connectors</div>
        <p className="muted">Keys are encrypted (AES-256-GCM) before they&apos;re stored and are never shown again. Saving runs a live test. With script model set to <b>Auto</b>, reels use the best connected model (Claude → OpenAI → Gemini → OpenRouter) and fall back automatically if one fails.</p>
      </div>
      {PROVIDERS.map((p) => {
        const row = rows.find((r) => r.provider === p.id);
        const state = !row ? "not connected" : !row.lastError ? "connected" : row.lastError.startsWith("saved") || row.lastError === "testing…" ? "saved" : "error";
        return (
          <form key={p.id} action={save} className="grid grid-cols-12 items-end gap-3 border-t border-zinc-800 pt-4">
            <input type="hidden" name="provider" value={p.id} />
            <div className="col-span-3">
              <div className="font-medium">{p.name}</div>
              <div className="text-xs text-zinc-500">{p.hint}</div>
              <div className={`mt-1 text-xs ${state === "connected" ? "text-green-400" : state === "saved" ? "text-amber-300" : state === "error" ? "text-red-400" : "text-zinc-500"}`}>
                ● {state}
                {row?.lastError && <span className="block truncate" title={row.lastError}>{row.lastError}</span>}
              </div>
            </div>
            <div className="col-span-4">
              <label className="label">API key</label>
              <input className="input" name="key" type="password" autoComplete="off" placeholder={row ? "•••••••• (saved, leave blank to keep)" : "paste key"} />
            </div>
            <div className="col-span-3">
              {p.id !== "elevenlabs" && p.id !== "kie" && (
                <>
                  <label className="label">Model (optional)</label>
                  <input className="input" name="model" placeholder={p.model} defaultValue={row?.model ?? ""} />
                </>
              )}
            </div>
            <div className="col-span-2 flex gap-2">
              <SubmitButton label={row ? "Save & test" : "Connect"} />
              {row && (
                <button formAction={remove} className="btn-ghost" title="Remove">✕</button>
              )}
            </div>
          </form>
        );
      })}
    </div>
  );
}
