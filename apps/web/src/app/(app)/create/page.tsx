import { db, schema as t } from "@reels/db";
import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/account";
import { listVoices } from "@/lib/voices";
import { CreateForm } from "./CreateForm";

async function createVideo(fd: FormData) {
  "use server";
  const { account } = await currentAccount();
  if (!account) redirect("/settings");
  const brief = {
    hook: String(fd.get("hook") ?? "").trim(),
    message: String(fd.get("message") ?? "").trim(),
    audience: String(fd.get("audience") ?? "").trim(),
    cta: String(fd.get("cta") ?? "").trim(),
    productUrl: String(fd.get("productUrl") ?? "").trim(),
    language: String(fd.get("language") ?? "hinglish"),
    platform: String(fd.get("platform") ?? "instagram-reel"),
    lengthSec: Number(fd.get("lengthSec") ?? 30),
    style: String(fd.get("style") ?? "auto"),
    format: String(fd.get("format") ?? "auto"),
    voiceId: String(fd.get("voiceId") ?? ""),
    review: fd.get("review") === "on",
  };
  const [plan] = await db
    .insert(t.contentPlan)
    .values({ accountId: account.id, scheduledFor: new Date().toISOString().slice(0, 10), topic: brief.hook.slice(0, 140), idea: brief.message || null, productUrl: brief.productUrl || null, format: "toon" })
    .returning();
  const [video] = await db
    .insert(t.videos)
    .values({ planId: plan!.id, format: "toon", brief, script: { provider: "auto" }, renderStatus: "pending", stage: "Queued", progress: 0.01 })
    .returning();
  redirect(`/library/${video!.id}`);
}

export default async function CreatePage() {
  const voices = await listVoices();
  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-8">
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">New video</div>
        <h1 className="mt-1 text-4xl font-bold tracking-tight">
          Turn a brief into a <span className="gradient-text">finished video</span>
        </h1>
        <p className="mt-2 max-w-2xl text-zinc-400">Give it any topic, place or product. It researches the subject, picks a format, and draws every frame in code: real places, maps, diagrams, characters. No stock footage, no image generators.</p>
      </div>
      <CreateForm action={createVideo} voices={voices} />
    </div>
  );
}
