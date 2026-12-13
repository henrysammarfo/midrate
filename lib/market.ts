import "server-only";
import { and, desc, eq, gt } from "drizzle-orm";
import { PAIRS, USDC_MINT, pairByCode, lookAlikeOf, type Pair } from "./pairs";
import { exchangeRates, usdcSimple, tokenWithPools, poolOhlcvHour, usdcChart, searchPools } from "./coingecko";
import { quote as jupQuote } from "./jupiter";
import { rpc } from "./rpc";
import { cached, peek } from "./cache";
import { db, schema } from "./db";
import { fairFromBtcRates, fromAtoms, toAtoms, loss, gapPct, lossAt, splitSuggestion, pegValue, maxDrift, valueAt, type CurvePoint } from "./fair";
import { authorityChips, liquidityChip, lookAlikeChip, lossChip, pegChip, type Chip, type LookAlike } from "./risk";

export const SIZES = [100, 500, 2000, 5000, 10000, 20000];
export type Source = { label: string; url: string; fetchedAt: string };
const CG_ATTR = "Data by Coingecko API";

export async function mintInfo(mint: string) {
  return cached("rpc:mint:" + mint, 24 * 3600_000, async () => {
    const r = await rpc<any>("getAccountInfo", [mint, { encoding: "jsonParsed" }]);
    const info = r?.value?.data?.parsed?.info;
    if (!info || typeof info.decimals !== "number") throw new Error("mint not found on chain");
    return { decimals: info.decimals as number, freeze: (info.freezeAuthority ?? null) as string | null, mintAuth: (info.mintAuthority ?? null) as string | null, program: r.value.owner as string };
  });
}

export async function fairRates() {
  const [ex, sp] = await Promise.all([exchangeRates(), usdcSimple(PAIRS.map((p) => p.code))]);
  const out: Record<string, { fair: number; usdcCross: number | null; gapPct: number | null }> = {};
  const usdc = sp.value["usd-coin"] || {};
  for (const p of PAIRS) {
    const fair = fairFromBtcRates(ex.value.rates, p.code);
    const cross = usdc[p.code] && usdc.usd ? usdc[p.code] / usdc.usd : null;
    out[p.code] = { fair, usdcCross: cross, gapPct: cross ? gapPct(fair, cross) : null };
  }
  const sources: Source[] = [
    { label: CG_ATTR + " /exchange_rates (fair rate)", url: "https://www.coingecko.com/en/api", fetchedAt: ex.fetchedAt },
    { label: CG_ATTR + " /simple/price usd-coin (cross-check)", url: "https://www.coingecko.com/en/coins/usdc", fetchedAt: sp.fetchedAt },
  ];
  return { rates: out, sources, stale: ex.stale || sp.stale };
}

export async function pools(p: Pair) {
  const t = await tokenWithPools(p.mint);
  const list = (t.value.included || []).filter((x: any) => x.type === "pool").map((x: any) => ({
    address: String(x.attributes.address), name: String(x.attributes.name), dex: String(x.relationships?.dex?.data?.id || ""),
    liquidityUsd: Number(x.attributes.reserve_in_usd) || 0, volume24Usd: Number(x.attributes.volume_usd?.h24) || 0,
    quoteIsUsdc: [x.relationships?.base_token?.data?.id, x.relationships?.quote_token?.data?.id].includes("solana_" + USDC_MINT),
  })).sort((a: any, b: any) => b.liquidityUsd - a.liquidityUsd);
  const main = list.find((x: any) => x.quoteIsUsdc && x.liquidityUsd > 1000) || list[0] || null;
  const tokenUsd = Number(t.value.data?.attributes?.price_usd) || null;
  return { list, main, tokenUsd, fetchedAt: t.fetchedAt };
}

async function saveQuote(p: Pair, usd: number, q: any, out: number, fairOut: number) {
  const id = crypto.randomUUID();
  const d = await db();
  await d.insert(schema.quotes).values({ id, pair: p.code, sizeUsd: usd, outAmount: out, priceImpact: Number(q.priceImpactPct) || 0, routeLabel: routeLabel(q), fairOut, raw: q, fetchedAt: new Date() });
  return id;
}
const routeLabel = (q: any) => (q.routePlan || []).map((s: any) => s.swapInfo?.label).filter(Boolean).join(" > ");

function poolFees(q: any, outMint: string, outDecimals: number) {
  let usdcFee = 0, localFee = 0;
  for (const s of q.routePlan || []) {
    const fee = BigInt(s.swapInfo?.feeAmount || "0");
    if (s.swapInfo?.feeMint === USDC_MINT) usdcFee += fromAtoms(fee, 6);
    else if (s.swapInfo?.feeMint === outMint) localFee += fromAtoms(fee, outDecimals);
  }
  return { usdcFee, localFee };
}

/** One live quote at the user's amount. Stored so the swap is built from exactly what was shown. */
export async function liveQuote(code: string, usd: number, slippageBps = 100) {
  const p = pairByCode(code);
  if (!p) throw new Error("unknown currency");
  const [mi, fr] = await Promise.all([mintInfo(p.mint), fairRates()]);
  const fair = fr.rates[p.code].fair;
  const d = await db();
  // Reuse a quote for the same pair and size from the last 20 s to protect the shared rate limit.
  const [recent] = await d.select().from(schema.quotes).where(and(eq(schema.quotes.pair, p.code), eq(schema.quotes.sizeUsd, usd), gt(schema.quotes.fetchedAt, new Date(Date.now() - 20_000)))).orderBy(desc(schema.quotes.fetchedAt)).limit(1);
  let q: any, id: string, fetchedAt: string;
  if (recent && (recent.raw as any).slippageBps === slippageBps) { q = recent.raw; id = recent.id; fetchedAt = new Date(recent.fetchedAt).toISOString(); }
  else {
    q = await jupQuote(USDC_MINT, p.mint, toAtoms(usd, 6), slippageBps);
    if (!q) return { code: p.code, usd, fair, route: null, chip: lossChip(null), sources: fr.sources };
    const out = fromAtoms(q.outAmount, mi.value.decimals);
    id = await saveQuote(p, usd, q, out, usd * fair); fetchedAt = new Date().toISOString();
  }
  const out = fromAtoms(q.outAmount, mi.value.decimals);
  const minOut = fromAtoms(q.otherAmountThreshold, mi.value.decimals);
  const l = loss(usd, fair, out);
  return {
    code: p.code, usd, fair, quoteId: id,
    route: { out, minOut, rate: l.rate, label: routeLabel(q), priceImpactPct: Number(q.priceImpactPct) * 100, slippageBps: q.slippageBps, fees: poolFees(q, p.mint, mi.value.decimals), fetchedAt },
    loss: l, chip: lossChip(l.pct),
    sources: [...fr.sources, { label: "Jupiter Swap API route (Solana pools)", url: "https://dev.jup.ag/docs/swap", fetchedAt }],
  };
}

/** A saved cost curve is shown as live for 40 minutes, then flagged old. The scheduled job (every 10 minutes while people visit) rebuilds the two oldest pairs, so every pair is rebuilt about every 30 minutes. */
export const CURVE_FRESH_MS = 40 * 60_000;
const CURVE_HARD_MS = 24 * 3600_000; // an older copy is still served instantly (labelled old); only a pair with nothing saved is built live

async function buildCurve(p: Pair, deadline = Infinity) {
  const [mi, fr] = await Promise.all([mintInfo(p.mint), fairRates()]);
  const fair = fr.rates[p.code].fair;
  const pts: { usd: number; out: number | null; pct: number | null; route: string | null }[] = [];
  for (const usd of SIZES) {
    if (Date.now() > deadline) throw new Error("curve build ran out of time");
    const q = await jupQuote(USDC_MINT, p.mint, toAtoms(usd, 6), 100);
    if (!q) { pts.push({ usd, out: null, pct: null, route: null }); continue; }
    const out = fromAtoms(q.outAmount, mi.value.decimals);
    pts.push({ usd, out, pct: loss(usd, fair, out).pct, route: routeLabel(q) });
  }
  return { fair, points: pts };
}
type CurveValue = { fair: number; points: { usd: number; out: number | null; pct: number | null; route: string | null }[] };
const curveOut = (p: Pair, v: CurveValue, fetchedAt: string, stale: boolean, sources: Source[]) => ({ code: p.code, ...v, fetchedAt, stale: stale || Date.now() - new Date(fetchedAt).getTime() > CURVE_FRESH_MS, sources });

/** Cost by size for the pages: served from the saved copy. Builds live only if there is nothing saved (first ever load, or the schedule stopped). */
export async function curve(code: string) {
  const p = pairByCode(code);
  if (!p) throw new Error("unknown currency");
  const fr = await fairRates();
  const c = await cached<CurveValue>("curve:" + p.code, CURVE_HARD_MS, () => buildCurve(p));
  return curveOut(p, c.value, c.fetchedAt, c.stale, [...fr.sources, { label: "Jupiter Swap API routes at 6 sizes", url: "https://dev.jup.ag/docs/swap", fetchedAt: c.fetchedAt }]);
}
/** Only what is saved, never calls Jupiter. Null if nothing is saved yet. */
export async function curvePeek(code: string) {
  const p = pairByCode(code);
  if (!p) throw new Error("unknown currency");
  const c = await peek<CurveValue>("curve:" + p.code);
  return c ? curveOut(p, c.value, c.fetchedAt, false, []) : null;
}
/** Used by the scheduled job: rebuild the oldest curves first, as many as fit in the time budget. */
export async function refreshCurves(startedAt: number, budgetMs = 27_000, perPairMs = 13_000, minAgeMs = 4 * 60_000) {
  const ages = await Promise.all(PAIRS.map(async (p) => ({ p, age: (await peek("curve:" + p.code))?.ageMs ?? Infinity })));
  ages.sort((a, b) => b.age - a.age);
  const done: string[] = [];
  for (const x of ages) {
    if (x.age < minAgeMs) continue;
    if (Date.now() - startedAt + perPairMs > budgetMs) break;
    try { await cached("curve:" + x.p.code, 0, () => buildCurve(x.p, startedAt + budgetMs + 1500)); done.push(x.p.code); } catch { /* try again next run; the old copy keeps serving */ }
  }
  return done;
}

export async function lookAlikes(p: Pair): Promise<{ list: LookAlike[]; fetchedAt: string }> {
  const s = await searchPools(p.symbol);
  const seen = new Map<string, LookAlike>();
  for (const x of s.value.data || []) {
    const name = String(x.attributes?.name || "");
    const [baseSym, quoteSym] = name.split(" / ");
    const ids = [x.relationships?.base_token?.data?.id, x.relationships?.quote_token?.data?.id].map((v: string) => String(v || "").replace(/^solana_/, ""));
    [baseSym, quoteSym].forEach((sym, i) => {
      if (!sym || !ids[i]) return;
      const clean = sym.split(" ")[0];
      if (lookAlikeOf(clean, ids[i])?.code === p.code) {
        const prev = seen.get(ids[i]);
        const liq = Number(x.attributes?.reserve_in_usd) || 0;
        if (!prev || prev.liquidityUsd < liq) seen.set(ids[i], { name, mint: ids[i], liquidityUsd: liq });
      }
    });
  }
  return { list: [...seen.values()], fetchedAt: s.fetchedAt };
}

/** Is the coin holding its value? Hourly candles for its main pool (30 days) x currency per USD over the same hours. */
export async function peg(code: string) {
  const p = pairByCode(code);
  if (!p) throw new Error("unknown currency");
  const [pl, mi] = await Promise.all([pools(p), mintInfo(p.mint)]);
  const sources: Source[] = [{ label: CG_ATTR + " onchain token and top pools", url: "https://www.geckoterminal.com/solana/tokens/" + p.mint, fetchedAt: pl.fetchedAt }];
  let series: { t: number; v: number }[] = [];
  if (pl.main) {
    const [o, cf, cu] = await Promise.all([poolOhlcvHour(pl.main.address, p.mint), usdcChart(p.code), usdcChart("usd")]);
    const list: number[][] = o.value?.data?.attributes?.ohlcv_list || [];
    const fiat = cf.value.prices, usdp = cu.value.prices;
    series = list.map((c) => {
      const t = c[0] * 1000;
      const a = valueAt(fiat, t), b = valueAt(usdp, t);
      return a && b ? { t, v: pegValue(c[4], a / b) } : null;
    }).filter(Boolean).sort((x: any, y: any) => x.t - y.t) as { t: number; v: number }[];
    sources.push({ label: CG_ATTR + " onchain hourly candles (" + pl.main.name + ")", url: "https://www.geckoterminal.com/solana/pools/" + pl.main.address, fetchedAt: o.fetchedAt });
    sources.push({ label: CG_ATTR + " usd-coin 30-day chart in " + p.code.toUpperCase() + " and USD", url: "https://www.coingecko.com/en/coins/usdc", fetchedAt: cf.fetchedAt });
  }
  const last = series.at(-1);
  const day = series.filter((s) => s.t > (last?.t ?? 0) - 86400_000).map((s) => s.v);
  const nowPct = last ? (last.v - 1) * 100 : null;
  const drift24 = day.length ? maxDrift(day) : null, drift30 = series.length ? maxDrift(series.map((s) => s.v)) : null;
  const la = await lookAlikes(p);
  sources.push({ label: CG_ATTR + " onchain pool search for " + p.symbol, url: "https://www.geckoterminal.com/solana/pools?q=" + p.symbol, fetchedAt: la.fetchedAt });
  const chips: Chip[] = [pegChip(nowPct, drift30), liquidityChip(pl.main?.liquidityUsd ?? null), ...authorityChips(mi.value.freeze, mi.value.mintAuth, p.issuer)];
  const lac = lookAlikeChip(p.symbol, la.list);
  if (lac) chips.push(lac);
  sources.push({ label: "Solana mainnet RPC: mint account (decimals, freeze and mint authority)", url: "https://solscan.io/token/" + p.mint, fetchedAt: mi.fetchedAt });
  const step = Math.max(1, Math.floor(series.length / 120));
  return {
    code: p.code, symbol: p.symbol, mint: p.mint, decimals: mi.value.decimals,
    mainPool: pl.main, pools: pl.list.slice(0, 5), lookAlikes: la.list,
    nowPct, drift24, drift30, spark: series.filter((_, i) => i % step === 0 || i === series.length - 1).map((s) => [s.t, Number(s.v.toFixed(6))]),
    chips, sources,
  };
}

let tableMemo: { at: number; p: Promise<any> } | null = null;
/** The whole table is rebuilt from the database caches at most every 30 s per server instance. */
export function ratesTable() {
  if (tableMemo && Date.now() - tableMemo.at < 30_000) return tableMemo.p;
  const p = buildRatesTable();
  tableMemo = { at: Date.now(), p };
  p.catch(() => { tableMemo = null; });
  return p;
}

async function buildRatesTable() {
  const fr = await fairRates();
  const rows = [];
  for (const p of PAIRS) {
    const [c, pg] = await Promise.all([curvePeek(p.code), peg(p.code)]);
    const pts = (c?.points ?? []) as CurvePoint[];
    rows.push({
      code: p.code, symbol: p.symbol, currency: p.currency, flag: p.flag, issuer: p.issuer, mint: p.mint,
      fair: fr.rates[p.code].fair, usdcCross: fr.rates[p.code].usdcCross, gapPct: fr.rates[p.code].gapPct,
      best500: c?.points.find((x) => x.usd === 500)?.out ?? null, loss500: lossAt(pts, 500), loss20k: pts.find((x) => x.usd === 20000)?.pct ?? null,
      liquidityUsd: pg.mainPool?.liquidityUsd ?? null, nowPct: pg.nowPct, drift30: pg.drift30, spark: pg.spark, lookAlikes: pg.lookAlikes.length, curveAt: c?.fetchedAt ?? null, warming: !c,
    });
  }
  return { rows, sources: fr.sources, stale: fr.stale, at: new Date().toISOString() };
}

export { splitSuggestion, lossAt };
