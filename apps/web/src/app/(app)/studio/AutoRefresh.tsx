"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** While a reel is generating, refresh the page every 10 s to show progress. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), 10_000);
    return () => clearInterval(id);
  }, [router]);
  return <div className="rounded-xl bg-orange-500/10 px-4 py-2 text-sm text-orange-300">A reel is generating… this page updates automatically.</div>;
}
