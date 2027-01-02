import { createHmac, timingSafeEqual } from "node:crypto";

/** Meta webhook verification handshake. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  if (u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === process.env.META_VERIFY_TOKEN) {
    return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

/** Comment events. Signature is checked; handling is TODO (Phase 2: keyword -> private reply DM). */
export async function POST(req: Request) {
  const body = await req.text();
  const sig = req.headers.get("x-hub-signature-256") ?? "";
  const expected = "sha256=" + createHmac("sha256", process.env.META_APP_SECRET ?? "").update(body).digest("hex");
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return new Response("Bad signature", { status: 401 });
  // TODO(phase-2): parse comment, match keyword, send private reply with /r/:code link
  return new Response("ok");
}
