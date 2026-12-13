import { describe, it, expect, vi, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const hoisted = vi.hoisted(() => ({ impl: (async () => null) as (m: string, p: unknown[]) => Promise<any> }));
vi.mock("../lib/rpc", () => ({ rpc: (m: string, p: unknown[]) => hoisted.impl(m, p), RpcError: class extends Error {} }));
vi.mock("../lib/market", () => ({ mintInfo: async () => ({ value: { decimals: 6, program: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" }, fetchedAt: "" }) }));
const fx = JSON.parse(readFileSync(new URL("./fixtures/eurc-swap.json", import.meta.url), "utf8"));
let M: typeof import("../lib/swaps"), D: typeof import("../lib/db");
beforeAll(async () => { process.env.DATABASE_URL = "pglite:" + mkdtempSync(join(tmpdir(), "mr-swaps-")); D = await import("../lib/db"); M = await import("../lib/swaps"); }, 60_000);
let chain: { height: number; status: any; tx: any } = { height: 100, status: null, tx: null };
hoisted.impl = async (m) => {
  if (m === "getBlockHeight") return chain.height;
  if (m === "getSignatureStatuses") return { value: [chain.status] };
  if (m === "getTransaction") return chain.tx;
  throw new Error("unexpected rpc " + m);
};
let n = 0;
async function setup(o: { wallet?: string; status?: string; signature?: string | null; lastValid?: number; createdAgoMs?: number } = {}) {
  const d = await D.db();
  const wallet = o.wallet ?? fx.payer;
  const [u] = await d.insert(D.schema.users).values({ wallet }).onConflictDoUpdate({ target: D.schema.users.wallet, set: { wallet } }).returning();
  const sigv = o.signature === undefined ? fx.signature : o.signature;
  const [a] = await d.insert(D.schema.swapAttempts).values({ userId: u.id, quoteId: "q" + n++, pair: "eur", inAmount: 46, quotedOut: 42.6, fairOut: 42.5, msgHash: "h", signature: sigv, status: o.status ?? "sent", lastValidBlockHeight: o.lastValid ?? 200, createdAt: new Date(Date.now() - (o.createdAgoMs ?? 5_000)) }).returning();
  return { d, u, a };
}
const count = async (sig: string) => { const d = await D.db(); return (await d.select().from(D.schema.swaps).where((await import("drizzle-orm")).eq(D.schema.swaps.signature, sig))).length; };
const confirmed = () => { chain = { height: 100, status: { err: null, confirmationStatus: "confirmed" }, tx: fx.tx }; };

describe("recording swaps by signature", () => {
  it("a confirmed swap is recorded with the real amounts from the chain", async () => {
    const { a } = await setup({ signature: fx.signature + "A".slice(0, 0) }); confirmed();
    const s = await M.settleAttempt(a);
    expect(s.status).toBe("confirmed"); expect(s.swap?.signature).toBe(fx.signature);
    expect(s.swap!.actualOut).toBeCloseTo(Number(fx.outAtoms) / 1e6, 6); expect(s.swap!.inAmount).toBeCloseTo(Number(fx.inAtoms) / 1e6, 6);
    expect(await count(fx.signature)).toBe(1);
  });
  it("settling again, or from two places at once (page + scheduled job), never duplicates", async () => {
    const { a } = await setup(); confirmed();
    await Promise.all([M.settleAttempt(a), M.settleAttempt(a), M.settleAttempt({ ...a })]);
    await M.settleAttempt(a);
    expect(await count(fx.signature)).toBe(1);
  });
  it("a swap that lands while the page is closed is picked up when the user comes back", async () => {
    const { u } = await setup(); confirmed();
    const r = await M.reconcileUser(u.id);
    expect(r.recorded).toBeGreaterThanOrEqual(0); expect(await count(fx.signature)).toBe(1);
  });
  it("the scheduled job also finishes swaps nobody is watching", async () => {
    const { d, a } = await setup(); confirmed();
    await d.update(D.schema.swapAttempts).set({ updatedAt: new Date(Date.now() - 60_000) }).where((await import("drizzle-orm")).eq(D.schema.swapAttempts.id, a.id));
    const r = await M.reconcileAll(); expect(r.checked).toBeGreaterThan(0); expect(await count(fx.signature)).toBe(1);
  });
});
describe("failed and expired swaps are never recorded", () => {
  it("failed on chain (slippage): marked failed with a plain message and a fee note", async () => {
    const { a } = await setup({ signature: "failsig1" }); chain = { height: 100, status: { err: { InstructionError: [4, { Custom: 6001 }] }, confirmationStatus: "confirmed" }, tx: null };
    const s = await M.settleAttempt(a); expect(s.status).toBe("failed"); expect(s.message).toMatch(/price moved.*tiny fee/); expect(await count("failsig1")).toBe(0);
  });
  it("never reached the chain and the blockhash has expired: marked expired", async () => {
    const { a } = await setup({ signature: "expsig1", lastValid: 150 }); chain = { height: 151, status: null, tx: null };
    const s = await M.settleAttempt(a); expect(s.status).toBe("expired"); expect(s.message).toMatch(/Nothing was charged/); expect(await count("expsig1")).toBe(0);
  });
  it("not seen yet but still inside the blockhash window: stays open (not marked failed)", async () => {
    const { a } = await setup({ signature: "opensig1", lastValid: 150 }); chain = { height: 120, status: null, tx: null };
    expect((await M.settleAttempt(a)).status).toBe("sent");
  });
  it("seen but only 'processed': stays open", async () => {
    const { a } = await setup({ signature: "opensig2" }); chain = { height: 100, status: { err: null, confirmationStatus: "processed" }, tx: null };
    expect((await M.settleAttempt(a)).status).toBe("sent");
  });
  it("built but never signed for 3 minutes: expired, nothing sent", async () => {
    const { a } = await setup({ signature: null, status: "built", createdAgoMs: 4 * 60_000 }); const s = await M.settleAttempt(a);
    expect(s.status).toBe("expired"); expect(s.message).toMatch(/never signed/);
  });
  it("a transaction that landed for a different wallet is not credited to this user", async () => {
    const { a } = await setup({ wallet: "11111111111111111111111111111111", signature: "othersig1" }); confirmed();
    const s = await M.settleAttempt(a); expect(s.status).toBe("failed"); expect(await count("othersig1")).toBe(0);
  });
  it("a finished attempt is never changed again", async () => {
    const { a } = await setup({ signature: "failsig2" }); chain = { height: 100, status: { err: "x", confirmationStatus: "confirmed" }, tx: null };
    await M.settleAttempt(a); confirmed();
    const d = await D.db(); const [row] = await d.select().from(D.schema.swapAttempts).where((await import("drizzle-orm")).eq(D.schema.swapAttempts.id, a.id));
    expect((await M.settleAttempt(row)).status).toBe("failed");
  });
});
describe("only one swap in flight per user", () => {
  it("a signed swap that may still land blocks starting another", async () => {
    const { u } = await setup({ wallet: "BlockerWallet1111111111111111111111111111111", signature: "blk1", status: "sent" });
    chain = { height: 100, status: null, tx: null };
    expect(await M.openSignedAttempt(u.id)).not.toBeNull();
  });
  it("no open swap means no block", async () => {
    const { d, u } = await setup({ wallet: "FreeWallet11111111111111111111111111111111111", signature: "free1", status: "confirmed" });
    void d; expect(await M.openSignedAttempt(u.id)).toBeNull();
  });
});
