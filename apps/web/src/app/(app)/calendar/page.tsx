import { db, schema as t } from "@reels/db";
import { FORMATS } from "@reels/ai/formats";
import { asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { currentAccount, strategyFor } from "@/lib/account";
import { fmtDay } from "@/lib/format";

async function setDayFormat(fd: FormData) {
  "use server";
  const v = String(fd.get("format"));
  await db.update(t.contentPlan).set({ format: v === "default" ? null : (v as never) }).where(eq(t.contentPlan.id, String(fd.get("id"))));
  revalidatePath("/calendar");
}

export default async function Calendar() {
  const { account } = await currentAccount();
  if (!account) return null;
  const strategy = await strategyFor(account.id);
  const today = new Date().toISOString().slice(0, 10);
  const plan = (await db.select().from(t.contentPlan).where(eq(t.contentPlan.accountId, account.id)).orderBy(asc(t.contentPlan.scheduledFor))).filter((p) => p.scheduledFor >= today);
  return (
    <div className="space-y-6">
      <h1 className="h1">Calendar</h1>
      <p className="muted">Account default format: <b>{FORMATS.find((f) => f.id === strategy?.defaultFormat)?.name}</b>. Override any day below.</p>
      <div className="grid grid-cols-7 gap-3">
        {plan.map((p) => (
          <div key={p.id} className="card space-y-2 p-3">
            <div className="text-xs text-zinc-400">{fmtDay(p.scheduledFor)}</div>
            <div className="text-sm font-semibold">{p.topic}</div>
            <span className="inline-block rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] uppercase">{p.status}</span>
            <form action={setDayFormat}>
              <input type="hidden" name="id" value={p.id} />
              <select name="format" defaultValue={p.format ?? "default"} className="input text-xs">
                <option value="default">Account default</option>
                {FORMATS.map((f) => (<option key={f.id} value={f.id}>{f.name}{f.status !== "ready" ? " (soon)" : ""}</option>))}
              </select>
              <button className="mt-1 text-xs text-orange-400">Save</button>
            </form>
          </div>
        ))}
      </div>
    </div>
  );
}
