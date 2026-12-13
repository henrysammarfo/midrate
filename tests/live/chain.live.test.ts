import { describe, it, expect, beforeAll } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Keypair } from "@solana/web3.js";
import { checkBalance } from "../../lib/balance";
import { mapTxError } from "../../lib/txerrors";
process.env.DATABASE_URL = "pglite:" + mkdtempSync(join(tmpdir(), "mr-live-"));
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const EURC = "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr";
const HOLDER = "62qc2CNXwrYqQScmEdiZFFAnJR262PxWEuNQtxfafNgV"; // a public wallet with thousands of SOL and a few hundred USDC (read-only use)
let C: typeof import("../../lib/chain"), J: typeof import("../../lib/jupiter"), A: typeof import("../../lib/ata"), M: typeof import("../../lib/market");
beforeAll(async () => { C = await import("../../lib/chain"); J = await import("../../lib/jupiter"); A = await import("../../lib/ata"); M = await import("../../lib/market"); });
const sym = "EURC";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function R<T>(f: () => Promise<T>): Promise<T> { for (let i = 0; ; i++) { try { return await f(); } catch (e: any) { if (i < 5 && /too many|429/i.test(String(e?.message))) { await sleep(5000); continue; } throw e; } } }
async function sim(wallet: string, usd: number) {
  const q = await J.quote(USDC, EURC, BigInt(Math.round(usd * 1e6)), 100);
  expect(q).toBeTruthy();
  const s = await J.buildSwap(q!, wallet);
  return C.simulate(s.swapTransaction);
}
describe("real wallets on Solana mainnet", () => {
  it("a brand-new wallet is empty, so signing is blocked with both reasons", async () => {
    const w = Keypair.generate().publicKey.toBase58();
    const mi = await M.mintInfo(EURC);
    const b = await C.walletBalances(w, EURC, mi.value.program);
    expect(b.solLamports).toBe(0n); expect(b.usdcAtoms).toBe(0n); expect(b.hasOutAccount).toBe(false);
    const r = checkBalance({ usd: 5, ...b, outSymbol: sym });
    expect(r.ok).toBe(false); expect(r.messages).toHaveLength(2); console.log("EMPTY WALLET:", r.messages);
  });
  it("a funded wallet: reads real SOL and USDC and passes a small swap", async () => {
    const mi = await M.mintInfo(EURC);
    const b = await C.walletBalances(HOLDER, EURC, mi.value.program);
    expect(b.solLamports).toBeGreaterThan(1_000_000_000n); expect(b.usdcAtoms).toBeGreaterThan(5_000_000n);
    expect(checkBalance({ usd: 5, ...b, outSymbol: sym }).ok).toBe(true);
    const over = checkBalance({ usd: 20000, ...b, outSymbol: sym });
    expect(over.ok).toBe(false); expect(over.messages[0]).toMatch(/^You have \d+\.\d\d USDC, this swap needs 20000\.00\./); console.log("TOO LITTLE USDC:", over.messages);
  });
  it("the token-account address rule finds the real USDC account of a real wallet, and says so when the account is missing", async () => {
    const { rpc } = await import("../../lib/rpc");
    const tk = await R(() => rpc<{ value: { pubkey: string }[] }>("getTokenAccountsByOwner", [HOLDER, { mint: USDC }, { encoding: "jsonParsed" }]));
    const derived = A.ataAddress(HOLDER, USDC, "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
    expect(tk.value.map((x) => x.pubkey)).toContain(derived);
    const has = await R(() => C.walletBalances(HOLDER, USDC, "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"));
    expect(has.hasOutAccount).toBe(true);
    const none = await R(() => C.walletBalances(Keypair.generate().publicKey.toBase58(), USDC, "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"));
    expect(none.hasOutAccount).toBe(false);
  });
  it("dry run, empty wallet: the network refuses and we say add SOL", async () => {
    const r = await sim(Keypair.generate().publicKey.toBase58(), 5);
    console.log("EMPTY WALLET SIMULATION:", JSON.stringify(r.err), r.logs.slice(-3));
    expect(r.err).toBeTruthy();
    const p = mapTxError(r.err, r.logs); expect(p.code).toBe("no_sol"); console.log("  maps to:", p.code, p.message);
  });
  it("dry run, funded wallet asking for more USDC than it holds: mapped to the plain not-enough-USDC-or-SOL message", async () => {
    const r = await sim(HOLDER, 20000);
    console.log("TOO MUCH USDC SIMULATION:", JSON.stringify(r.err), r.logs.slice(-4));
    expect(r.err).toBeTruthy();
    const p = mapTxError(r.err, r.logs); console.log("  maps to:", p.code, p.message); expect(p.code).toBe("low_funds");
  });
  it("dry run, funded wallet, small swap: the real chain says it would work", async () => {
    const r = await sim(HOLDER, 5);
    console.log("GOOD SIMULATION err:", JSON.stringify(r.err));
    expect(r.err).toBeNull();
  });
});
