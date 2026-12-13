// Plain-words risk chips. Labels are Midrate's own judgement, shown as ours.
export type Level = "ok" | "watch" | "high" | "info";
export type Chip = { id: string; level: Level; title: string; detail: string };

export function pegChip(nowPct: number | null, drift30: number | null): Chip {
  if (nowPct === null) return { id: "peg", level: "watch", title: "Value check unavailable", detail: "Not enough recent trades to check whether this coin is holding its value." };
  const a = Math.max(Math.abs(nowPct), Math.abs(drift30 ?? 0) / 2);
  const lvl: Level = a < 0.5 ? "ok" : a < 2 ? "watch" : "high";
  const words = lvl === "ok" ? "Holding its value" : lvl === "watch" ? "Drifting from its value" : "Off its value";
  return { id: "peg", level: lvl, title: words, detail: "Right now 1 coin trades at " + (100 + nowPct).toFixed(2) + "% of the currency it tracks" + (drift30 !== null ? "; worst gap in 30 days " + drift30.toFixed(2) + "%." : ".") };
}

export function authorityChips(freeze: string | null | undefined, mint: string | null | undefined, issuer: string): Chip[] {
  const out: Chip[] = [];
  if (freeze) out.push({ id: "freeze", level: "info", title: "Issuer can freeze coins", detail: issuer + " can lock these coins in any wallet, for example after a court order. This is normal for regulated stablecoins, but it means the coins are not fully in your control." });
  else out.push({ id: "freeze", level: "ok", title: "No freeze switch", detail: "Nobody can lock these coins in your wallet." });
  if (mint) out.push({ id: "mint", level: "info", title: "Issuer can create coins", detail: issuer + " can make new coins. That is how a stablecoin issues supply; trust rests on " + issuer + " holding the money behind them." });
  return out;
}

export function liquidityChip(liqUsd: number | null): Chip {
  if (liqUsd === null) return { id: "liq", level: "high", title: "No pool found", detail: "Coingecko shows no pool for this coin." };
  const lvl: Level = liqUsd >= 100_000 ? "ok" : liqUsd >= 10_000 ? "watch" : "high";
  return { id: "liq", level: lvl, title: lvl === "ok" ? "Deep main pool" : "Thin main pool", detail: "The biggest pool holds about $" + Math.round(liqUsd).toLocaleString("en-US") + ". Thin pools make big swaps expensive and can move fast." };
}

export function lossChip(pct: number | null): Chip {
  if (pct === null) return { id: "loss", level: "high", title: "No route at this size", detail: "No Solana route can fill this amount right now. Try a smaller amount." };
  const lvl: Level = pct < 0.3 ? "ok" : pct < 1 ? "watch" : "high";
  return { id: "loss", level: lvl, title: pct < 0 ? "Better than the fair rate" : lvl === "ok" ? "Low cost at this size" : lvl === "watch" ? "Noticeable cost" : "Expensive at this size", detail: pct < 0 ? "The route pays slightly more than our fair rate right now." : "You lose about " + pct.toFixed(2) + "% against the fair rate." };
}

export type LookAlike = { name: string; mint: string; liquidityUsd: number };
export function lookAlikeChip(symbol: string, list: LookAlike[]): Chip | null {
  if (!list.length) return null;
  const big = [...list].sort((a, b) => b.liquidityUsd - a.liquidityUsd)[0];
  return { id: "lookalike", level: "high", title: list.length + " look-alike " + symbol + " token" + (list.length > 1 ? "s" : ""), detail: "Pools named like " + symbol + " exist with a different token address (largest shows $" + Math.round(big.liquidityUsd).toLocaleString("en-US") + " \"liquidity\", address " + big.mint.slice(0, 4) + "..." + big.mint.slice(-4) + "). Midrate only quotes the real " + symbol + " address." };
}

export function slippageOk(bps: unknown): bps is number {
  return typeof bps === "number" && Number.isInteger(bps) && bps >= 10 && bps <= 100;
}
