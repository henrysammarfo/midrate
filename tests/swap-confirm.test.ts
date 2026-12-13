import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { readFill, feePayer, walletDelta } from "../lib/swapparse";
const path = new URL("./fixtures/eurc-swap.json", import.meta.url);
const fx = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
describe.skipIf(!fx)("reading the real fill from a mainnet transaction", () => {
  it("matches the token balance change of the fee payer (real tx " + (fx?.signature?.slice(0, 8) ?? "") + ")", () => {
    expect(feePayer(fx.tx)).toBe(fx.payer);
    const r = readFill(fx.tx, fx.payer, fx.inMint, fx.outMint);
    expect(r.outAtoms.toString()).toBe(fx.outAtoms);
    expect(r.inAtoms.toString()).toBe(fx.inAtoms);
    expect(r.outDecimals).toBe(6);
  });
  it("refuses to credit someone else's wallet", () => {
    expect(() => readFill(fx.tx, "11111111111111111111111111111111", fx.inMint, fx.outMint)).toThrow(/received none/);
  });
  it("refuses a failed transaction", () => {
    const bad = structuredClone(fx.tx); bad.meta.err = { InstructionError: [0, "Custom"] };
    expect(() => readFill(bad, fx.payer, fx.inMint, fx.outMint)).toThrow(/failed/);
  });
  it("refuses swapped direction (did not receive the output token)", () => {
    expect(() => readFill(fx.tx, fx.payer, fx.outMint, fx.inMint)).toThrow();
  });
});
describe("delta maths", () => {
  it("sums several accounts of the same owner and mint", () => {
    const tx: any = { meta: { err: null, preTokenBalances: [{ accountIndex: 1, mint: "M", owner: "O", uiTokenAmount: { amount: "5", decimals: 6 } }], postTokenBalances: [{ accountIndex: 1, mint: "M", owner: "O", uiTokenAmount: { amount: "7", decimals: 6 } }, { accountIndex: 2, mint: "M", owner: "O", uiTokenAmount: { amount: "10", decimals: 6 } }] }, transaction: { message: { accountKeys: ["O"] } } };
    expect(walletDelta(tx, "O", "M").atoms).toBe(12n);
    expect(feePayer(tx)).toBe("O");
  });
});
