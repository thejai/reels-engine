import { TrendChart } from "@/components/Charts";
import { currentAccount } from "@/lib/account";
import { fmtDate, fmtInr, fmtNum } from "@/lib/format";
import { accountSnapshots, postsWithMetrics } from "@/lib/queries";

export default async function Overview() {
  const { account } = await currentAccount();
  if (!account) return <p className="muted">No accounts yet. Connect one under Accounts.</p>;
  const [snaps, posts] = await Promise.all([accountSnapshots(account.id), postsWithMetrics(account.id)]);
  const views = posts.reduce((s, p) => s + (p.m.views ?? 0), 0);
  const engaged = posts.reduce((s, p) => s + (p.m.likes ?? 0) + (p.m.comments ?? 0) + (p.m.shares ?? 0) + (p.m.saves ?? 0), 0);
  const reach = posts.reduce((s, p) => s + (p.m.reach ?? 0), 0);
  const revenue = posts.reduce((s, p) => s + p.revenuePaise, 0);
  const chart = snaps.map((s) => ({ day: fmtDate(s.capturedAt), followers: s.metrics.followers ?? 0, reach: s.metrics.reach ?? 0 }));
  const stats = [
    ["Followers", fmtNum(account.followersCount)],
    ["Reel views (12 reels)", fmtNum(views)],
    ["Engagement rate", `${((engaged / Math.max(reach, 1)) * 100).toFixed(1)}%`],
    ["Revenue from reels", fmtInr(revenue)],
  ];
  return (
    <div className="space-y-6">
      <h1 className="h1">Overview · @{account.username}</h1>
      <div className="grid grid-cols-4 gap-4">
        {stats.map(([k, v]) => (
          <div key={k} className="card">
            <div className="muted">{k}</div>
            <div className="mt-1 text-3xl font-bold">{v}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="card">
          <div className="mb-2 font-semibold">Followers (30 days)</div>
          <TrendChart data={chart} dataKey="followers" />
        </div>
        <div className="card">
          <div className="mb-2 font-semibold">Daily reach</div>
          <TrendChart data={chart} dataKey="reach" color="#facc15" />
        </div>
      </div>
    </div>
  );
}
