import "server-only";
import { db, schema } from "./db";
import { peek } from "./cache";
/** Remember that someone is using the site, at most once a minute. The scheduled job only spends compute on rate refreshes while people are around. */
export async function touchVisit(): Promise<void> {
  try {
    const p = await peek("visit:last");
    if (p && p.ageMs < 60_000) return;
    const d = await db(); const now = new Date();
    await d.insert(schema.cache).values({ key: "visit:last", value: { at: now.toISOString() } as any, fetchedAt: now }).onConflictDoUpdate({ target: schema.cache.key, set: { value: { at: now.toISOString() } as any, fetchedAt: now } });
  } catch { /* never block a request on this */ }
}
export async function recentlyVisited(withinMs = 6 * 3600_000): Promise<boolean> { const p = await peek("visit:last"); return !!p && p.ageMs < withinMs; }
