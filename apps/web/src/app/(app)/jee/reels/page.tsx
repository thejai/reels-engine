import { db, schema as t } from "@reels/db";
import Link from "next/link";
import { DeleteReels } from "@/components/jee/DeleteReels";
import { ReelCard } from "@/components/jee/ReelCard";
import { istDate, jeeReels } from "@/lib/jee";
import { LiveRefresh } from "../../library/LiveRefresh";

export const dynamic = "force-dynamic";

export default async function JeeReels({ searchParams }: { searchParams: Promise<{ series?: string; subject?: string }> }) {
  const sp = await searchParams;
  const series = await db.select().from(t.jeeSeries);
  const reels = await jeeReels({ seriesId: sp.series, subject: sp.subject, limit: 200 });
  const byDate = new Map<string, typeof reels>();
  for (const r of reels) {
    const k = istDate(r.v.createdAt);
    byDate.set(k, [...(byDate.get(k) ?? []), r]);
  }
  const busy = reels.some((r) => ["pending", "approved", "voicing", "rendering"].includes(r.v.renderStatus));
  const chip = (href: string, label: string, on: boolean) => (
    <Link key={href} href={href} className={`chip ${on ? "chip-on" : ""}`}>
      {label}
    </Link>
  );
  const q = (o: Record<string, string | undefined>) => `/jee/reels?${new URLSearchParams(Object.entries({ series: sp.series, subject: sp.subject, ...o }).filter(([, v]) => v) as [string, string][])}`;
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <LiveRefresh active={busy} />
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Reels gallery</h1>
          <p className="text-sm text-zinc-500">{reels.length} reels · by date made · duration top-right · ✓ = posted</p>
        </div>
        {reels.length > 0 && <DeleteReels ids={reels.map((r) => r.v.id)} label={`Delete all ${reels.length} shown`} />}
      </div>
      <div className="flex flex-wrap gap-2">
        {chip(q({ series: undefined }), "All series", !sp.series)}
        {series.map((s) => chip(q({ series: s.id }), s.name, sp.series === s.id))}
      </div>
      <div className="flex flex-wrap gap-2">
        {chip(q({ subject: undefined }), "All subjects", !sp.subject)}
        {["physics", "chemistry", "maths"].map((s) => chip(q({ subject: s }), s[0]!.toUpperCase() + s.slice(1), sp.subject === s))}
      </div>
      {[...byDate.entries()].map(([date, rs]) => (
        <section key={date}>
          <div className="mb-2 text-sm font-semibold text-zinc-300">
            {date} <span className="text-zinc-600">· {rs.length} reel{rs.length > 1 ? "s" : ""}</span>
          </div>
          <div className="grid grid-cols-6 gap-3">{rs.map((r) => <ReelCard key={r.v.id} r={r} />)}</div>
        </section>
      ))}
      {reels.length === 0 && <div className="panel text-sm text-zinc-500">No reels yet.</div>}
    </div>
  );
}
