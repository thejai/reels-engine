import { db, schema as t } from "@reels/db";
import { encryptToken } from "@reels/db/crypto";
import { cookies } from "next/headers";
import { auth } from "@/lib/auth";

const back = (req: Request, q: string) => Response.redirect(new URL(`/accounts?${q}`, req.url), 302);

/** Step 2: exchange the code for a long-lived token (60 days), read the profile, store the token encrypted. */
export async function GET(req: Request) {
  if (!(await auth.api.getSession({ headers: req.headers }))) return Response.redirect(new URL("/login", req.url), 302);
  const u = new URL(req.url);
  const jar = await cookies();
  if (!u.searchParams.get("code") || u.searchParams.get("state") !== jar.get("ig_state")?.value) return back(req, "error=Instagram+login+was+cancelled+or+expired");
  jar.delete("ig_state");
  try {
    const form = new FormData();
    form.set("client_id", process.env.META_APP_ID ?? "");
    form.set("client_secret", process.env.META_APP_SECRET ?? "");
    form.set("grant_type", "authorization_code");
    form.set("redirect_uri", `${process.env.PUBLIC_BASE_URL}/api/auth/instagram/callback`);
    form.set("code", u.searchParams.get("code")!);
    const short = await fetch("https://api.instagram.com/oauth/access_token", { method: "POST", body: form });
    if (!short.ok) throw new Error(`code exchange ${short.status}`);
    const { access_token: shortToken } = (await short.json()) as { access_token: string };
    const long = await fetch(`https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${encodeURIComponent(process.env.META_APP_SECRET ?? "")}&access_token=${encodeURIComponent(shortToken)}`);
    if (!long.ok) throw new Error(`long-lived exchange ${long.status}`);
    const { access_token: token, expires_in } = (await long.json()) as { access_token: string; expires_in: number };
    const me = await fetch(`https://graph.instagram.com/me?fields=user_id,username,name,profile_picture_url,followers_count&access_token=${encodeURIComponent(token)}`);
    if (!me.ok) throw new Error(`profile ${me.status}`);
    const p = (await me.json()) as { user_id: string; username: string; name?: string; profile_picture_url?: string; followers_count?: number };
    const values = {
      igUserId: String(p.user_id),
      username: p.username,
      name: p.name ?? null,
      profilePicUrl: p.profile_picture_url ?? null,
      followersCount: p.followers_count ?? 0,
      accessTokenEnc: encryptToken(token),
      tokenExpiresAt: new Date(Date.now() + expires_in * 1000),
      status: "active" as const,
    };
    const [acc] = await db.insert(t.igAccounts).values(values).onConflictDoUpdate({ target: t.igAccounts.igUserId, set: values }).returning();
    await db.insert(t.accountStrategy).values({ accountId: acc!.id }).onConflictDoNothing();
    return back(req, `connected=${encodeURIComponent(p.username)}`);
  } catch (e) {
    // never echo tokens; only the failing step
    return back(req, `error=${encodeURIComponent(e instanceof Error ? e.message : "connect failed")}`);
  }
}
