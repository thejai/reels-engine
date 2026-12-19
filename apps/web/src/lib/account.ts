import { db, schema } from "@reels/db";
import { asc, eq } from "drizzle-orm";
import { cookies } from "next/headers";

/** Accounts list + the one picked in the header switcher (cookie). */
export async function currentAccount() {
  const accounts = await db.select().from(schema.igAccounts).orderBy(asc(schema.igAccounts.username));
  const picked = (await cookies()).get("account")?.value;
  const account = accounts.find((a) => a.id === picked) ?? accounts[0] ?? null;
  return { accounts, account };
}

export async function strategyFor(accountId: string) {
  return db.query.accountStrategy.findFirst({ where: eq(schema.accountStrategy.accountId, accountId) });
}
