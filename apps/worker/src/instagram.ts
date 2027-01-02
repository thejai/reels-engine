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
  constructor(message: string, readonly final = false, readonly code?: number) {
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
  if (e.code === 190) throw new IgError(`Instagram login has expired. Connect the account again on the Accounts page. (${text})`, true, 190);
  if (e.code === 10 || (e.code !== undefined && e.code >= 200 && e.code < 300)) throw new IgError(`Instagram has not given permission to post. Connect the account again and allow publishing. (${text})`, true, e.code);
  throw new IgError(text, false, e.code);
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
export async function findPost(igUser: string, token: string, caption: string, since: Date, /** fail rather than say there is none */ sure = false) {
  const j = await call("Finding the post", `${GRAPH}/${igUser}/media?fields=id,caption,timestamp,permalink&limit=${sure ? 50 : 10}`, token).catch((e) => { if (sure) throw e; return null; });
  const same = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 60);
  const list = (j?.data ?? []) as { id: string; caption?: string; timestamp: string; permalink?: string }[];
  return list.find((m) => Date.parse(m.timestamp) > since.getTime() - 60_000 && same(m.caption ?? "") === same(caption)) ?? null;
}

export type IgMedia = { id: string; caption?: string; timestamp: string; permalink?: string; thumbnail_url?: string; media_product_type?: string; like_count?: number; comments_count?: number };
/** The account's newest posts, up to `max`. */
export async function listMedia(igUser: string, token: string, max: number): Promise<IgMedia[]> {
  const out: IgMedia[] = [];
  let after = "";
  while (out.length < max) {
    const j = await call("Reading the posts", `${GRAPH}/${igUser}/media?fields=id,caption,timestamp,permalink,thumbnail_url,media_product_type,like_count,comments_count&limit=50${after ? `&after=${encodeURIComponent(after)}` : ""}`, token);
    out.push(...((j.data ?? []) as IgMedia[]));
    const p = j.paging as { next?: string; cursors?: { after?: string } } | undefined;
    if (!p?.next || !p.cursors?.after) break;
    after = p.cursors.after;
  }
  return out.slice(0, max);
}

/** Followers of the account right now; null when Instagram does not say. */
export async function followersOf(igUser: string, token: string): Promise<number | null> {
  const j = await call("Reading the followers", `${GRAPH}/${igUser}?fields=followers_count`, token);
  return typeof j.followers_count === "number" ? j.followers_count : null;
}

/** Instagram's name -> ours */
const METRICS: Record<string, string> = { views: "views", reach: "reach", likes: "likes", comments: "comments", saved: "saves", shares: "shares", ig_reels_avg_watch_time: "avg_watch_s" };
let usable = Object.keys(METRICS);
/** Views, reach, likes… of one reel. Metrics this API version does not know are left out from then on. */
export async function reelInsights(media: string, token: string): Promise<Record<string, number>> {
  const ask = async (names: string[]) => {
    const j = await call("Reading the numbers", `${GRAPH}/${media}/insights?metric=${names.join(",")}`, token);
    const out: Record<string, number> = {};
    for (const x of (j.data ?? []) as { name: string; values?: { value?: unknown }[]; total_value?: { value?: unknown } }[]) {
      const v = x.values?.[0]?.value ?? x.total_value?.value;
      if (typeof v === "number" && METRICS[x.name]) out[METRICS[x.name]!] = x.name === "ig_reels_avg_watch_time" ? Math.round(v / 100) / 10 : v;
    }
    return out;
  };
  try {
    return await ask(usable);
  } catch (e) {
    if (!(e instanceof IgError) || e.code !== 100) throw e;
    const all: Record<string, number> = {}, good: string[] = [];
    for (const n of usable) {
      try {
        Object.assign(all, await ask([n]));
        good.push(n);
      } catch (x) {
        if (!(x instanceof IgError) || x.code !== 100) throw x;
      }
    }
    // nothing worked: this post is the problem, not the metrics
    if (good.length) usable = good;
    return all;
  }
}
