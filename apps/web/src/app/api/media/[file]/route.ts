import { db, schema as t } from "@reels/db";
import { eq } from "drizzle-orm";
import { createReadStream, statSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { auth } from "@/lib/auth";

const RENDERS = path.resolve(process.cwd(), "..", "..", "renders");
/** committed demo renders, used when renders/ does not have the file (e.g. on Railway) */
const DEMO = path.resolve(process.cwd(), "demo-media");

function rangeOf(req: Request, size: number) {
  const range = req.headers.get("range");
  if (!range) return null;
  const [s, e] = range.replace("bytes=", "").split("-");
  const start = Number(s);
  const end = e ? Math.min(Number(e), size - 1) : Math.min(start + 2 ** 21, size - 1);
  return { start, end };
}

/** Streams an MP4 with range support. Looks in renders/, demo-media/, then the worker's stored files (?v=videoId). */
export async function GET(req: Request, { params }: { params: Promise<{ file: string }> }) {
  if (!(await auth.api.getSession({ headers: req.headers }))) return new Response("Unauthorized", { status: 401 });
  const { file } = await params;
  if (!/^[\w.-]+\.mp4$/.test(file)) return new Response("Bad name", { status: 400 });
  const headers = { "content-type": "video/mp4", "accept-ranges": "bytes", "cache-control": "private, max-age=3600" };

  for (const dir of [RENDERS, DEMO]) {
    const full = path.join(dir, file);
    let size: number;
    try {
      size = statSync(full).size;
    } catch {
      continue;
    }
    const r = rangeOf(req, size);
    if (r)
      return new Response(Readable.toWeb(createReadStream(full, r)) as ReadableStream, {
        status: 206,
        headers: { ...headers, "content-range": `bytes ${r.start}-${r.end}/${size}`, "content-length": String(r.end - r.start + 1) },
      });
    return new Response(Readable.toWeb(createReadStream(full)) as ReadableStream, { headers: { ...headers, "content-length": String(size) } });
  }

  const videoId = new URL(req.url).searchParams.get("v");
  if (videoId && /^[0-9a-f-]{36}$/.test(videoId)) {
    const row = await db.query.videoFiles.findFirst({ where: eq(t.videoFiles.videoId, videoId) });
    if (row) {
      const buf = row.data;
      const r = rangeOf(req, buf.length);
      if (r)
        return new Response(new Uint8Array(buf.subarray(r.start, r.end + 1)), {
          status: 206,
          headers: { ...headers, "content-range": `bytes ${r.start}-${r.end}/${buf.length}`, "content-length": String(r.end - r.start + 1) },
        });
      return new Response(new Uint8Array(buf), { headers: { ...headers, "content-length": String(buf.length) } });
    }
  }
  return new Response("Not found", { status: 404 });
}
