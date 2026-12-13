// Day-one live check (Bible section 3). Prints a table; never prints the key.
import { readFileSync } from "node:fs";
import { PAIRS, USDC_MINT } from "../lib/pairs.ts";
const key = process.env.COINGECKO_API_KEY || process.env.COINGECKO_DEMO_API_KEY || "";
const CG = "https://api.coingecko.com/api/v3";
const cg = async (p: string) => { const r = await fetch(CG + p, { headers: { "x-cg-demo-api-key": key, accept: "application/json" } }); if (!r.ok) throw new Error(p + " " + r.status); return r.json(); };
const rpc = async (method: string, params: unknown[]) => (await (await fetch(process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json()).result;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const out: any = { at: new Date().toISOString(), pairs: [] };
const ex = await cg("/exchange_rates");
const usd = ex.rates.usd.value;
out.missing = PAIRS.filter((p) => !ex.rates[p.code]).map((p) => p.code);
const sp = await cg("/simple/price?ids=usd-coin&vs_currencies=" + PAIRS.map((p) => p.code).join(",") + ",usd");
for (const p of PAIRS) {
  const fair = ex.rates[p.code].value / usd;
  const t = await cg("/onchain/networks/solana/tokens/" + p.mint + "?include=top_pools");
  const pools = (t.included || []).map((x: any) => ({ id: x.attributes.address, name: x.attributes.name, dex: x.relationships?.dex?.data?.id, liq: Number(x.attributes.reserve_in_usd), vol: Number(x.attributes.volume_usd?.h24) })).sort((a: any, b: any) => b.liq - a.liq);
  const acc = await rpc("getAccountInfo", [p.mint, { encoding: "jsonParsed" }]);
  const info = acc?.value?.data?.parsed?.info || {};
  const q: any = {};
  for (const usdAmt of [500, 20000]) {
    await sleep(2200);
    const r = await fetch("https://api.jup.ag/swap/v1/quote?inputMint=" + USDC_MINT + "&outputMint=" + p.mint + "&amount=" + usdAmt * 1e6 + "&slippageBps=100");
    const j: any = await r.json().catch(() => ({}));
    q[usdAmt] = r.ok && j.outAmount ? { out: Number(j.outAmount) / 10 ** info.decimals, impact: Number(j.priceImpactPct), route: (j.routePlan || []).map((s: any) => s.swapInfo.label).join(">") } : { error: r.status + " " + (j.error || j.errorCode || "") };
  }
  const row: any = { code: p.code, fair, usdcFair: sp["usd-coin"][p.code], decimals: info.decimals, owner: acc?.value?.owner, freeze: info.freezeAuthority, mintAuth: info.mintAuthority, topPools: pools.slice(0, 3) };
  for (const a of [500, 20000]) { const v = q[a]; row["q" + a] = v; if (v.out) row["loss" + a] = (1 - v.out / (a * fair)) * 100; }
  out.pairs.push(row);
}
const s = await cg("/onchain/search/pools?query=EURC&network=solana");
out.eurcSearch = (s.data || []).slice(0, 8).map((x: any) => ({ name: x.attributes.name, liq: Number(x.attributes.reserve_in_usd), base: x.relationships?.base_token?.data?.id, quote: x.relationships?.quote_token?.data?.id }));
console.log(JSON.stringify(out, null, 1));
