import { describe, it, expect } from "vitest";
import { parseAsk } from "../lib/parse";
describe("plain request parser", () => {
  it.each([
    ["turn $2,000 into euros", 2000, "eur"], ["500 pesos", 500, "mxn"], ["$20k to pounds", 20000, "gbp"], ["1500.50 into Swiss francs", 1500.5, "chf"], ["100 singapore dollars", 100, "sgd"], ["swap 300", 300, null], ["euros", null, "eur"],
  ])("%s", (t, usd, code) => { const r = parseAsk(t as string); expect(r.usd).toBe(usd); expect(r.code).toBe(code); });
  it("ignores junk safely", () => { expect(parseAsk("<script>")).toEqual({ usd: null, code: null }); expect(parseAsk("x".repeat(10000)).usd).toBeNull(); });
});
