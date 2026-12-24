"use client";
import { useState } from "react";

export function CopyButton({ text, label = "Copy caption", className = "" }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
      className={`btn-ghost text-xs ${className}`}
    >
      {done ? "✓ Copied" : label}
    </button>
  );
}
