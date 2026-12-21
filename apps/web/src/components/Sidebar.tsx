"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const MAIN = [
  ["/create", "Create", "✦"],
  ["/library", "Library", "▦"],
  ["/jee", "JEE Mains", "∑"],
  ["/settings", "Settings", "⚙"],
] as const;
const INSIGHTS = [
  ["/overview", "Overview"],
  ["/working", "What's working"],
  ["/funnel", "Funnel"],
  ["/calendar", "Calendar"],
] as const;

export function Sidebar() {
  const path = usePathname();
  const item = (href: string, label: string, icon?: string) => {
    const on = path.startsWith(href);
    return (
      <Link key={href} href={href} className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${on ? "bg-white/[0.08] font-semibold text-white" : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"}`}>
        {icon && <span className={`flex h-7 w-7 items-center justify-center rounded-lg text-sm ${on ? "bg-gradient-to-br from-violet-500 to-orange-500 text-white" : "bg-white/[0.05]"}`}>{icon}</span>}
        {label}
      </Link>
    );
  };
  return (
    <nav className="flex h-full flex-col gap-1">
      {MAIN.map(([h, l, i]) => item(h, l, i))}
      <div className="mt-8 px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-600">Insights</div>
      {INSIGHTS.map(([h, l]) => item(h, l))}
    </nav>
  );
}
