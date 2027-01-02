import { db, schema as t } from "@reels/db";
import { analyticsAccount, engagement, filterReels, istDay, METRICS, reels, sortReels, titleOf, type Query } from "@/lib/analytics";
import { auth } from "@/lib/auth";

/** The reels of the Analytics page, with its filters, as a spreadsheet file. */
export async function GET(req: Request) {
  if (!(await auth.api.getSession({ headers: req.headers }))) return new Response("Unauthorized", { status: 401 });
  const f = Object.fromEntries(new URL(req.url).searchParams) as Query;
  const { account } = await analyticsAccount(f.account);
  if (!account) return new Response("No Instagram account", { status: 404 });
  const names = new Map((await db.select({ id: t.jeeSeries.id, name: t.jeeSeries.name }).from(t.jeeSeries)).map((s) => [s.id, s.name]));
  const list = sortReels(filterReels(await reels(account.id), f).now, f);
  // a caption that starts like a formula must stay text in Excel
  const cell = (x: string | number | null | undefined) => (typeof x === "number" ? String(x) : `"${String(x ?? "").replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`);
  const lines = [
    ["Reel", "Series", "Posted (IST)", ...METRICS.map(([, l]) => l), "Engagement %", "Link"],
    ...list.map((r) => {
      const e = engagement([r]);
      return [titleOf(r.caption), r.seriesId ? names.get(r.seriesId) : "", new Date(+r.at + 5.5 * 3600_000).toISOString().slice(0, 16).replace("T", " "), ...METRICS.map(([k]) => r.m[k]), e === null ? null : Number(e.toFixed(2)), r.permalink];
    }),
  ];
  return new Response(`\uFEFF${lines.map((l) => l.map(cell).join(",")).join("\r\n")}\r\n`, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="reels-${istDay(Date.now())}.csv"`, "cache-control": "no-store" } });
}
