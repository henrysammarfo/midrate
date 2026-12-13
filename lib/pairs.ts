// The only tokens Midrate will quote or build a swap for.
// Mints checked live on 13 Dec 2026 (Coingecko onchain + Jupiter). Decimals are read from chain at runtime, never trusted from here.
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export type Pair = {
  code: "eur" | "chf" | "gbp" | "mxn" | "sgd";
  symbol: string;
  name: string;
  currency: string;
  mint: string;
  issuer: string;
  flag: string;
};

export const PAIRS: readonly Pair[] = [
  { code: "eur", symbol: "EURC", name: "Euro Coin", currency: "Euro", mint: "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr", issuer: "Circle", flag: "EU" },
  { code: "chf", symbol: "VCHF", name: "VNX Swiss Franc", currency: "Swiss franc", mint: "AhhdRu5YZdjVkKR3wbnUDaymVQL2ucjMQ63sZ3LFHsch", issuer: "VNX", flag: "CH" },
  { code: "gbp", symbol: "VGBP", name: "VNX British Pound", currency: "British pound", mint: "5H4voZhzySsVvwVYDAKku8MZGuYBC7cXaBKDPW4YHWW1", issuer: "VNX", flag: "GB" },
  { code: "mxn", symbol: "MXNe", name: "Mexican Peso (Etherfuse)", currency: "Mexican peso", mint: "6zYgzrT7X2wi9a9NeMtUvUWLLmf2a8vBsbYkocYdB9wa", issuer: "Etherfuse", flag: "MX" },
  { code: "sgd", symbol: "XSGD", name: "StraitsX Singapore Dollar", currency: "Singapore dollar", mint: "71S9cppWipeUEQDFngYwxjoxB6Sz1MUqX72byLsVYJqy", issuer: "StraitsX", flag: "SG" },
] as const;

export const CODES = PAIRS.map((p) => p.code);

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function pairByCode(code: string): Pair | undefined {
  return PAIRS.find((p) => p.code === String(code).toLowerCase());
}

export function pairByMint(mint: string): Pair | undefined {
  return PAIRS.find((p) => p.mint === mint);
}

/** Accept a mint only if it is exactly one of the allowlisted mints. */
export function isAllowedMint(mint: unknown): boolean {
  return typeof mint === "string" && BASE58.test(mint) && PAIRS.some((p) => p.mint === mint);
}

/** A token whose symbol looks like one of ours but whose mint is not ours. */
export function lookAlikeOf(symbol: string, mint: string): Pair | undefined {
  const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const s = norm(symbol);
  if (!s) return undefined;
  const hit = PAIRS.find((p) => norm(p.symbol) === s || s.startsWith(norm(p.symbol)) || norm(p.symbol).startsWith(s) && s.length >= 3);
  if (!hit || hit.mint === mint || mint === USDC_MINT) return undefined;
  return hit;
}
