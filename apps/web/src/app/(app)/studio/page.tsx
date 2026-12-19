import { db, schema as t } from "@reels/db";
import { FORMATS } from "@reels/ai/formats";
import { desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { spawn } from "node:child_process";
import path from "node:path";
import { currentAccount, strategyFor } from "@/lib/account";
import { AutoRefresh } from "./AutoRefresh";

const ROOT = path.resolve(process.cwd(), "..", "..");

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
    .values({ accountId, scheduledFor: String(fd.get("day")), topic: String(fd.get("topic")), idea: String(fd.get("idea") || "") || null, productUrl: String(fd.get("product") || "") || null, format })
    .returning();
  const [video] = await db
    .insert(t.videos)
    .values({ planId: plan!.id, format, commentKeyword: String(fd.get("keyword") || "FIZZ"), script: { provider: String(fd.get("provider") || strategy?.scriptProvider), model: String(fd.get("model") || "") || undefined } })
    .returning();
  // long job: detach so the request returns immediately
  const child = spawn("npx", ["tsx", "packages/ai/src/run-job.ts", video!.id], { cwd: ROOT, detached: true, stdio: "ignore", env: process.env });
  child.unref();
  revalidatePath("/studio");
}

export default async function Studio() {
  const { account } = await currentAccount();
  if (!account) return null;
  const s = await strategyFor(account.id);
  const vids = await db
    .select({ v: t.videos, p: t.contentPlan })
    .from(t.videos)
    .innerJoin(t.contentPlan, eq(t.contentPlan.id, t.videos.planId))
    .where(eq(t.contentPlan.accountId, account.id))
    .orderBy(desc(t.videos.createdAt))
    .limit(30);
  const reels = vids.filter(({ v }) => v.reelId);
  const busy = reels.some(({ v }) => ["pending", "voicing", "rendering"].includes(v.renderStatus));
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="space-y-8">
      {busy && <AutoRefresh />}
      <div>
        <h1 className="h1">Studio</h1>
        <p className="muted">Pick how this account&apos;s videos are made, then generate a reel from an idea or a product link.</p>
      </div>

      <form action={setDefaults} className="space-y-4">
        <input type="hidden" name="accountId" value={account.id} />
        <div className="grid grid-cols-4 gap-4">
          {FORMATS.map((f) => (
            <label key={f.id} className={`card cursor-pointer space-y-2 has-[:checked]:border-orange-500 ${f.status !== "ready" ? "opacity-60" : ""}`}>
              <div className="flex items-center justify-between">
                <input type="radio" name="format" value={f.id} defaultChecked={s?.defaultFormat === f.id} disabled={f.status !== "ready"} />
                <span className={`rounded-full px-2 py-0.5 text-[10px] uppercase ${f.status === "ready" ? "bg-green-500/20 text-green-300" : "bg-zinc-800 text-zinc-400"}`}>{f.status}</span>
              </div>
              <div className="font-semibold">{f.name}</div>
              <div className="text-xs text-zinc-400">{f.look}</div>
              <div className="text-xs text-zinc-500">Best for: {f.bestFor}</div>
            </label>
          ))}
        </div>
        <div className="card grid grid-cols-4 items-end gap-4">
          <div>
            <label className="label">Script model</label>
            <select name="provider" className="input" defaultValue={s?.scriptProvider}>
              <option value="anthropic">Claude (Anthropic)</option>
              <option value="gemini">Gemini (Google)</option>
              <option value="openai">OpenAI</option>
              <option value="openrouter">OpenRouter (any model)</option>
            </select>
          </div>
          <div><label className="label">Model id (optional)</label><input className="input" name="model" placeholder="claude-opus-5-5" defaultValue={s?.scriptModel ?? ""} /></div>
          <div><label className="label">ElevenLabs voice id</label><input className="input" name="voice" defaultValue={s?.voiceId} /></div>
          <button className="btn">Save account defaults</button>
        </div>
      </form>

      <form action={generate} className="card grid grid-cols-3 gap-4">
        <input type="hidden" name="accountId" value={account.id} />
        <div className="col-span-3 font-semibold">Generate a reel</div>
        <div><label className="label">Topic</label><input className="input" name="topic" required placeholder="Papa roz 4 baje so jaate the" /></div>
        <div><label className="label">Product link (optional)</label><input className="input" name="product" placeholder="https://fouratoms.in/products/…" /></div>
        <div><label className="label">Day</label><input className="input" type="date" name="day" defaultValue={today} /></div>
        <div className="col-span-2"><label className="label">Idea / angle</label><input className="input" name="idea" placeholder="post-lunch sugar crash, product as one routine step" /></div>
        <div><label className="label">Comment keyword</label><input className="input" name="keyword" defaultValue="FIZZ" /></div>
        <div>
          <label className="label">Format for this video</label>
          <select name="format" className="input" defaultValue="">
            <option value="">Account default</option>
            {FORMATS.filter((f) => f.status === "ready").map((f) => (<option key={f.id} value={f.id}>{f.name}</option>))}
          </select>
        </div>
        <div>
          <label className="label">Model for this video</label>
          <select name="provider" className="input" defaultValue="">
            <option value="">Account default</option>
            <option value="anthropic">Claude</option><option value="gemini">Gemini</option><option value="openai">OpenAI</option><option value="openrouter">OpenRouter</option>
          </select>
        </div>
        <div className="flex items-end"><button className="btn w-full">Generate reel ✦</button></div>
      </form>

      <div>
        <div className="mb-3 font-semibold">Reels</div>
        <div className="grid grid-cols-4 gap-4">
          {reels.map(({ v, p }) => (
            <div key={v.id} className="card space-y-2 p-3">
              {v.renderStatus === "done" && v.localPath ? (
                <video src={`/api/media/${v.localPath}`} controls preload="metadata" className="aspect-[9/16] w-full rounded-xl bg-black" />
              ) : (
                <div className="flex aspect-[9/16] items-center justify-center rounded-xl bg-zinc-800 text-center text-sm text-zinc-400">
                  {v.renderStatus === "failed" ? "Failed" : `${v.renderStatus}…`}
                </div>
              )}
              <div className="text-sm font-semibold">{p.topic}</div>
              <div className="text-xs text-zinc-500">{v.format} · {v.renderStatus}</div>
              {v.error && <div className="line-clamp-3 text-xs text-red-400" title={v.error}>{v.error}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
