import { metaReady } from "@/lib/meta";
import { db, schema as t } from "@reels/db";
import { revalidatePath } from "next/cache";
import { currentAccount } from "@/lib/account";
import { fmtDate, fmtNum } from "@/lib/format";

async function addManual(fd: FormData) {
  "use server";
  const username = String(fd.get("username")).replace(/^@/, "").trim();
  if (!username) return;
  const [acc] = await db
    .insert(t.igAccounts)
    .values({ igUserId: `manual-${username}`, username, name: String(fd.get("name") || username), followersCount: Number(fd.get("followers") || 0), status: "disconnected" })
    .onConflictDoNothing()
    .returning();
  if (acc) await db.insert(t.accountStrategy).values({ accountId: acc.id, niche: String(fd.get("niche") || "") || null });
  revalidatePath("/accounts");
}

export default async function Accounts({ searchParams }: { searchParams: Promise<{ error?: string; connected?: string }> }) {
  const { accounts } = await currentAccount();
  const q = await searchParams;
  const ready = metaReady();
  return (
    <div className="space-y-6">
      <h1 className="h1">Accounts</h1>
      {q.connected && <div className="rounded-xl bg-green-500/15 px-4 py-3 text-sm text-green-300">Connected @{q.connected}.</div>}
      {q.error && <div className="rounded-xl bg-red-500/15 px-4 py-3 text-sm text-red-300">{q.error}</div>}

      <div className="grid grid-cols-2 gap-4">
        <div className="card space-y-3">
          <div className="text-lg font-semibold">Connect an Instagram account</div>
          <p className="muted">Business or Creator accounts, through Facebook Login for Business (Instagram API with Unified Login). We store the token encrypted and use it to read stats, publish reels and reply to comments.</p>
          {ready ? (
            <a href="/api/auth/instagram/start" className="btn w-fit bg-gradient-to-r from-fuchsia-500 via-pink-500 to-orange-400">Connect with Instagram</a>
          ) : (
            <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
              <div className="font-semibold">One-time setup needed</div>
              <ol className="list-decimal space-y-1 pl-5 text-xs">
                <li>Meta app → Instagram API use case → <b>API setup with Unified login</b>; add the instagram_* permissions.</li>
                <li>Facebook Login for Business → Configurations → create one (Instagram API with Unified Login) and copy its <b>Configuration ID</b>.</li>
                <li>Valid OAuth redirect URI: <code className="text-amber-100">{process.env.PUBLIC_BASE_URL}/api/auth/instagram/callback</code></li>
                <li>Set <code>META_APP_ID</code>, <code>META_APP_SECRET</code> (Meta app ID and secret) and <code>META_CONFIG_ID</code> on the Railway web service.</li>
              </ol>
            </div>
          )}
        </div>
        <form action={addManual} className="card space-y-3">
          <div className="text-lg font-semibold">Add an account manually</div>
          <p className="muted">Plan and generate reels for an account before connecting it. Stats appear once it&apos;s connected.</p>
          <div className="grid grid-cols-2 gap-3">
            <input className="input" name="username" placeholder="@username" required />
            <input className="input" name="name" placeholder="Display name" />
            <input className="input" name="niche" placeholder="Niche (e.g. metabolic health)" />
            <input className="input" name="followers" type="number" placeholder="Followers (optional)" />
          </div>
          <button className="btn">Add account</button>
        </form>
      </div>

      <div className="grid grid-cols-3 gap-4">
        {accounts.map((a) => (
          <div key={a.id} className="card flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-orange-400 text-xl font-bold">
              {a.profilePicUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={a.profilePicUrl} alt="" className="h-14 w-14 rounded-full object-cover" />
              ) : (
                a.username[0]?.toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <div className="truncate font-semibold">@{a.username}</div>
              <div className="muted">{fmtNum(a.followersCount)} followers</div>
              <div className={`text-xs ${a.status === "active" ? "text-green-400" : "text-zinc-500"}`}>
                ● {a.status === "active" ? `connected · token until ${a.tokenExpiresAt ? fmtDate(a.tokenExpiresAt) : "—"}` : "not connected"}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
