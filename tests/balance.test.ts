import { describe, it, expect } from "vitest";
import { checkBalance, solNeeded, usdcNeeded, TOKEN_ACCOUNT_RENT } from "../lib/balance";
const SOL = 1_000_000_000n, USDC = 1_000_000n;
const base = { outSymbol: "EURC", hasOutAccount: true };
describe("balance check before signing", () => {
  it("empty wallet: both problems are listed and signing is blocked", () => {
    const b = checkBalance({ ...base, usd: 5, usdcAtoms: 0n, solLamports: 0n });
    expect(b.ok).toBe(false); expect(b.messages).toHaveLength(2);
    expect(b.messages[0]).toMatch(/no USDC on Solana.*needs 5.00 USDC/); expect(b.messages[1]).toMatch(/no SOL.*about 0\.00\d+ SOL/);
  });
  it("SOL but no USDC", () => { const b = checkBalance({ ...base, usd: 5, usdcAtoms: 0n, solLamports: SOL / 100n }); expect(b.ok).toBe(false); expect(b.messages).toHaveLength(1); expect(b.messages[0]).toMatch(/USDC/); });
  it("USDC but no SOL", () => { const b = checkBalance({ ...base, usd: 5, usdcAtoms: 10n * USDC, solLamports: 0n }); expect(b.ok).toBe(false); expect(b.messages).toHaveLength(1); expect(b.messages[0]).toMatch(/You need about .* SOL/); });
  it("too little USDC says exactly how much you have and need", () => { const b = checkBalance({ ...base, usd: 5, usdcAtoms: 3_200_000n, solLamports: SOL }); expect(b.messages).toEqual(["You have 3.20 USDC, this swap needs 5.00."]); });
  it("exactly enough passes; one atom less fails", () => {
    const need = usdcNeeded(5);
    expect(checkBalance({ ...base, usd: 5, usdcAtoms: need, solLamports: SOL }).ok).toBe(true);
    expect(checkBalance({ ...base, usd: 5, usdcAtoms: need - 1n, solLamports: SOL }).ok).toBe(false);
    const sol = solNeeded(true);
    expect(checkBalance({ ...base, usd: 5, usdcAtoms: need, solLamports: sol }).ok).toBe(true);
    expect(checkBalance({ ...base, usd: 5, usdcAtoms: need, solLamports: sol - 1n }).ok).toBe(false);
  });
  it("a first-time token needs about 0.002 SOL more, and the message says why", () => {
    expect(solNeeded(false) - solNeeded(true)).toBe(TOKEN_ACCOUNT_RENT);
    const b = checkBalance({ ...base, hasOutAccount: false, usd: 5, usdcAtoms: 10n * USDC, solLamports: solNeeded(true) });
    expect(b.ok).toBe(false); expect(b.newAccount).toBe(true); expect(b.messages[0]).toMatch(/0\.002 SOL to open your EURC account/);
  });
  it("a normal swap needs about 0.001 SOL at least and a first one about 0.003 (advice to users: keep 0.005)", () => {
    expect(Number(solNeeded(true)) / 1e9).toBeGreaterThan(0.0009); expect(Number(solNeeded(true)) / 1e9).toBeLessThan(0.0012);
    expect(Number(solNeeded(false)) / 1e9).toBeGreaterThan(0.0028); expect(Number(solNeeded(false)) / 1e9).toBeLessThan(0.0035);
  });
  it("handles cents exactly (no float drift)", () => { expect(usdcNeeded(0.29)).toBe(290_000n); expect(usdcNeeded(5.25)).toBe(5_250_000n); expect(usdcNeeded(20000)).toBe(20_000_000_000n); });
});
