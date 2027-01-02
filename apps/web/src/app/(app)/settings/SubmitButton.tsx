"use client";
import { useFormStatus } from "react-dom";

/** Shows progress while the key is saved and tested (can take a few seconds). */
export function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn flex-1" disabled={pending}>
      {pending ? (
        <>
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-950 border-t-transparent" /> Testing…
        </>
      ) : (
        label
      )}
    </button>
  );
}
