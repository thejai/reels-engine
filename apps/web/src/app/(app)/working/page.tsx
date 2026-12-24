import { BarsChart } from "@/components/Charts";
import { currentAccount } from "@/lib/account";
import { postsWithMetrics, type PostRow } from "@/lib/queries";

function groupBy(posts: PostRow[], key: (p: PostRow) => string) {
  const g = new Map<string, PostRow[]>();
  for (const p of posts) g.set(key(p), [...(g.get(key(p)) ?? []), p]);
  return [...g.entries()].map(([name, ps]) => {
    const views = ps.reduce((s, p) => s + (p.m.views ?? 0), 0);
    return {
      name,
      reels: ps.length,
      avgViews: Math.round(views / ps.length),
      watch: +(ps.reduce((s, p) => s + (p.m.avg_watch_s ?? 0), 0) / ps.length).toFixed(1),
      shareRate: +((ps.reduce((s, p) => s + (p.m.shares ?? 0), 0) / Math.max(views, 1)) * 100).toFixed(2),
      skip: +(ps.reduce((s, p) => s + (p.m.skip_rate ?? 0), 0) / ps.length).toFixed(2),
      rpm: Math.round(ps.reduce((s, p) => s + p.revenuePaise, 0) / 100 / Math.max(views / 1000, 1)),
    };
  }).sort((a, b) => b.avgViews - a.avgViews);
}

export default async function Working() {
  const { account } = await currentAccount();
  if (!account) return null;
  const posts = await postsWithMetrics(account.id);
  const byFormat = groupBy(posts, (p) => p.format ?? "unknown");
  const byHook = groupBy(posts, (p) => p.hook ?? "unknown");
  const Table = ({ rows }: { rows: ReturnType<typeof groupBy> }) => (
    <table className="w-full text-sm">
      <thead className="text-left text-zinc-400">
        <tr><th className="py-2">Type</th><th>Reels</th><th>Avg views</th><th>Avg watch (s)</th><th>Share %</th><th>Skip rate</th><th>₹ / 1k views</th></tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.name} className="border-t border-zinc-800">
            <td className="py-2 font-medium">{i === 0 ? "🏆 " : ""}{r.name}</td><td>{r.reels}</td><td>{r.avgViews.toLocaleString("en-IN")}</td><td>{r.watch}</td><td>{r.shareRate}</td><td>{r.skip}</td><td>₹{r.rpm}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <div className="space-y-6">
      <h1 className="h1">What&apos;s working</h1>
      <div className="card"><div className="mb-2 font-semibold">Average views by video format</div><BarsChart data={byFormat} dataKey="avgViews" /></div>
      <div className="card"><div className="mb-3 font-semibold">By format</div><Table rows={byFormat} /></div>
      <div className="card"><div className="mb-3 font-semibold">By hook type</div><Table rows={byHook} /></div>
    </div>
  );
}
