"use server";
import { db, schema as t } from "@reels/db";
import { decryptToken } from "@reels/db/crypto";
import { envKeys, sceneFromDescription, type Keys } from "@reels/ai";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export type StoryShot = { vo: string; say?: string; visual?: string; caption: { top: string; punch: string }; sfx?: string; scene: Record<string, unknown> };

async function keys(): Promise<Keys> {
  const k = envKeys();
  for (const c of await db.select().from(t.connectors).where(eq(t.connectors.enabled, true))) {
    try {
      k[c.provider] = { key: decryptToken(c.keyEnc), model: c.model };
    } catch {
      /* skip */
    }
  }
  return k;
}

/** Save the edited storyboard and send it to the renderer exactly as approved. */
export async function approveStoryboard(id: string, shots: StoryShot[]) {
  const v = await db.query.videos.findFirst({ where: eq(t.videos.id, id) });
  if (!v || v.renderStatus !== "storyboard") throw new Error("This storyboard is not waiting for approval.");
  const clean = shots
    .map((s) => ({ ...s, vo: s.vo.trim(), say: s.say?.trim() || undefined, visual: s.visual?.trim() || undefined }))
    .filter((s) => s.vo.length > 0);
  if (!clean.length) throw new Error("The storyboard is empty.");
  const script = { ...(v.script as Record<string, unknown>), shots: clean };
  await db
    .update(t.videos)
    .set({ script, brief: { ...(v.brief as Record<string, unknown>), approved: true }, renderStatus: "approved", stage: "Queued for render", progress: 0.32, updatedAt: new Date() })
    .where(eq(t.videos.id, id));
  revalidatePath(`/library/${id}`);
}

/** Throw the storyboard away and write a new one from the same brief. */
export async function regenerateStoryboard(id: string) {
  const v = await db.query.videos.findFirst({ where: eq(t.videos.id, id) });
  if (!v) return;
  await db
    .update(t.videos)
    .set({ script: { provider: "auto" }, brief: { ...(v.brief as Record<string, unknown>), approved: false, review: true }, renderStatus: "pending", stage: "Queued", progress: 0.01, updatedAt: new Date() })
    .where(eq(t.videos.id, id));
  revalidatePath(`/library/${id}`);
}

/** Redraw one shot from the user's description of what should be on screen. */
export async function redrawScene(input: { description: string; vo: string; format: string }) {
  return sceneFromDescription({ ...input, keys: await keys() });
}

/** Re-open a finished video's storyboard to fix a line or a scene and render again. */
export async function reopenStoryboard(id: string) {
  const v = await db.query.videos.findFirst({ where: eq(t.videos.id, id) });
  if (!v || !(v.script as { shots?: unknown[] } | null)?.shots?.length) return;
  await db
    .update(t.videos)
    .set({ brief: { ...(v.brief as Record<string, unknown>), approved: false, review: true }, renderStatus: "storyboard", stage: "Storyboard ready: review and approve", progress: 0.3, updatedAt: new Date() })
    .where(eq(t.videos.id, id));
  revalidatePath(`/library/${id}`);
}
