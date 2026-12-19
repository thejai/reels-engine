/** TODO(phase-1): exchange ?code for a long-lived token via packages/instagram, encrypt, upsert ig_accounts. */
export async function GET() {
  return Response.json({ todo: "Instagram Login arrives in Phase 1" }, { status: 501 });
}
