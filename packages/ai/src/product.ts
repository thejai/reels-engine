/** Read a Shopify product page (via its .json endpoint) into plain facts for the script model. */
export type ProductFacts = { title: string; vendor: string; description: string; tags: string[]; price?: string; images: string[]; url: string };

export async function readProduct(url: string): Promise<ProductFacts> {
  const u = new URL(url);
  u.search = "";
  const jsonUrl = u.toString().replace(/\/$/, "") + ".json";
  const res = await fetch(jsonUrl);
  if (!res.ok) throw new Error(`Could not read product ${jsonUrl}: ${res.status}`);
  const { product: p } = (await res.json()) as {
    product: { title: string; vendor: string; body_html: string; tags: string | string[]; variants: { price: string }[]; images: { src: string }[] };
  };
  return {
    title: p.title,
    vendor: p.vendor,
    description: p.body_html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
    tags: Array.isArray(p.tags) ? p.tags : p.tags.split(",").map((t) => t.trim()),
    price: p.variants[0]?.price,
    images: p.images.map((i) => i.src),
    url,
  };
}
