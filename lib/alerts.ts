import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "./db";
import { curvePeek, lossAt } from "./market";

/** An alert hits when the cost at its size is at or under its threshold. Uses the cached cost curve (no extra API calls). */
export function hits(lossPct: number | null, thresholdBps: number): boolean {
  return lossPct !== null && lossPct * 100 <= thresholdBps;
}

export async function evaluate(rows: (typeof schema.alerts.$inferSelect)[]) {
  const d = await db();
  const out = [];
  const curves = new Map<string, any>();
  for (const a of rows) {
    if (!curves.has(a.pair)) curves.set(a.pair, await curvePeek(a.pair));
    const c = curves.get(a.pair);
    if (!c) { out.push({ ...a, hitNow: false, checkedAt: null }); continue; } // curve still warming: try again next run
    const pct = lossAt(c.points, a.sizeUsd);
    const hit = hits(pct, a.thresholdBps);
    const set: any = { lastLossBps: pct === null ? null : pct * 100 };
    if (hit) set.lastHitAt = new Date();
    await d.update(schema.alerts).set(set).where(eq(schema.alerts.id, a.id));
    out.push({ ...a, ...set, lastHitAt: hit ? new Date() : a.lastHitAt, hitNow: hit, checkedAt: c.fetchedAt });
  }
  return out;
}
