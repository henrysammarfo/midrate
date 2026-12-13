import { describe, it, expect } from "vitest";
import { pegChip, authorityChips, liquidityChip, lossChip, lookAlikeChip, slippageOk } from "../lib/risk";
import { hits } from "../lib/alerts";

describe("risk chips", () => {
  it("peg levels", () => {
    expect(pegChip(0.1, 0.3).level).toBe("ok");
    expect(pegChip(1, 1).level).toBe("watch");
    expect(pegChip(3.2, 3.9).level).toBe("high");
    expect(pegChip(null, null).level).toBe("watch");
  });
  it("explains freeze authority as normal, not a trap", () => {
    const c = authorityChips("6FF2", "Hy91", "Circle");
    expect(c[0].level).toBe("info");
    expect(c[0].detail).toMatch(/normal for regulated stablecoins/);
    expect(authorityChips(null, null, "X")[0].level).toBe("ok");
  });
  it("thin pool and loss levels", () => {
    expect(liquidityChip(446000).level).toBe("ok");
    expect(liquidityChip(9278).level).toBe("high");
    expect(liquidityChip(null).level).toBe("high");
    expect(lossChip(0.05).level).toBe("ok");
    expect(lossChip(3.1).level).toBe("high");
    expect(lossChip(null).level).toBe("high");
    expect(lossChip(-0.1).title).toMatch(/Better/);
  });
  it("look-alike chip names the biggest fake", () => {
    const c = lookAlikeChip("EURC", [{ name: "EURC / USDC", mint: "F5dpFGbZ64McLV98THWU2sWDhu75p54WssDKSKRXGtMu", liquidityUsd: 460500059 }])!;
    expect(c.level).toBe("high");
    expect(c.detail).toContain("460,500,059");
    expect(lookAlikeChip("EURC", [])).toBeNull();
  });
  it("slippage cap is 0.1% to 1%", () => {
    expect(slippageOk(100)).toBe(true); expect(slippageOk(101)).toBe(false); expect(slippageOk(5)).toBe(false); expect(slippageOk(50.5)).toBe(false); expect(slippageOk("50")).toBe(false);
  });
});

describe("alerts", () => {
  it("hit when loss is at or under the threshold", () => {
    expect(hits(0.1, 10)).toBe(true); expect(hits(0.11, 10)).toBe(false); expect(hits(-0.2, 5)).toBe(true); expect(hits(null, 500)).toBe(false);
  });
});
