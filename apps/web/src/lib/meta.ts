/**
 * Instagram API with Unified Login (Facebook Login for Business). Every call goes to graph.facebook.com
 * with the Business Integration System User token and the Instagram account ID — never graph.instagram.com.
 * Guide: developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started
 * Tokens are secrets: they are never logged or put in error messages.
 */
export const GRAPH_VERSION = process.env.META_GRAPH_VERSION ?? "v27.0";
const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;

export const metaConfig = () => ({
  appId: process.env.META_APP_ID ?? "",
  appSecret: process.env.META_APP_SECRET ?? "",
  configId: process.env.META_CONFIG_ID ?? "",
  redirectUri: `${process.env.PUBLIC_BASE_URL}/api/auth/instagram/callback`,
});
export const metaReady = () => {
  const c = metaConfig();
  return !!(c.appId && c.appSecret && c.configId);
};

/** the Facebook Login for Business dialog for the saved configuration */
export function loginUrl(state: string) {
  const c = metaConfig();
  const u = new URL("https://www.facebook.com/dialog/oauth");
  u.searchParams.set("client_id", c.appId);
  u.searchParams.set("config_id", c.configId);
  u.searchParams.set("redirect_uri", c.redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("state", state);
  return u.toString();
}

async function graph<T>(path: string, token: string, step: string): Promise<T> {
  const r = await fetch(`${GRAPH}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) {
    const e = (await r.json().catch(() => ({}))) as { error?: { message?: string; code?: number } };
    throw new Error(`${step}: ${r.status}${e.error?.message ? ` ${e.error.message.slice(0, 160)}` : ""}`);
  }
  return (await r.json()) as T;
}

/** code → Business Integration System User access token (lifetime is set on the configuration) */
export async function exchangeCode(code: string): Promise<{ token: string; expiresIn: number | null }> {
  const c = metaConfig();
  const u = new URL(`${GRAPH}/oauth/access_token`);
  u.searchParams.set("client_id", c.appId);
  u.searchParams.set("client_secret", c.appSecret);
  u.searchParams.set("redirect_uri", c.redirectUri);
  u.searchParams.set("code", code);
  const r = await fetch(u);
  if (!r.ok) {
    const e = (await r.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(`code exchange: ${r.status}${e.error?.message ? ` ${e.error.message.slice(0, 160)}` : ""}`);
  }
  const j = (await r.json()) as { access_token: string; expires_in?: number };
  return { token: j.access_token, expiresIn: j.expires_in && j.expires_in > 0 ? j.expires_in : null };
}

export const clientBusinessId = (token: string) => graph<{ id: string; client_business_id?: string }>("/me?fields=client_business_id", token, "business").then((j) => j.client_business_id ?? null);

/** the Instagram professional accounts this token was granted */
export async function assignedInstagramAccounts(token: string) {
  const j = await graph<{ data: { id: string; username?: string }[] }>("/me/assigned_instagram_accounts?fields=id,username", token, "instagram accounts");
  return j.data ?? [];
}

export type IgProfile = { id: string; username: string; name?: string; profile_picture_url?: string; followers_count?: number };
export const instagramProfile = (igId: string, token: string) =>
  graph<IgProfile>(`/${encodeURIComponent(igId)}?fields=id,username,name,profile_picture_url,followers_count`, token, "profile");
