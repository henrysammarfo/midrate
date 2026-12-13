// Pure maths. Every number Midrate shows comes through these functions (unit-tested in tests/fair.test.ts).

/** Coingecko /exchange_rates gives every currency per 1 BTC. Fair USD -> X = rates[x] / rates[usd]. */
export function fairFromBtcRates(rates: Record<string, { value: number }>, code: string): number {
  const x = rates[code]?.value, usd = rates.usd?.value;
  if (!(x > 0) || !(usd > 0)) throw new Error("missing rate " + code);
  return x / usd;
}

/** Atoms (integer string) to a decimal number. Decimals come from chain. */
export function fromAtoms(atoms: string | bigint, decimals: number): number {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) throw new Error("bad decimals");
  const a = BigInt(atoms);
  const base = 10n ** BigInt(decimals);
  return Number(a / base) + Number(a % base) / Number(base);
}

export function toAtoms(amount: number, decimals: number): bigint {
  if (!(amount > 0) || !Number.isFinite(amount)) throw new Error("bad amount");
  const [w, f = ""] = amount.toFixed(decimals).split(".");
  return BigInt(w) * 10n ** BigInt(decimals) + BigInt((f + "0".repeat(decimals)).slice(0, decimals) || "0");
}

/** Midrate loss = (fair_out - route_out) / fair_out. Negative means the route beat our fair rate. */
export function loss(amountUsd: number, fairRate: number, routeOut: number) {
  const fairOut = amountUsd * fairRate;
  const lostLocal = fairOut - routeOut;
  const pct = (lostLocal / fairOut) * 100;
  return { fairOut, routeOut, lostLocal, lostUsd: lostLocal / fairRate, pct, bps: pct * 100, rate: routeOut / amountUsd };
}

/** Gap between two fair-rate sources, in percent of the first. */
export function gapPct(a: number, b: number): number {
  return ((b - a) / a) * 100;
}

export type CurvePoint = { usd: number; pct: number | null };

/** Linear interpolation of loss % at a size from measured points (sizes ascending). Null outside a routed range. */
export function lossAt(points: CurvePoint[], usd: number): number | null {
  const pts = points.filter((p) => p.pct !== null) as { usd: number; pct: number }[];
  if (!pts.length) return null;
  if (usd <= pts[0].usd) return pts[0].pct;
  for (let i = 1; i < pts.length; i++) {
    if (usd <= pts[i].usd) {
      const a = pts[i - 1], b = pts[i];
      return a.pct + ((usd - a.usd) / (b.usd - a.usd)) * (b.pct - a.pct);
    }
  }
  return null; // bigger than the largest size that had a route
}

/** Split suggestion: if doing it in n parts (spaced out so pools can refill) is clearly cheaper, say so. Our estimate. */
export function splitSuggestion(points: CurvePoint[], usd: number) {
  const whole = lossAt(points, usd);
  if (whole === null || whole < 0.25) return null;
  for (const n of [2, 4]) {
    const part = lossAt(points, usd / n);
    if (part !== null && part < whole * 0.7) return { parts: n, partUsd: usd / n, partPct: part, wholePct: whole, savedUsd: (usd * (whole - part)) / 100 };
  }
  return null;
}

/** A stablecoin's value in its own currency: token price in USD x currency units per USD. 1.0 = holding its value. */
export function pegValue(tokenUsd: number, fiatPerUsd: number): number {
  return tokenUsd * fiatPerUsd;
}

/** Biggest drift from 1.0 in a window, in percent (signed, the larger side). */
export function maxDrift(values: number[]): number {
  let worst = 0;
  for (const v of values) {
    const d = (v - 1) * 100;
    if (Math.abs(d) > Math.abs(worst)) worst = d;
  }
  return worst;
}

/** Nearest value at or before time t from a sorted [t, v] series. */
export function valueAt(series: [number, number][], t: number): number | null {
  let lo = 0, hi = series.length - 1, best: number | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (series[mid][0] <= t) { best = series[mid][1]; lo = mid + 1; } else hi = mid - 1;
  }
  return best ?? (series.length ? series[0][1] : null);
}
