import { db, schema as t } from "@reels/db";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { currentAccount, strategyFor } from "@/lib/account";

async function save(fd: FormData) {
  "use server";
  await db
    .update(t.accountStrategy)
    .set({
      niche: String(fd.get("niche")),
      audience: String(fd.get("audience")),
      tone: String(fd.get("tone")),
      postingTime: String(fd.get("postingTime")),
      autoPost: fd.get("autoPost") === "on",
      exploreRatio: Number(fd.get("exploreRatio")),
    })
    .where(eq(t.accountStrategy.accountId, String(fd.get("accountId"))));
  revalidatePath("/settings");
}

export default async function Settings() {
  const { account } = await currentAccount();
  if (!account) return null;
  const s = await strategyFor(account.id);
  if (!s) return null;
  const keys = [["Claude", "ANTHROPIC_API_KEY"], ["Gemini", "GEMINI_API_KEY"], ["OpenAI", "OPENAI_API_KEY"], ["OpenRouter", "OPENROUTER_API_KEY"], ["ElevenLabs", "ELEVENLABS_API_KEY"]] as const;
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="h1">Settings · @{account.username}</h1>
      <form action={save} className="card grid grid-cols-2 gap-4">
        <input type="hidden" name="accountId" value={account.id} />
        <div><label className="label">Niche</label><input className="input" name="niche" defaultValue={s.niche ?? ""} /></div>
        <div><label className="label">Audience</label><input className="input" name="audience" defaultValue={s.audience ?? ""} /></div>
        <div><label className="label">Tone</label><input className="input" name="tone" defaultValue={s.tone ?? ""} /></div>
        <div><label className="label">Posting time (IST)</label><input className="input" name="postingTime" defaultValue={s.postingTime} /></div>
        <div><label className="label">Explore ratio</label><input className="input" name="exploreRatio" type="number" step="0.05" min="0" max="1" defaultValue={s.exploreRatio} /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="autoPost" defaultChecked={s.autoPost} /> Auto-post without approval</label>
        <button className="btn col-span-2">Save strategy</button>
      </form>
      <div className="card">
        <div className="mb-2 font-semibold">Connectors</div>
        <ul className="space-y-1 text-sm">
          {keys.map(([name, env]) => (
            <li key={env} className="flex justify-between"><span>{name}</span><span className={process.env[env] ? "text-green-400" : "text-zinc-500"}>{process.env[env] ? "connected" : `set ${env}`}</span></li>
          ))}
        </ul>
        <p className="muted mt-2">Keys live in environment variables (never in the database). Pick the model per account in Studio.</p>
      </div>
    </div>
  );
}
