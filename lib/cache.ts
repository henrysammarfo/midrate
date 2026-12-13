import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "./db";

export type Cached<T> = { value: T; fetchedAt: string; stale: boolean };
const inflight = new Map<string, Promise<unknown>>();

/** Cache-first: serve from the database while fresh; refetch once when old; serve stale data if the source fails. */
export async function cached<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): Promise<Cached<T>> {
  const d = await db();
  const [row] = await d.select().from(schema.cache).where(eq(schema.cache.key, key)).limit(1);
  const age = row ? Date.now() - new Date(row.fetchedAt).getTime() : Infinity;
  if (row && age < ttlMs) return { value: row.value as T, fetchedAt: new Date(row.fetchedAt).toISOString(), stale: false };
  let p = inflight.get(key) as Promise<T> | undefined;
  if (!p) {
    p = fetcher();
    inflight.set(key, p);
    p.finally(() => inflight.delete(key)).catch(() => {});
  }
  try {
    const value = await p;
    const now = new Date();
    await d.insert(schema.cache).values({ key, value: value as any, fetchedAt: now })
      .onConflictDoUpdate({ target: schema.cache.key, set: { value: value as any, fetchedAt: now } });
    return { value, fetchedAt: now.toISOString(), stale: false };
  } catch (e) {
    if (row) return { value: row.value as T, fetchedAt: new Date(row.fetchedAt).toISOString(), stale: true };
    throw e;
  }
}

/** Read the saved value whatever its age. Never calls the source. */
export async function peek<T>(key: string): Promise<{ value: T; fetchedAt: string; ageMs: number } | null> {
  const d = await db();
  const [row] = await d.select().from(schema.cache).where(eq(schema.cache.key, key)).limit(1);
  if (!row) return null;
  const at = new Date(row.fetchedAt).getTime();
  return { value: row.value as T, fetchedAt: new Date(at).toISOString(), ageMs: Date.now() - at };
}

export async function countCall(source: string): Promise<number> {
  const d = await db();
  const day = new Date().toISOString().slice(0, 10);
  const res = await d.insert(schema.apiBudget).values({ day, source, calls: 1 })
    .onConflictDoUpdate({ target: [schema.apiBudget.day, schema.apiBudget.source], set: { calls: sql`${schema.apiBudget.calls} + 1` } })
    .returning({ calls: schema.apiBudget.calls });
  return res[0]?.calls ?? 1;
}

export async function callsToday(source: string): Promise<number> {
  const d = await db();
  const day = new Date().toISOString().slice(0, 10);
  const rows = await d.select().from(schema.apiBudget).where(sql`${schema.apiBudget.day} = ${day} and ${schema.apiBudget.source} = ${source}`);
  return rows[0]?.calls ?? 0;
}
