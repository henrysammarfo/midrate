import { describe, it, expect, vi } from "vitest";
import { runSwap, HttpError, walletErrorMessage, signBlocker, withTimeout, type FlowDeps, type AttemptStatus } from "../lib/swapflow";
import { checkBalance, solNeeded, usdcNeeded } from "../lib/balance";
const GOOD = checkBalance({ usd: 5, usdcAtoms: usdcNeeded(5), solLamports: solNeeded(false), hasOutAccount: false, outSymbol: "EURC" });
const mk = (o: Partial<FlowDeps> = {}) => {
  const calls: string[] = [];
  const deps: FlowDeps = {
    check: vi.fn(async () => { calls.push("check"); return GOOD; }),
    build: vi.fn(async () => { calls.push("build"); return { attemptId: 7, transaction: "TX" }; }),
    sign: vi.fn(async () => { calls.push("sign"); return "SIGNED"; }),
    send: vi.fn(async () => { calls.push("send"); return { signature: "SIG" }; }),
    status: vi.fn(async (): Promise<AttemptStatus> => { calls.push("status"); return { status: "confirmed", signature: "SIG", swap: { actualOut: 4.6 } }; }),
    sleep: vi.fn(async () => {}),
    ...o,
  };
  return { deps, calls };
};
describe("the swap flow", () => {
  it("happy path runs check, build, sign, send, then confirms once", async () => {
    const { deps, calls } = mk(); const stages: string[] = [];
    const r = await runSwap(deps, "Q", (s) => stages.push(s));
    expect(r).toMatchObject({ kind: "done", signature: "SIG" });
    expect(calls.filter((c) => c !== "status")).toEqual(["check", "build", "sign", "send"]);
    expect(stages).toEqual(["checking", "building", "signing", "sending", "confirming"]);
  });
  for (const [name, bal] of [
    ["an empty wallet", checkBalance({ usd: 5, usdcAtoms: 0n, solLamports: 0n, hasOutAccount: false, outSymbol: "EURC" })],
    ["SOL but no USDC", checkBalance({ usd: 5, usdcAtoms: 0n, solLamports: 50_000_000n, hasOutAccount: true, outSymbol: "EURC" })],
    ["USDC but no SOL", checkBalance({ usd: 5, usdcAtoms: 9_000_000n, solLamports: 0n, hasOutAccount: true, outSymbol: "EURC" })],
    ["3.20 USDC for a 5 USDC swap", checkBalance({ usd: 5, usdcAtoms: 3_200_000n, solLamports: 50_000_000n, hasOutAccount: true, outSymbol: "EURC" })],
  ] as const) {
    it("blocks " + name + " before anything is built or signed", async () => {
      const { deps } = mk({ check: async () => bal });
      const r = await runSwap(deps, "Q");
      expect(r.kind).toBe("blocked"); expect((r as any).messages.length).toBeGreaterThan(0);
      expect(deps.build).not.toHaveBeenCalled(); expect(deps.sign).not.toHaveBeenCalled(); expect(deps.send).not.toHaveBeenCalled();
    });
  }
  it("a balance check that cannot run is an error, not a blind sign", async () => {
    const { deps } = mk({ check: async () => { throw new HttpError("The Solana network connection is busy. Try again in a few seconds.", 503); } });
    const r = await runSwap(deps, "Q"); expect(r).toMatchObject({ kind: "error", stage: "checking" }); expect(deps.sign).not.toHaveBeenCalled();
  });
  it("the server saying no at build (low balance, network dry-run) is shown as is and nothing is signed", async () => {
    const { deps } = mk({ build: async () => { throw new HttpError("You have 3.20 USDC, this swap needs 5.00.", 409); } });
    const r = await runSwap(deps, "Q"); expect(r).toMatchObject({ kind: "error", stage: "building", message: "You have 3.20 USDC, this swap needs 5.00." }); expect(deps.sign).not.toHaveBeenCalled();
  });
  it("user rejects the signature: clear message, nothing sent, nothing recorded", async () => {
    const { deps } = mk({ sign: async () => { throw Object.assign(new Error("User rejected the request."), { code: 4001 }); } });
    const r = await runSwap(deps, "Q");
    expect(r).toMatchObject({ kind: "error", stage: "signing" }); expect((r as any).message).toMatch(/cancelled in your wallet.*Nothing was sent/);
    expect(deps.send).not.toHaveBeenCalled();
  });
  it("wallet-side expiry, locked wallet and unsupported wallet each have their own sentence", () => {
    expect(walletErrorMessage(new Error("Blockhash not found"))).toMatch(/expired/);
    expect(walletErrorMessage(new Error("Wallet is locked"))).toMatch(/locked/);
    expect(walletErrorMessage(new Error("This wallet does not support signTransaction"))).toMatch(/Phantom, Solflare or Backpack/);
    expect(walletErrorMessage(new Error("WalletNotConnected"))).toMatch(/isn't connected/);
    expect(walletErrorMessage(new Error("kaboom"))).toMatch(/Nothing was sent/);
  });
  it("the network refuses the swap (slippage / blockhash): ends with a plain error and no polling", async () => {
    const { deps } = mk({ send: async () => { throw new HttpError("The price moved more than your slippage limit.", 422); } });
    const r = await runSwap(deps, "Q"); expect(r).toMatchObject({ kind: "error", stage: "sending" }); expect(deps.status).not.toHaveBeenCalled();
  });
  it("network drops while sending, but the server did get it: carries on without sending again or signing again", async () => {
    let n = 0;
    const { deps } = mk({
      send: vi.fn(async () => { n++; throw new HttpError("No connection. Check your internet and try again.", 0); }),
      status: vi.fn(async (): Promise<AttemptStatus> => (n === 1 && vi.mocked(deps0.status).mock.calls.length === 1 ? { status: "sent", signature: "SIG" } : { status: "confirmed", signature: "SIG", swap: {} })),
    });
    const deps0 = deps;
    const r = await runSwap(deps, "Q"); expect(r.kind).toBe("done"); expect(deps.send).toHaveBeenCalledTimes(1); expect(deps.sign).toHaveBeenCalledTimes(1); expect(deps.build).toHaveBeenCalledTimes(1);
  });
  it("network drops and comes back: the SAME signed bytes are sent again, never a second signature", async () => {
    let n = 0; const sent: string[] = [];
    const { deps } = mk({ send: vi.fn(async (_id, s) => { sent.push(s); if (++n < 3) throw new HttpError("The Solana network connection is busy.", 503); return { signature: "SIG" }; }), status: vi.fn(async (): Promise<AttemptStatus> => ({ status: n < 3 ? "signed" : "confirmed", signature: "SIG", swap: {} })) });
    const r = await runSwap(deps, "Q"); expect(r.kind).toBe("done"); expect(new Set(sent)).toEqual(new Set(["SIGNED"])); expect(deps.sign).toHaveBeenCalledTimes(1); expect(deps.build).toHaveBeenCalledTimes(1);
  });
  it("offline for good: ends pending (do not start another swap), not 'failed' and not recorded", async () => {
    const off = async () => { throw new HttpError("No connection.", 0); };
    const { deps } = mk({ send: off, status: off });
    const r = await runSwap(deps, "Q"); expect(r.kind).toBe("pending"); expect((r as any).message).toMatch(/may or may not have gone through/);
  });
  it("the swap lands on chain but fails (slippage): reported as failed with the server's plain words", async () => {
    const { deps } = mk({ status: async () => ({ status: "failed", signature: "SIG", message: "The price moved more than your slippage limit." }) });
    const r = await runSwap(deps, "Q"); expect(r).toMatchObject({ kind: "error", stage: "chain" }); expect((r as any).message).toMatch(/slippage/);
  });
  it("the blockhash expires before landing: reported as expired and safe to retry", async () => {
    const { deps } = mk({ status: async () => ({ status: "expired", signature: "SIG", message: "This swap expired before it reached the network." }) });
    expect(await runSwap(deps, "Q")).toMatchObject({ kind: "error", stage: "chain" });
  });
  it("not confirmed after the wait: pending with the signature, so the page can keep watching", async () => {
    const { deps } = mk({ status: async () => ({ status: "sent", signature: "SIG" }) });
    const r = await runSwap(deps, "Q", () => {}, { maxPolls: 3 }); expect(r).toMatchObject({ kind: "pending", signature: "SIG" });
  });
  it("status polls that fail transiently do not abort a swap that was sent", async () => {
    let i = 0; const { deps } = mk({ status: async () => { if (i++ < 2) throw new HttpError("offline", 0); return { status: "confirmed", signature: "SIG", swap: {} }; } });
    expect((await runSwap(deps, "Q")).kind).toBe("done");
  });
  it("a session that ended at send time stops cleanly (401 is a definite no)", async () => {
    const { deps } = mk({ send: async () => { throw new HttpError("Your session ended. Sign in again.", 401); } });
    expect(await runSwap(deps, "Q")).toMatchObject({ kind: "error", stage: "sending" });
  });
});


describe("sign button is never silently dead", () => {
  const empty = { ok: false, messages: ["This wallet has no USDC on Solana. This swap needs 5.00 USDC.", "This wallet has no SOL. You need about 0.0030 SOL for the network fee."], newAccount: false, usdc: { have: 0, need: 5 }, sol: { have: 0, need: 0.003 } } as any;
  const good = { ...empty, ok: true, messages: [] };
  const base = { agreed: true, connected: true, balBusy: false, balErr: "", bal: good };
  it("empty wallet: says what is missing and that nothing was sent", () => {
    const m = signBlocker({ ...base, bal: empty })!;
    expect(m).toMatch(/no USDC/); expect(m).toMatch(/no SOL/); expect(m).toMatch(/Nothing was sent/);
  });
  it("unticked box, still checking, failed check and disconnected wallet each get their own sentence", () => {
    expect(signBlocker({ ...base, agreed: false })).toMatch(/Tick the box/);
    expect(signBlocker({ ...base, balBusy: true })).toMatch(/Still checking/);
    expect(signBlocker({ ...base, bal: null, balErr: "No connection." })).toBe("No connection.");
    expect(signBlocker({ ...base, bal: null })).toMatch(/couldn't check/);
    expect(signBlocker({ ...base, connected: false })).toMatch(/isn't connected/);
  });
  it("everything fine: no blocker", () => { expect(signBlocker(base)).toBeNull(); });
  it("a wallet that never answers ends in a plain message instead of hanging", async () => {
    const e = await withTimeout(new Promise<string>(() => {}), 20).catch((x) => x);
    expect(walletErrorMessage(e)).toMatch(/didn't respond/);
    expect(await withTimeout(Promise.resolve("ok"), 20)).toBe("ok");
  });
  it("no response from the wallet during a swap stops before sending", async () => {
    const { deps } = mk({ sign: async () => { throw await withTimeout(new Promise(() => {}), 10).catch((x) => x); } });
    const r = await runSwap(deps, "Q");
    expect(r).toMatchObject({ kind: "error", stage: "signing" }); expect((r as any).message).toMatch(/didn't respond/);
    expect(deps.send).not.toHaveBeenCalled();
  });
});
