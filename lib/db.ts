import "server-only";
import { env } from "./env";
import { MIGRATION } from "./migrate.sql";
import * as schema from "./schema";

// Neon in production (DATABASE_URL=postgres://...); an embedded Postgres (PGlite) on disk for local runs.
type DB = any;
let dbPromise: Promise<DB> | null = null;

async function open(): Promise<DB> {
  const url = env.databaseUrl;
  if (url.startsWith("pglite:")) {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const dir = url.slice("pglite:".length);
    (await import("node:fs")).mkdirSync(dir, { recursive: true });
    const client = new PGlite(dir);
    for (const q of MIGRATION) await client.exec(q);
    return drizzle(client, { schema });
  }
  const { neon } = await import("@neondatabase/serverless");
  const { drizzle } = await import("drizzle-orm/neon-http");
  const sql = neon(url);
  for (const q of MIGRATION) await sql.query(q);
  return drizzle(sql, { schema });
}

export function db(): Promise<DB> {
  if (!dbPromise) dbPromise = open().catch((e) => { dbPromise = null; throw e; });
  return dbPromise;
}
export { schema };
