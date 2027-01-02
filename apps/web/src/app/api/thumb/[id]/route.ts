import { readFileSync } from "node:fs";
import path from "node:path";
import { db, schema as t } from "@reels/db";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";

/** A JPEG frame of a rendered reel, for galleries. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await auth.api.getSession({ headers: req.headers }))) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Bad id", { status: 400 });
  const [f] = await db.select({ thumb: t.videoFiles.thumb }).from(t.videoFiles).where(eq(t.videoFiles.videoId, id));
  if (!f?.thumb || f.thumb.length === 0) {
    // videos stored as files next to the app (demo renders) have a committed .jpg beside them
    const [v] = await db.select({ localPath: t.videos.localPath }).from(t.videos).where(eq(t.videos.id, id));
    const name = v?.localPath?.replace(/\.mp4$/, ".jpg");
    if (name && /^[\w.-]+\.jpg$/.test(name)) {
      try {
        const jpg = readFileSync(path.resolve(process.cwd(), "demo-media", name));
        return new Response(new Uint8Array(jpg), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=86400" } });
      } catch {
        /* fall through */
      }
    }
    // relative redirect: behind the proxy req.url carries the internal host
    return new Response(null, { status: 302, headers: { location: "/formats/placeholder.svg" } });
  }
  return new Response(new Uint8Array(f.thumb), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=86400" } });
}
