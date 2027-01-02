import { db, schema as t } from "@reels/db";
import { encryptToken } from "@reels/db/crypto";
import { cookies } from "next/headers";
import { auth } from "@/lib/auth";
import { assignedInstagramAccounts, clientBusinessId, exchangeCode, instagramProfile } from "@/lib/meta";

const back = (req: Request, q: string) => Response.redirect(new URL(`/accounts?${q}`, req.url), 302);

/**
 * Step 2: exchange the code (Meta app ID + secret) for the Business Integration System User token, find the
 * Instagram accounts it was granted, read each profile by its Instagram account ID, store the token encrypted.
 */
export async function GET(req: Request) {
  if (!(await auth.api.getSession({ headers: req.headers }))) return Response.redirect(new URL("/login", req.url), 302);
  const u = new URL(req.url);
  const jar = await cookies();
  if (u.searchParams.get("error")) return back(req, `error=${encodeURIComponent(u.searchParams.get("error_description") ?? "Login was cancelled")}`);
  if (!u.searchParams.get("code") || u.searchParams.get("state") !== jar.get("ig_state")?.value) return back(req, "error=Instagram+login+was+cancelled+or+expired");
  jar.delete("ig_state");
  try {
    const { token, expiresIn } = await exchangeCode(u.searchParams.get("code")!);
    const businessId = await clientBusinessId(token).catch(() => null);
    const accounts = await assignedInstagramAccounts(token);
    if (!accounts.length) throw new Error("no Instagram account was shared in the login; pick @crackjeemains.in when asked");
    const names: string[] = [];
    for (const a of accounts) {
      const p = await instagramProfile(a.id, token);
      const values = {
        igUserId: String(p.id),
        username: p.username ?? a.username ?? "",
        name: p.name ?? null,
        profilePicUrl: p.profile_picture_url ?? null,
        followersCount: p.followers_count ?? 0,
        accessTokenEnc: encryptToken(token),
        tokenExpiresAt: expiresIn ? new Date(Date.now() + expiresIn * 1000) : null,
        metaBusinessId: businessId,
        status: "active" as const,
      };
      const [acc] = await db.insert(t.igAccounts).values(values).onConflictDoUpdate({ target: t.igAccounts.igUserId, set: values }).returning();
      await db.insert(t.accountStrategy).values({ accountId: acc!.id }).onConflictDoNothing();
      names.push(values.username);
    }
    return back(req, `connected=${encodeURIComponent(names.join(", @"))}`);
  } catch (e) {
    // never echo tokens; only the failing step
    return back(req, `error=${encodeURIComponent(e instanceof Error ? e.message : "connect failed")}`);
  }
}
