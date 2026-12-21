import { db, schema as t } from "@reels/db";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";

/** A JPEG frame of a rendered reel, for galleries. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await auth.api.getSession({ headers: req.headers }))) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Bad id", { status: 400 });
  const [f] = await db.select({ thumb: t.videoFiles.thumb }).from(t.videoFiles).where(eq(t.videoFiles.videoId, id));
  if (!f?.thumb) return Response.redirect(new URL("/formats/jee.jpg", req.url), 302);
  return new Response(new Uint8Array(f.thumb), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=86400" } });
}
