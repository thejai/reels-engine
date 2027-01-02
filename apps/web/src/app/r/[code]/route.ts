import { db, schema as t } from "@reels/db";
import { eq } from "drizzle-orm";
import { createHash } from "node:crypto";

/** Tracked short link: log the click (IP stored only as a salted hash), then redirect. */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const link = await db.query.shortLinks.findFirst({ where: eq(t.shortLinks.code, code) });
  if (!link) return new Response("Not found", { status: 404 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  await db.insert(t.clicks).values({
    shortLinkId: link.id,
    ua: req.headers.get("user-agent"),
    referrer: req.headers.get("referer"),
    ipHash: ip ? createHash("sha256").update((process.env.BETTER_AUTH_SECRET ?? "") + ip).digest("hex").slice(0, 32) : null,
  });
  return Response.redirect(link.destinationUrl, 302);
}
