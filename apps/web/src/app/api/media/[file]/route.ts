import { createReadStream, statSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { auth } from "@/lib/auth";

const RENDERS = path.resolve(process.cwd(), "..", "..", "renders");
/** committed demo renders, used when renders/ does not have the file (e.g. on Railway) */
const DEMO = path.resolve(process.cwd(), "demo-media");

/** Streams a rendered MP4 (with range support so the player can seek). Signed-in users only. */
export async function GET(req: Request, { params }: { params: Promise<{ file: string }> }) {
  if (!(await auth.api.getSession({ headers: req.headers }))) return new Response("Unauthorized", { status: 401 });
  const { file } = await params;
  if (!/^[\w.-]+\.mp4$/.test(file)) return new Response("Bad name", { status: 400 });
  let full = path.join(RENDERS, file);
  let size: number;
  try {
    size = statSync(full).size;
  } catch {
    try {
      full = path.join(DEMO, file);
      size = statSync(full).size;
    } catch {
      return new Response("Not found", { status: 404 });
    }
  }
  const range = req.headers.get("range");
  if (range) {
    const [s, e] = range.replace("bytes=", "").split("-");
    const start = Number(s);
    const end = e ? Number(e) : Math.min(start + 2 ** 21, size - 1);
    return new Response(Readable.toWeb(createReadStream(full, { start, end })) as ReadableStream, {
      status: 206,
      headers: { "content-range": `bytes ${start}-${end}/${size}`, "accept-ranges": "bytes", "content-length": String(end - start + 1), "content-type": "video/mp4" },
    });
  }
  return new Response(Readable.toWeb(createReadStream(full)) as ReadableStream, { headers: { "content-length": String(size), "content-type": "video/mp4", "accept-ranges": "bytes" } });
}
