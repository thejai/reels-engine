import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { __reelsPool?: pg.Pool };
export const pool =
  globalForDb.__reelsPool ?? new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgresql://reels:reels@localhost:5432/reels" });
globalForDb.__reelsPool = pool;

export const db = drizzle(pool, { schema });
export * as schema from "./schema";

