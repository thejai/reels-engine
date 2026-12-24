import { db, schema as t } from "@reels/db";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";

/** The full script a video was made from (scenes, timings, 3D world), as JSON. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await auth.api.getSession({ headers: req.headers }))) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Bad id", { status: 400 });
  const v = await db.query.videos.findFirst({ where: eq(t.videos.id, id) });
  if (!v) return new Response("Not found", { status: 404 });
  return Response.json({ id: v.id, renderStatus: v.renderStatus, stage: v.stage, script: v.script, brief: v.brief }, { headers: { "content-disposition": `inline; filename="script-${id.slice(0, 8)}.json"` } });
}
