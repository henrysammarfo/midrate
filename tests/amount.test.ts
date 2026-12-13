import { describe, it, expect } from "vitest";
import { validateAmount } from "../lib/amount";
const ok = (v: unknown) => { const r = validateAmount(v); expect(r.ok).toBe(true); return (r as any).usd as number; };
const bad = (v: unknown) => { const r = validateAmount(v); expect(r.ok).toBe(false); return (r as any).message as string; };
describe("amount rules", () => {
  it("accepts the sizes Henry will test: 1, 5, 2000 and 20000", () => { expect([1, 5, 2000, 20000].map(ok)).toEqual([1, 5, 2000, 20000]); });
  it("accepts typed forms: dollar sign, commas, spaces, 2 decimals, numbers", () => {
    expect(ok("$2,000")).toBe(2000); expect(ok(" 5.25 ")).toBe(5.25); expect(ok("5.50")).toBe(5.5); expect(ok(7)).toBe(7);
  });
  it("rejects zero and says why", () => { expect(bad("0")).toMatch(/more than zero/); expect(bad("0.00")).toMatch(/more than zero/); });
  it("rejects negatives", () => { expect(bad("-5")).toMatch(/can't be negative/); expect(bad(-1)).toMatch(/can't be negative/); });
  it("rejects too many decimals", () => { expect(bad("5.123")).toMatch(/2 decimal places/); expect(bad(0.1 + 0.2)).toMatch(/2 decimal places/); });
  it("rejects over the cap with the split advice", () => { expect(bad("20000.01")).toMatch(/\$20,000/); expect(bad("999999999999")).toMatch(/split it/); expect(bad("1e9")).toMatch(/plain number/); });
  it("rejects below the minimum", () => { expect(bad("0.5")).toMatch(/smallest swap is \$1/); });
  it("rejects junk, empty, null, NaN and Infinity without throwing", () => {
    for (const v of ["", "   ", "abc", "5 dollars", "1,2,3x", "--5", null, undefined, NaN, Infinity, {}, [], "0x10"]) bad(v);
  });
  it("never leaks raw text from the input into a technical message", () => { expect(bad("<script>")).not.toMatch(/script/); });
});
