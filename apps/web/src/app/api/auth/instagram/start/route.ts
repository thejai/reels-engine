import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { auth } from "@/lib/auth";

/** Step 1 of Instagram Login (Business): send the admin to Instagram to approve our app. */
export async function GET(req: Request) {
  if (!(await auth.api.getSession({ headers: req.headers }))) return Response.redirect(new URL("/login", req.url), 302);
  const appId = process.env.META_APP_ID;
  if (!appId) return Response.redirect(new URL("/accounts?error=META_APP_ID+is+not+set", req.url), 302);
  const state = randomBytes(16).toString("hex");
  (await cookies()).set("ig_state", state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/" });
  const u = new URL("https://www.instagram.com/oauth/authorize");
  u.searchParams.set("client_id", appId);
  u.searchParams.set("redirect_uri", `${process.env.PUBLIC_BASE_URL}/api/auth/instagram/callback`);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", "instagram_business_basic,instagram_business_manage_insights,instagram_business_content_publish,instagram_business_manage_comments");
  u.searchParams.set("state", state);
  return Response.redirect(u.toString(), 302);
}
