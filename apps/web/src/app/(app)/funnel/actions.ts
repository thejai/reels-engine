"use server";
import { db, schema as t } from "@reels/db";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";

/** The tracked link for the Instagram bio: it counts a click and goes on to the page given here. */
export async function saveBioLink(fd: FormData) {
  await requireUser();
  let url: URL;
  try {
    const x = String(fd.get("url") ?? "").trim();
    url = new URL(/^https?:\/\//i.test(x) ? x : `https://${x}`);
  } catch {
    return;
  }
  if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".") || /^\/r\/mock\/?$/.test(url.pathname)) return; // never a link to itself
  await db.insert(t.shortLinks).values({ code: "mock", destinationUrl: url.toString() }).onConflictDoUpdate({ target: t.shortLinks.code, set: { destinationUrl: url.toString() } });
  revalidatePath("/funnel");
}
