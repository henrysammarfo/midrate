import { describe, it, expect } from "vitest";
import { PAIRS, isAllowedMint, lookAlikeOf, pairByCode, pairByMint, USDC_MINT } from "../lib/pairs";
const FAKE = "F5dpFGbZ64McLV98THWU2sWDhu75p54WssDKSKRXGtMu";
describe("allowlist", () => {
  it("has exactly the five checked mints", () => {
    expect(PAIRS.map((p) => p.code)).toEqual(["eur", "chf", "gbp", "mxn", "sgd"]);
    expect(pairByCode("EUR")?.mint).toBe("HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr");
  });
  it("rejects the look-alike EURC mint F5dp...", () => {
    expect(isAllowedMint(FAKE)).toBe(false);
    expect(pairByMint(FAKE)).toBeUndefined();
    expect(isAllowedMint("HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr")).toBe(true);
  });
  it("rejects junk", () => {
    for (const x of [null, 1, "", "0OIl", "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr ", "' or 1=1 --"]) expect(isAllowedMint(x)).toBe(false);
  });
  it("flags a token named like ours with a different mint", () => {
    expect(lookAlikeOf("EURC", FAKE)?.code).toBe("eur");
    expect(lookAlikeOf("eurc", FAKE)?.code).toBe("eur");
    expect(lookAlikeOf("EURC", "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr")).toBeUndefined();
    expect(lookAlikeOf("USDC", USDC_MINT)).toBeUndefined();
    expect(lookAlikeOf("SOL", FAKE)).toBeUndefined();
  });
});
