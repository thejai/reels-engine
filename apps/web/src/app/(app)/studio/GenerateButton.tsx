"use client";
import { useFormStatus } from "react-dom";

export function GenerateButton() {
  const { pending } = useFormStatus();
  return (
    <button className="btn w-full" disabled={pending}>
      {pending ? (
        <>
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-950 border-t-transparent" /> Queuing…
        </>
      ) : (
        "Generate reel ✦"
      )}
    </button>
  );
}
