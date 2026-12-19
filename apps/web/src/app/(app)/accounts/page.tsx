import { currentAccount } from "@/lib/account";
import { fmtDate, fmtNum } from "@/lib/format";

export default async function Accounts() {
  const { accounts } = await currentAccount();
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="h1">Accounts</h1>
        <button className="btn-ghost" disabled title="Phase 1: Instagram Login">+ Connect Instagram (Phase 1)</button>
      </div>
      <div className="grid grid-cols-2 gap-4">
        {accounts.map((a) => (
          <div key={a.id} className="card">
            <div className="text-lg font-semibold">@{a.username}</div>
            <div className="muted">{a.name} · {fmtNum(a.followersCount)} followers</div>
            <div className="mt-2 text-xs text-zinc-500">Status: {a.status} · token expires {a.tokenExpiresAt ? fmtDate(a.tokenExpiresAt) : "—"} (stored encrypted)</div>
          </div>
        ))}
      </div>
    </div>
  );
}
