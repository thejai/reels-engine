import { AccountSwitcher } from "@/components/AccountSwitcher";
import { Sidebar } from "@/components/Sidebar";
import { currentAccount } from "@/lib/account";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const { accounts, account } = await currentAccount();
  return (
    <div className="flex min-h-screen">
      <aside className="w-56 shrink-0 border-r border-zinc-800 p-4">
        <div className="mb-6 px-3 text-lg font-black tracking-tight">
          reels<span className="text-orange-500">engine</span>
        </div>
        <Sidebar />
      </aside>
      <div className="flex-1">
        <header className="flex items-center justify-between border-b border-zinc-800 px-8 py-3">
          <AccountSwitcher accounts={accounts.map((a) => ({ id: a.id, username: a.username }))} current={account?.id} />
          <span className="muted">{user.email}</span>
        </header>
        <main className="p-8">{children}</main>
      </div>
    </div>
  );
}
