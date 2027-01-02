"use client";
import { useTransition } from "react";
import { deleteReels } from "@/app/(app)/jee/actions";

/** Deletes reels for good, after a question. "back" = where to go afterwards (the reel's own page is gone). */
export function DeleteReels({ ids, label = "Delete", back, className = "btn-ghost text-xs text-red-200" }: { ids: string[]; label?: string; back?: string; className?: string }) {
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      disabled={busy || !ids.length}
      className={className}
      onClick={() => {
        const what = ids.length === 1 ? "this reel" : `these ${ids.length} reels`;
        if (confirm(`Delete ${what} for good? The video${ids.length === 1 ? "" : "s"} cannot be brought back. Posts already on Instagram stay there.`)) start(() => deleteReels(ids, back));
      }}
    >
      {busy ? "Deleting…" : label}
    </button>
  );
}
