import { db, schema as t } from "@reels/db";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";

/** Generator 2.0: the preview strip of one pattern. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string; pattern: string }> }) {
  if (!(await auth.api.getSession({ headers: req.headers }))) return new Response("Unauthorized", { status: 401 });
  const { id, pattern } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^[a-z]+$/.test(pattern)) return new Response("Bad id", { status: 400 });
  const [p] = await db.select({ data: t.jeePreviews.data }).from(t.jeePreviews).where(and(eq(t.jeePreviews.videoId, id), eq(t.jeePreviews.pattern, pattern)));
  if (!p) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(p.data), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600" } });
}
