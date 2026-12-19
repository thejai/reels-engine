"use client";
import { useRouter } from "next/navigation";

export function AccountSwitcher({ accounts, current }: { accounts: { id: string; username: string }[]; current?: string }) {
  const router = useRouter();
  return (
    <select
      className="input w-56"
      value={current}
      onChange={(e) => {
        document.cookie = `account=${e.target.value}; path=/; max-age=31536000`;
        router.refresh();
      }}
    >
      {accounts.map((a) => (
        <option key={a.id} value={a.id}>@{a.username}</option>
      ))}
    </select>
  );
}
