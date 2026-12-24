import { currentAccount } from "@/lib/account";
import { fmtInr, fmtNum } from "@/lib/format";
import { postsWithMetrics } from "@/lib/queries";

export default async function Funnel() {
  const { account } = await currentAccount();
  if (!account) return null;
  const posts = await postsWithMetrics(account.id);
  const views = posts.reduce((s, p) => s + (p.m.views ?? 0), 0);
  const comments = posts.reduce((s, p) => s + (p.m.comments ?? 0), 0);
  const clicks = posts.reduce((s, p) => s + p.clicks, 0);
  const revenue = posts.reduce((s, p) => s + p.revenuePaise, 0);
  const orders = Math.round(revenue / 39_900);
  const steps: [string, number][] = [["Views", views], ["Keyword comments", comments], ["Link clicks", clicks], ["Orders", orders]];
  return (
    <div className="space-y-6">
      <h1 className="h1">Funnel</h1>
      <div className="card space-y-3">
        {steps.map(([k, v]) => (
          <div key={k}>
            <div className="flex justify-between text-sm"><span>{k}</span><span className="font-semibold">{fmtNum(v)}</span></div>
            <div className="mt-1 h-3 rounded-full bg-zinc-800"><div className="h-3 rounded-full bg-orange-500" style={{ width: `${Math.max(1.5, (Math.log10(v + 1) / Math.log10(views + 1)) * 100)}%` }} /></div>
          </div>
        ))}
        <p className="muted">Revenue tracked: {fmtInr(revenue)} (log scale bars)</p>
      </div>
      <div className="card">
        <table className="w-full text-sm">
          <thead className="text-left text-zinc-400"><tr><th className="py-2">Reel</th><th>Views</th><th>Clicks</th><th>Revenue</th></tr></thead>
          <tbody>{posts.map((p) => (<tr key={p.id} className="border-t border-zinc-800"><td className="py-2">{p.caption}</td><td>{fmtNum(p.m.views ?? 0)}</td><td>{p.clicks}</td><td>{fmtInr(p.revenuePaise)}</td></tr>))}</tbody>
        </table>
      </div>
    </div>
  );
}
