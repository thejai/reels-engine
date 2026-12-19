import { createHmac, timingSafeEqual } from "node:crypto";

/** Payment events. Signature is checked; conversion recording is TODO (Phase 2). */
export async function POST(req: Request) {
  const body = await req.text();
  const sig = req.headers.get("x-razorpay-signature") ?? "";
  const expected = createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET ?? "").update(body).digest("hex");
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return new Response("Bad signature", { status: 401 });
  // TODO(phase-2): upsert conversions by provider_ref, attribute via notes.short_code
  return new Response("ok");
}
