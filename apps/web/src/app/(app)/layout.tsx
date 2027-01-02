import { Sidebar } from "@/components/Sidebar";
import { requireUser } from "@/lib/auth";
import { seriesNav } from "@/lib/jee";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const jeeSeries = await seriesNav().catch(() => []);
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-64 shrink-0 overflow-y-auto flex-col border-r border-white/[0.06] bg-black/20 px-3 py-5 backdrop-blur">
        <div className="mb-8 flex items-center gap-2.5 px-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-orange-500 text-lg font-black shadow-lg shadow-violet-900/40">R</div>
          <div>
            <div className="text-sm font-bold leading-tight">Reels Engine</div>
            <div className="text-[11px] text-zinc-500">AI video studio</div>
          </div>
        </div>
        <div className="flex-1">
          <Sidebar jeeSeries={jeeSeries} />
        </div>
        <div className="truncate px-3 text-[11px] text-zinc-600">{user.email}</div>
      </aside>
      <main className="min-w-0 flex-1 px-10 py-8">{children}</main>
    </div>
  );
}
