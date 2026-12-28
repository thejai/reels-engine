"use server";
import { db, schema as t } from "@reels/db";
import { cleanTimes } from "@reels/db/slots";
import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";

const UUID = /^[0-9a-f-]{36}$/;
const refresh = (id?: string) => {
  revalidatePath("/jee", "layout");
  if (id) revalidatePath(`/library/${id}`);
};

export async function saveAutopilot(fd: FormData) {
  await requireUser();
  const n = (k: string, d: number, max: number) => {
    const x = Math.round(Number(fd.get(k)));
    return Number.isFinite(x) ? Math.max(0, Math.min(max, x)) : d;
  };
  const times = cleanTimes(fd.getAll("time").map(String));
  const perDay = Math.max(1, n("perDay", 6, 12));
  const account = String(fd.get("accountId") ?? "");
  const v = {
    makeAt: cleanTimes([String(fd.get("makeAt") ?? "")])[0] ?? "06:00",
    perDay,
    englishPerDay: Math.min(perDay, n("englishPerDay", 1, 12)),
    postTimes: times,
    postMode: fd.get("postMode") === "fixed" ? ("fixed" as const) : ("auto" as const),
    daysAhead: Math.max(1, n("daysAhead", 3, 7)),
    style: (["classic", "mix", "gen2", "3d"] as const).find((x) => x === fd.get("style")) ?? "classic",
    maxCostInr: Math.max(20, n("maxCostInr", 30, 500)),
    accountId: UUID.test(account) ? account : null,
    updatedAt: new Date(),
  };
  await db.insert(t.autopilot).values({ id: 1, ...v }).onConflictDoUpdate({ target: t.autopilot.id, set: v });
  refresh();
}

export async function setAutopilot(enabled: boolean) {
  await requireUser();
  const v = { enabled, note: null, updatedAt: new Date() };
  await db.insert(t.autopilot).values({ id: 1, ...v }).onConflictDoUpdate({ target: t.autopilot.id, set: v });
  refresh();
}

/** The user's yes: the reel is posted at the next free posting time. Works for any finished reel, not only the autopilot's. */
export async function approveReel(videoId: string, fd: FormData) {
  await requireUser();
  const caption = String(fd.get("caption") ?? "").replace(/\r\n/g, "\n").trim().slice(0, 2200);
  await db.transaction(async (tx) => {
    const [v] = await tx.select().from(t.videos).where(eq(t.videos.id, videoId)).for("update");
    if (!v || v.renderStatus !== "done" || (v.brief as { postedAt?: string } | null)?.postedAt) return;
    const set = { status: "approved" as const, approvedAt: new Date(), slot: null, attempts: 0, lockedUntil: null, error: null, updatedAt: new Date() };
    const ok = await tx
      .insert(t.postQueue)
      .values({ videoId, ...set })
      .onConflictDoUpdate({
        target: t.postQueue.videoId,
        // a container that was never published still has the old caption or video: make a new one
        set: { ...set, containerId: sql`case when ${t.postQueue.publishSent} then ${t.postQueue.containerId} end` },
        setWhere: inArray(t.postQueue.status, ["review", "rejected", "skipped", "failed"]),
      })
      .returning({ id: t.postQueue.id });
    if (ok.length && caption) await tx.update(t.videos).set({ igCaption: caption }).where(eq(t.videos.id, videoId));
  });
  refresh(videoId);
}

const move = async (videoId: string, from: ("review" | "approved" | "rejected" | "failed")[], to: "review" | "rejected") => {
  await requireUser();
  await db.update(t.postQueue).set({ status: to, approvedAt: null, updatedAt: new Date() }).where(and(eq(t.postQueue.videoId, videoId), inArray(t.postQueue.status, from)));
  refresh(videoId);
};
export async function rejectReel(videoId: string) {
  await move(videoId, ["review", "failed"], "rejected");
}
/** Take an approval back, before the posting time. */
export async function unapproveReel(videoId: string) {
  await move(videoId, ["approved"], "review");
}
