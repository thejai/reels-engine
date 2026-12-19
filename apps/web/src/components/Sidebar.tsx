"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  ["/overview", "Overview"],
  ["/studio", "Studio ✦"],
  ["/calendar", "Calendar"],
  ["/gallery", "Gallery"],
  ["/working", "What's Working"],
  ["/funnel", "Funnel"],
  ["/accounts", "Accounts"],
  ["/settings", "Settings"],
] as const;

export function Sidebar() {
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-1">
      {NAV.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          className={`rounded-xl px-3 py-2 text-sm ${path.startsWith(href) ? "bg-orange-500/15 font-semibold text-orange-300" : "text-zinc-300 hover:bg-zinc-800"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
