import "server-only";
import { env } from "./env";
import { cached, callsToday, countCall } from "./cache";

const BASE = "https://api.coingecko.com/api/v3";
const MIN = 60_000, HOUR = 3_600_000;

async function cg<T>(path: string): Promise<T> {
  if (!env.coingeckoKey) throw new Error("Coingecko key missing on server");
  if ((await callsToday("coingecko")) >= env.cgDailyCap) throw new Error("Daily Coingecko budget reached; showing last saved data");
  await countCall("coingecko");
  const r = await fetch(BASE + path, { headers: { "x-cg-demo-api-key": env.coingeckoKey, accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(12_000) });
  if (!r.ok) throw new Error("Coingecko " + r.status);
  return r.json() as Promise<T>;
}

export type ExchangeRates = { rates: Record<string, { name: string; unit: string; value: number; type: string }> };
export const exchangeRates = () => cached("cg:exchange_rates", 20 * MIN, () => cg<ExchangeRates>("/exchange_rates"));
export const usdcSimple = (codes: string[]) => cached("cg:simple:usdc", HOUR, () => cg<Record<string, Record<string, number>>>("/simple/price?ids=usd-coin&vs_currencies=usd," + codes.join(",") + "&include_last_updated_at=true"));
export const tokenWithPools = (mint: string) => cached("cg:token:" + mint, 6 * HOUR, () => cg<any>("/onchain/networks/solana/tokens/" + mint + "?include=top_pools"));
export const tokenInfo = (mint: string) => cached("cg:tokeninfo:" + mint, 24 * HOUR, () => cg<any>("/onchain/networks/solana/tokens/" + mint + "/info"));
export const poolOhlcvHour = (pool: string, mint: string) => cached("cg:ohlcv:" + pool + ":" + mint, 24 * HOUR, () => cg<any>("/onchain/networks/solana/pools/" + pool + "/ohlcv/hour?aggregate=1&limit=720&currency=usd&token=" + mint));
export const usdcChart = (vs: string) => cached("cg:chart:usdc:" + vs, 24 * HOUR, () => cg<{ prices: [number, number][] }>("/coins/usd-coin/market_chart?vs_currency=" + vs + "&days=30"));
export const searchPools = (q: string) => cached("cg:search:" + q, 24 * HOUR, () => cg<any>("/onchain/search/pools?query=" + encodeURIComponent(q) + "&network=solana"));
