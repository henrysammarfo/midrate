import "server-only";
import { env } from "./env";
import { PRIORITY_CAP } from "./balance";

// Jupiter Swap API. Keyless is 0.5 requests a second, a free key is 1 a second: one queue per server process.
const BASE = "https://api.jup.ag/swap/v1";
const gap = () => (env.jupiterKey ? 1100 : 2100);
let chain: Promise<unknown> = Promise.resolve();
let last = 0;

function queued<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(async () => {
    const wait = last + gap() - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    return fn();
  });
  chain = run.catch(() => {});
  return run;
}
const headers = (): Record<string, string> => (env.jupiterKey ? { "x-api-key": env.jupiterKey } : {});

export type JupQuote = { inputMint: string; outputMint: string; inAmount: string; outAmount: string; otherAmountThreshold: string; slippageBps: number; priceImpactPct: string; routePlan: { swapInfo: { label: string; inputMint: string; outputMint: string; feeAmount: string; feeMint: string } ; percent: number }[]; [k: string]: unknown };

export async function quote(inputMint: string, outputMint: string, amountAtoms: bigint, slippageBps = 100): Promise<JupQuote | null> {
  return queued(async () => {
    const u = BASE + "/quote?inputMint=" + inputMint + "&outputMint=" + outputMint + "&amount=" + amountAtoms.toString() + "&slippageBps=" + slippageBps + "&restrictIntermediateTokens=true";
    const r = await fetch(u, { headers: headers(), cache: "no-store", signal: AbortSignal.timeout(12_000) });
    const j: any = await r.json().catch(() => ({}));
    if (r.status === 400 && /route/i.test(String(j.error || j.errorCode || ""))) return null;
    if (!r.ok || !j.outAmount) throw new Error("Jupiter quote " + r.status);
    return j as JupQuote;
  });
}

export async function buildSwap(quoteResponse: JupQuote, userPublicKey: string): Promise<{ swapTransaction: string; lastValidBlockHeight: number; prioritizationFeeLamports?: number }> {
  return queued(async () => {
    const r = await fetch(BASE + "/swap", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers() },
      body: JSON.stringify({ quoteResponse, userPublicKey, dynamicComputeUnitLimit: true, dynamicSlippage: false, prioritizationFeeLamports: { priorityLevelWithMaxLamports: { maxLamports: Number(PRIORITY_CAP), priorityLevel: "medium" } } }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok || !j.swapTransaction) throw new Error("Jupiter swap " + r.status);
    return j;
  });
}
