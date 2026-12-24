"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Re-fetch the page every 2.5 s while something is rendering. */
export function LiveRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), 2500);
    return () => clearInterval(t);
  }, [active, router]);
  return null;
}
