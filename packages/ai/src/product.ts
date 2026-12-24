/** Read any product page into facts + real product images (Shopify JSON when available, else page metadata / JSON-LD). */
export type ProductFacts = {
  url: string;
  title: string;
  vendor: string;
  description: string;
  tags: string[];
  price?: string;
  images: string[];
};

const strip = (h: string) => h.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const meta = (html: string, prop: string) =>
  html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)`, "i"))?.[1] ??
  html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, "i"))?.[1];

export async function readProduct(url: string): Promise<ProductFacts> {
  const u = new URL(url);
  u.search = "";
  // 1. Shopify product JSON
  try {
    const res = await fetch(u.toString().replace(/\/$/, "") + ".json", { headers: { "user-agent": "Mozilla/5.0 reels-engine" } });
    if (res.ok) {
      const { product: p } = (await res.json()) as {
        product: { title: string; vendor: string; body_html: string; tags: string | string[]; variants: { price: string }[]; images: { src: string }[] };
      };
      const page = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 reels-engine" } }).then((r) => (r.ok ? r.text() : ""), () => "");
      return {
        url,
        title: p.title,
        vendor: p.vendor,
        // product JSON plus the visible page text (FAQ, how-to-use, benefits) for research
        description: `${strip(p.body_html)} ${strip(page).slice(0, 6000)}`.slice(0, 8000),
        tags: Array.isArray(p.tags) ? p.tags : p.tags.split(",").map((t) => t.trim()),
        price: p.variants[0]?.price,
        images: p.images.map((i) => i.src),
      };
    }
  } catch {
    /* not Shopify */
  }
  // 2. Any page: Open Graph + JSON-LD Product + visible text
  const html = await (await fetch(url, { headers: { "user-agent": "Mozilla/5.0 reels-engine" } })).text();
  const images: string[] = [];
  let title = meta(html, "og:title") ?? html.match(/<title>([^<]+)/i)?.[1] ?? u.hostname;
  let description = meta(html, "og:description") ?? meta(html, "description") ?? "";
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const j = JSON.parse(m[1]!);
      for (const node of Array.isArray(j) ? j : j["@graph"] ?? [j]) {
        if (String(node["@type"]).includes("Product")) {
          title = node.name ?? title;
          description = node.description ?? description;
          for (const img of [node.image].flat()) if (typeof img === "string") images.push(img);
        }
      }
    } catch {
      /* ignore bad JSON-LD */
    }
  }
  const og = meta(html, "og:image");
  if (og) images.push(og);
  return { url, title, vendor: meta(html, "og:site_name") ?? u.hostname, description: `${description} ${strip(html).slice(0, 6000)}`.slice(0, 8000), tags: [], images: [...new Set(images)].map((i) => new URL(i, url).toString()) };
}

/** Download the main product photo (largest variant) as bytes. */
export async function downloadProductImage(facts: ProductFacts): Promise<{ data: Buffer; mime: string } | null> {
  for (const src of facts.images.slice(0, 3)) {
    try {
      const res = await fetch(src.replace(/_(\d+x\d*|small|medium|large)\./, "."), { headers: { "user-agent": "Mozilla/5.0 reels-engine" } });
      if (!res.ok) continue;
      const mime = res.headers.get("content-type") ?? "image/png";
      if (!mime.startsWith("image/")) continue;
      return { data: Buffer.from(await res.arrayBuffer()), mime };
    } catch {
      /* try next */
    }
  }
  return null;
}
