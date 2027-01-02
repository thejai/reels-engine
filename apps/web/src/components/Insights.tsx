import Link from "next/link";
import { RANGES } from "@/lib/analytics";

export function NoAccount({ title }: { title: string }) {
  return (
    <div className="card max-w-lg space-y-3">
      <h1 className="h1">{title}</h1>
      <p className="muted">Connect your Instagram account first. This page fills itself with your reels.</p>
      <Link className="btn w-fit" href="/accounts">Connect Instagram</Link>
    </div>
  );
}

/** The period, as links to the same page. */
export function Ranges({ path, range }: { path: string; range?: string }) {
  const now = RANGES.some(([x]) => x === range) ? range : "30";
  return (
    <div className="flex flex-wrap gap-2">
      {RANGES.map(([id, label]) => (
        <Link key={id} scroll={false} href={`${path}?range=${id}`} aria-current={id === now ? "true" : undefined} className={`chip ${id === now ? "chip-on" : ""}`}>{label}</Link>
      ))}
    </div>
  );
}
