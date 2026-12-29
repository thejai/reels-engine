"use server";
import { db, schema as t } from "@reels/db";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";

/** The worker reads Instagram; this only asks it to do so now. */
export async function refreshNumbers() {
  await requireUser();
  const insightsAskedAt = new Date();
  await db.insert(t.autopilot).values({ id: 1, insightsAskedAt }).onConflictDoUpdate({ target: t.autopilot.id, set: { insightsAskedAt } });
  revalidatePath("/analytics");
}
