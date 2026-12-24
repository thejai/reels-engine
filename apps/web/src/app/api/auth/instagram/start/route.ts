import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { auth } from "@/lib/auth";
import { loginUrl, metaReady } from "@/lib/meta";

/** Step 1 of Instagram API with Unified Login: Facebook Login for Business with the saved configuration (config_id). */
export async function GET(req: Request) {
  if (!(await auth.api.getSession({ headers: req.headers }))) return Response.redirect(new URL("/login", req.url), 302);
  if (!metaReady()) return Response.redirect(new URL("/accounts?error=Set+META_APP_ID,+META_APP_SECRET+and+META_CONFIG_ID+on+the+web+service", req.url), 302);
  const state = randomBytes(16).toString("hex");
  (await cookies()).set("ig_state", state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/" });
  return Response.redirect(loginUrl(state), 302);
}
