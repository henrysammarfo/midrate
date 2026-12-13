import { describe, it, expect } from "vitest";
import { fairFromBtcRates, fromAtoms, toAtoms, loss, gapPct, lossAt, splitSuggestion, pegValue, maxDrift, valueAt } from "../lib/fair";

describe("fair rate", () => {
  it("divides the currency's BTC rate by the dollar's BTC rate", () => {
    expect(fairFromBtcRates({ usd: { value: 100000 }, eur: { value: 92700 } }, "eur")).toBeCloseTo(0.927, 10);
  });
  it("refuses a missing or zero rate", () => {
    expect(() => fairFromBtcRates({ usd: { value: 1 } }, "eur")).toThrow();
    expect(() => fairFromBtcRates({ usd: { value: 0 }, eur: { value: 1 } }, "eur")).toThrow();
  });
  it("cross-check gap is a percent of the first source", () => { expect(gapPct(0.92, 0.9246)).toBeCloseTo(0.5, 6); });
});

describe("decimals", () => {
  it("reads 6 and 9 decimal tokens exactly", () => {
    expect(fromAtoms("463957560", 6)).toBe(463.95756);
    expect(fromAtoms("9921311821538", 9)).toBeCloseTo(9921.311821538, 9);
    expect(fromAtoms(1n, 9)).toBe(1e-9);
  });
  it("turns dollars into USDC atoms without float drift", () => {
    expect(toAtoms(5, 6)).toBe(5_000_000n);
    expect(toAtoms(20000, 6)).toBe(20_000_000_000n);
    expect(toAtoms(0.1 + 0.2, 6)).toBe(300_000n);
  });
  it("rejects bad input", () => {
    expect(() => toAtoms(-1, 6)).toThrow();
    expect(() => toAtoms(Number.NaN, 6)).toThrow();
    expect(() => fromAtoms("1", 19)).toThrow();
  });
});

describe("loss", () => {
  it("is (fair out - route out) / fair out", () => {
    const l = loss(500, 0.9274, 463.95756);
    expect(l.fairOut).toBeCloseTo(463.7, 6);
    expect(l.pct).toBeCloseTo(((463.7 - 463.95756) / 463.7) * 100, 9);
    expect(l.pct).toBeLessThan(0);
  });
  it("gives money lost in both currencies", () => {
    const l = loss(20000, 19.8555, 384711.19);
    expect(l.lostLocal).toBeCloseTo(397110 - 384711.19, 2);
    expect(l.lostUsd).toBeCloseTo(l.lostLocal / 19.8555, 6);
    expect(l.bps).toBeCloseTo(l.pct * 100, 9);
  });
});

describe("cost curve", () => {
  const pts = [{ usd: 100, pct: 0.1 }, { usd: 500, pct: 0.2 }, { usd: 2000, pct: 0.6 }, { usd: 20000, pct: 4 }];
  it("interpolates between measured sizes", () => {
    expect(lossAt(pts, 300)).toBeCloseTo(0.15, 9);
    expect(lossAt(pts, 2000)).toBe(0.6);
    expect(lossAt(pts, 50)).toBe(0.1);
  });
  it("returns null past the largest routed size", () => {
    expect(lossAt([{ usd: 100, pct: 0.1 }, { usd: 500, pct: null }], 400)).toBeNull();
  });
  it("suggests splitting only when it clearly saves", () => {
    const s = splitSuggestion(pts, 20000)!;
    expect(s.parts).toBe(2);
    expect(s.partPct).toBeLessThan(s.wholePct * 0.7);
    expect(s.savedUsd).toBeCloseTo((20000 * (s.wholePct - s.partPct)) / 100, 9);
    expect(splitSuggestion(pts, 200)).toBeNull();
  });
});

describe("peg", () => {
  it("token USD price x currency per USD = 1.0 when holding value", () => { expect(pegValue(1.0787, 0.927)).toBeCloseTo(1, 3); });
  it("picks the larger drift with its sign", () => { expect(maxDrift([1.001, 0.97, 1.02])).toBeCloseTo(-3, 9); });
  it("finds the value at or before a time", () => {
    const s: [number, number][] = [[10, 1], [20, 2], [30, 3]];
    expect(valueAt(s, 25)).toBe(2); expect(valueAt(s, 30)).toBe(3); expect(valueAt(s, 5)).toBe(1);
  });
});
