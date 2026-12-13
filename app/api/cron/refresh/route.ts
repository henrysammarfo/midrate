import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { db, schema } from "@/lib/db";
import { fairRates, ratesTable, mintInfo, pools, peg, refreshCurves } from "@/lib/market";
import { evaluate } from "@/lib/alerts";
import { reconcileAll } from "@/lib/swaps";
import { recentlyVisited } from "@/lib/visit";
import { PAIRS } from "@/lib/pairs";
import { env } from "@/lib/env";
import { fail } from "@/lib/http";
export const dynamic = "force-dynamic";
function authed(req: Request) {
  const got = Buffer.from(req.headers.get("authorization") || ""), want = Buffer.from("Bearer " + env.cronSecret);
  return env.cronSecret.length >= 16 && got.length === want.length && timingSafeEqual(got, want);
}
// Called by the two scheduled Netlify functions. Warms caches (each source keeps its own time limit) and checks alerts.
export async function POST(req: Request) {
  if (!authed(req)) return NextResponse.json({ error: "no" }, { status: 401 });
  const startedAt = Date.now();
  const job = new URL(req.url).searchParams.get("job");
  try {
    const d = await db();
    if (job === "alerts") {
      const rows = await d.select().from(schema.alerts);
      const r = await evaluate(rows);
      const sw = await reconcileAll();
      return NextResponse.json({ checked: r.length, hits: r.filter((x) => x.hitNow).length, swapsChecked: sw.checked, swapsRecorded: sw.recorded });
    }
    const fr = await fairRates();
    for (const p of PAIRS) {
      await d.insert(schema.fairRates).values({ code: p.code, rate: fr.rates[p.code].fair, source: "coingecko:/exchange_rates", fetchedAt: new Date(fr.sources[0].fetchedAt) });
      const [mi, pl] = await Promise.all([mintInfo(p.mint), pools(p)]);
      await d.insert(schema.pairs).values({ code: p.code, mint: p.mint, decimals: mi.value.decimals, issuer: p.issuer, mainPool: pl.main?.address ?? null })
        .onConflictDoUpdate({ target: schema.pairs.code, set: { decimals: mi.value.decimals, mainPool: pl.main?.address ?? null } });
    }
    for (const p of PAIRS) { if (Date.now() - startedAt > 12_000) break; await peg(p.code).catch(() => {}); } // Coingecko-backed, cached for hours
    if (!(await recentlyVisited())) return NextResponse.json({ ok: true, idle: true, note: "no visitors in 6 hours; curve refresh skipped to save compute", ms: Date.now() - startedAt });
    const refreshed = await refreshCurves(startedAt); // the slow part: 6 Jupiter quotes per pair, oldest pair first
    const t = await ratesTable();
    return NextResponse.json({ ok: true, rows: t.rows.length, curvesRefreshed: refreshed, warming: t.rows.filter((r: any) => r.warming).length, ms: Date.now() - startedAt });
  } catch (e) { return fail(e); }
}
