/**
 * Publishing a reel through graph.facebook.com (Instagram API with Unified Login):
 * container -> upload the MP4 straight from the database (no public link needed) -> wait -> publish.
 * Tokens are secrets: never logged, never in an error message.
 */
const VERSION = process.env.META_GRAPH_VERSION ?? "v27.0";
const GRAPH = `${process.env.META_GRAPH_URL ?? "https://graph.facebook.com"}/${VERSION}`;
const UPLOAD = `${process.env.META_UPLOAD_URL ?? "https://rupload.facebook.com"}/ig-api-upload/${VERSION}`;

export class IgError extends Error {
  /** trying again cannot help: the user has to do something */
  constructor(message: string, readonly final = false) {
    super(message);
  }
}

type Reply = { id?: string; error?: { message?: string; error_user_msg?: string; code?: number; is_transient?: boolean } } & Record<string, unknown>;

async function call(step: string, url: string, token: string, init: RequestInit = {}): Promise<Reply> {
  const r = await fetch(url, { signal: AbortSignal.timeout(180_000), ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers as Record<string, string>) } });
  const j = (await r.json().catch(() => ({}))) as Reply;
  if (r.ok && !j.error) return j;
  const e = j.error ?? {};
  const text = `${step}: ${(e.error_user_msg || e.message || `HTTP ${r.status}`).slice(0, 300)}`;
  if (e.code === 190) throw new IgError(`Instagram login has expired. Connect the account again on the Accounts page. (${text})`, true);
  if (e.code === 10 || (e.code !== undefined && e.code >= 200 && e.code < 300)) throw new IgError(`Instagram has not given permission to post. Connect the account again and allow publishing. (${text})`, true);
  throw new IgError(text);
}

const form = (o: Record<string, string>): RequestInit => ({ method: "POST", body: new URLSearchParams(o) });

export async function createContainer(igUser: string, token: string, caption: string) {
  const j = await call("Preparing the post", `${GRAPH}/${igUser}/media`, token, form({ media_type: "REELS", upload_type: "resumable", caption, share_to_feed: "true" }));
  if (!j.id) throw new IgError("Preparing the post: Instagram sent no container");
  return j.id;
}

export async function uploadVideo(container: string, token: string, mp4: Buffer) {
  await call("Uploading the video", `${UPLOAD}/${container}`, token, { method: "POST", headers: { Authorization: `OAuth ${token}`, offset: "0", file_size: String(mp4.length) }, body: new Uint8Array(mp4) });
}

export type ContainerStatus = "IN_PROGRESS" | "FINISHED" | "PUBLISHED" | "ERROR" | "EXPIRED";
export async function containerStatus(container: string, token: string) {
  const j = await call("Checking the upload", `${GRAPH}/${container}?fields=status_code,status`, token);
  return { code: j.status_code as ContainerStatus, detail: String(j.status ?? "").slice(0, 200) };
}

export async function publish(igUser: string, container: string, token: string) {
  const j = await call("Publishing", `${GRAPH}/${igUser}/media_publish`, token, form({ creation_id: container }));
  return j.id ?? null;
}

export const permalink = (media: string, token: string) =>
  call("Reading the link", `${GRAPH}/${media}?fields=permalink`, token).then((j) => (j.permalink as string) ?? null, () => null);

/** The post a publish call made when its answer never reached us. */
export async function findPost(igUser: string, token: string, caption: string, since: Date) {
  const j = await call("Finding the post", `${GRAPH}/${igUser}/media?fields=id,caption,timestamp,permalink&limit=10`, token).catch(() => null);
  const same = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 60);
  const list = (j?.data ?? []) as { id: string; caption?: string; timestamp: string; permalink?: string }[];
  return list.find((m) => Date.parse(m.timestamp) > since.getTime() - 60_000 && same(m.caption ?? "") === same(caption)) ?? null;
}
