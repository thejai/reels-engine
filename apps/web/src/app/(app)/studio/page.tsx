import { db, schema as t } from "@reels/db";
import { FORMATS } from "@reels/ai/formats";
import { desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { currentAccount, strategyFor } from "@/lib/account";
import { GenerateButton } from "./GenerateButton";
import { ReelCard } from "./ReelCard";

async function setDefaults(fd: FormData) {
  "use server";
  await db
    .update(t.accountStrategy)
    .set({
      defaultFormat: String(fd.get("format")) as never,
      scriptProvider: String(fd.get("provider")) as never,
      scriptModel: String(fd.get("model") || "") || null,
      voiceId: String(fd.get("voice")),
    })
    .where(eq(t.accountStrategy.accountId, String(fd.get("accountId"))));
  revalidatePath("/studio");
}

async function generate(fd: FormData) {
  "use server";
  const accountId = String(fd.get("accountId"));
  const strategy = await strategyFor(accountId);
  const format = (String(fd.get("format")) || strategy?.defaultFormat || "3d-cartoon-story") as never;
  const [plan] = await db
    .insert(t.contentPlan)
    .values({
      accountId,
      scheduledFor: String(fd.get("day")),
      topic: String(fd.get("topic")),
      idea: String(fd.get("idea") || "") || null,
      productUrl: String(fd.get("product") || "") || null,
      format,
    })
    .returning();
  const provider = String(fd.get("provider") || "") || strategy?.scriptProvider || "auto";
  // no model connected: refuse instead of silently reusing the example script
  if (provider !== "template") {
    const models = await db.select({ p: t.connectors.provider }).from(t.connectors).where(eq(t.connectors.enabled, true));
    const envModel = ["ANTHROPIC_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY", "OPENROUTER_API_KEY"].some((k) => process.env[k]);
    if (!envModel && !models.some((m) => m.p !== "elevenlabs")) redirect("/studio?needs=model");
  }
  // queued: the worker service picks it up within ~5 s
  await db.insert(t.videos).values({
    planId: plan!.id,
    format,
    commentKeyword: String(fd.get("keyword") || "").toUpperCase() || null,
    script: { provider, model: String(fd.get("model") || "") || undefined },
    renderStatus: "pending",
    stage: "Queued",
    progress: 0.01,
  });
  revalidatePath("/studio");
}

export default async function Studio({ searchParams }: { searchParams: Promise<{ needs?: string }> }) {
  const needs = (await searchParams).needs;
  const { account } = await currentAccount();
  if (!account) return <p className="muted">Connect an account first.</p>;
  const s = await strategyFor(account.id);
  const connectors = await db.select({ provider: t.connectors.provider }).from(t.connectors).where(eq(t.connectors.enabled, true));
  const hasModel = connectors.some((c) => c.provider !== "elevenlabs") || ["ANTHROPIC_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY", "OPENROUTER_API_KEY"].some((k) => process.env[k]);
  const hasVoice = connectors.some((c) => c.provider === "elevenlabs") || !!process.env.ELEVENLABS_API_KEY;
  const hasImages = connectors.some((c) => c.provider === "kie" || c.provider === "gemini" || c.provider === "openai");
  const vids = await db
    .select({ v: t.videos, p: t.contentPlan })
    .from(t.videos)
    .innerJoin(t.contentPlan, eq(t.contentPlan.id, t.videos.planId))
    .where(eq(t.contentPlan.accountId, account.id))
    .orderBy(desc(t.videos.createdAt))
    .limit(24);
  const reels = vids.filter(({ v }) => v.reelId || v.renderStatus !== "done");
  const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="h1">Studio</h1>
          <p className="muted">Choose how this account&apos;s reels look, then generate one from a topic or a product link.</p>
        </div>
        <div className="flex gap-2 text-xs">
          <span className={`rounded-full px-3 py-1 ${hasModel ? "bg-green-500/15 text-green-300" : "bg-amber-500/15 text-amber-300"}`}>{hasModel ? "Script model connected" : "No script model: using built-in templates"}</span>
          <span className={`rounded-full px-3 py-1 ${hasImages ? "bg-green-500/15 text-green-300" : "bg-amber-500/15 text-amber-300"}`} title="Gemini or OpenAI draws a fresh image for every shot">{hasImages ? "AI images on" : "No image model: built-in scenes only"}</span>
          <span className={`rounded-full px-3 py-1 ${hasVoice ? "bg-green-500/15 text-green-300" : "bg-amber-500/15 text-amber-300"}`}>{hasVoice ? "Voice connected" : "No voice: captions only"}</span>
          <a href="/settings#connectors" className="rounded-full bg-zinc-800 px-3 py-1 hover:bg-zinc-700">Connectors →</a>
        </div>
      </div>

      {hasModel && !hasImages && (
        <div className="rounded-2xl border border-sky-500/40 bg-sky-500/10 p-4 text-sm text-sky-100">
          <div className="font-semibold">Turn on AI images for product-specific visuals</div>
          <div className="mt-1 text-sky-200/80">
            Add a Kie.ai key (or Gemini with billing / OpenAI) in <a className="underline" href="/settings#connectors">Settings → Connectors</a>. Every shot then gets a freshly generated image in your chosen style, with your real product photo used as reference.
          </div>
        </div>
      )}
      {(needs === "model" || !hasModel) && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
          <div className="font-semibold">{needs === "model" ? "Can't write your reel yet: no AI model is connected." : "Connect an AI model so reels are written about your topic."}</div>
          <div className="mt-1 text-amber-200/80">
            Add one key in <a className="underline" href="/settings#connectors">Settings → Connectors</a>. Quickest free option: Google Gemini (aistudio.google.com → Get API key). Add an ElevenLabs key there too for the voiceover.
          </div>
        </div>
      )}

      <form action={setDefaults} className="space-y-4">
        <input type="hidden" name="accountId" value={account.id} />
        <div className="grid grid-cols-4 gap-4">
          {FORMATS.map((f) => (
            <label key={f.id} className="card cursor-pointer space-y-3 p-3 transition has-[:checked]:border-orange-500 has-[:checked]:ring-2 has-[:checked]:ring-orange-500/40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.preview} alt={`${f.name} preview`} className="aspect-[9/16] w-full rounded-xl object-cover" />
              <div className="flex items-center gap-2">
                <input type="radio" name="format" value={f.id} defaultChecked={s?.defaultFormat === f.id} className="accent-orange-500" />
                <div className="font-semibold">{f.name}</div>
              </div>
              <div className="text-xs text-zinc-400">{f.look}</div>
              <div className="text-xs text-zinc-500">Best for: {f.bestFor}</div>
              <div className="text-[10px] uppercase tracking-wide text-zinc-500">{f.language === "hinglish" ? "Hinglish voice" : "English voice"}</div>
            </label>
          ))}
        </div>
        <div className="card grid grid-cols-4 items-end gap-4">
          <div>
            <label className="label">Script model</label>
            <select name="provider" className="input" defaultValue={s?.scriptProvider ?? "auto"}>
              <option value="auto">Auto: best connected model, with fallback</option>
              <option value="anthropic">Claude (Anthropic)</option>
              <option value="openai">OpenAI</option>
              <option value="gemini">Gemini (Google)</option>
              <option value="openrouter">OpenRouter (any model)</option>
              <option value="template">Built-in templates (no AI)</option>
            </select>
          </div>
          <div><label className="label">Model id (optional)</label><input className="input" name="model" placeholder="e.g. claude-opus-5-5" defaultValue={s?.scriptModel ?? ""} /></div>
          <div><label className="label">Hinglish voice (ElevenLabs id)</label><input className="input" name="voice" defaultValue={s?.voiceId} /></div>
          <button className="btn">Save as account default</button>
        </div>
      </form>

      <form action={generate} className="card grid grid-cols-3 gap-4">
        <input type="hidden" name="accountId" value={account.id} />
        <div className="col-span-3 text-lg font-semibold">Generate a reel</div>
        <div><label className="label">Topic</label><input className="input" name="topic" required placeholder="Papa roz 4 baje so jaate the" /></div>
        <div><label className="label">Product link (optional)</label><input className="input" name="product" placeholder="https://fouratoms.in/products/…" /></div>
        <div><label className="label">Day</label><input className="input" type="date" name="day" defaultValue={today} /></div>
        <div className="col-span-2"><label className="label">Idea / angle</label><input className="input" name="idea" placeholder="post-lunch sugar crash, product as one routine step" /></div>
        <div><label className="label">Comment keyword</label><input className="input" name="keyword" placeholder="auto: product name" /></div>
        <div>
          <label className="label">Format</label>
          <select name="format" className="input" defaultValue="">
            <option value="">Account default</option>
            {FORMATS.map((f) => (<option key={f.id} value={f.id}>{f.name}</option>))}
          </select>
        </div>
        <div>
          <label className="label">Script model</label>
          <select name="provider" className="input" defaultValue="">
            <option value="">Account default</option>
            <option value="auto">Auto</option><option value="anthropic">Claude</option><option value="openai">OpenAI</option><option value="gemini">Gemini</option><option value="openrouter">OpenRouter</option><option value="template">Built-in template</option>
          </select>
        </div>
        <div className="flex items-end"><GenerateButton /></div>
      </form>

      <div>
        <div className="mb-3 text-lg font-semibold">Reels</div>
        <div className="grid grid-cols-4 gap-4">
          {reels.map(({ v, p }) => (
            <ReelCard
              key={v.id}
              id={v.id}
              topic={p.topic}
              format={FORMATS.find((f) => f.id === v.format)?.name ?? v.format}
              status={v.renderStatus}
              stage={v.stage}
              progress={v.progress}
              error={v.error}
              scriptBy={v.scriptBy}
              src={v.renderStatus === "done" ? `/api/media/${v.localPath ?? `${v.id}.mp4`}?v=${v.id}` : null}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
