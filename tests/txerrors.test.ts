import { describe, it, expect } from "vitest";
import { mapTxError } from "../lib/txerrors";
describe("what the Solana network says, in plain English", () => {
  it("real chain answers seen on mainnet (13 Dec 2026): empty wallet, and Jupiter 6024 for too little USDC", () => {
    expect(mapTxError("InvalidAccountForFee").code).toBe("no_sol");
    const p = mapTxError({ InstructionError: [2, { Custom: 6024 }] }, ["Program JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4 failed: custom program error: 0x1788"]);
    expect(p.code).toBe("low_funds"); expect(p.message).toMatch(/USDC, or enough SOL/);
    expect(mapTxError({ InstructionError: [2, { Custom: 6025 }] }).code).toBe("low_usdc");
    expect(mapTxError({ InstructionError: [2, { Custom: 6017 }] }).code).toBe("slippage");
  });
  it("empty wallet: account not found -> add SOL", () => { const p = mapTxError("AccountNotFound"); expect(p.code).toBe("no_sol"); expect(p.message).toMatch(/no SOL/); });
  it("not enough SOL for fee or rent", () => {
    expect(mapTxError({ InstructionError: [1, "InsufficientFundsForRent"] }).code).toBe("low_sol");
    expect(mapTxError("InsufficientFundsForFee").code).toBe("low_sol");
    expect(mapTxError({ InstructionError: [2, { Custom: 1 }] }, ["Program 11111111111111111111111111111111 invoke [1]", "Transfer: insufficient lamports 100, need 2039280"]).code).toBe("low_sol");
  });
  it("not enough USDC: token program insufficient funds", () => {
    const p = mapTxError({ InstructionError: [3, { Custom: 1 }] }, ["Program TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA invoke [1]", "Program log: Error: insufficient funds"]);
    expect(p.code).toBe("low_usdc"); expect(p.message).toMatch(/USDC/);
  });
  it("slippage: Jupiter 6001, 0x1771 and log text", () => {
    for (const e of [{ InstructionError: [4, { Custom: 6001 }] }, "custom program error: 0x1771", "Program log: Slippage tolerance exceeded"]) {
      const p = mapTxError(e, typeof e === "string" ? [e] : []); expect(p.code).toBe("slippage"); expect(p.message).toMatch(/price moved/);
    }
  });
  it("expired blockhash", () => { const p = mapTxError("BlockhashNotFound"); expect(p.code).toBe("expired"); expect(p.message).toMatch(/expired/); });
  it("compute budget", () => { expect(mapTxError("ProgramFailedToComplete").code).toBe("compute"); });
  it("anything unknown still reads as a sentence, never raw JSON", () => { const p = mapTxError({ InstructionError: [9, "WeirdThing"] }); expect(p.code).toBe("other"); expect(p.message).not.toMatch(/InstructionError|WeirdThing|\{/); });
  it("every mapped result is definitive (safe to start over)", () => { for (const e of ["AccountNotFound", "BlockhashNotFound", "x"]) expect(mapTxError(e).definitive).toBe(true); });
});
