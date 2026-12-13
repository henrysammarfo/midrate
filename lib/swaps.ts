import "server-only";
import { and, desc, eq, gt, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "./db";
import { rpc } from "./rpc";
import { readFill, type ParsedTx } from "./swapparse";
import { mapTxError } from "./txerrors";
import { USDC_MINT, pairByCode } from "./pairs";
import { mintInfo } from "./market";

export type Attempt = typeof schema.swapAttempts.$inferSelect;
const OPEN = ["built", "signed", "sent"];
const FEE_NOTE = " The network keeps a tiny fee (under a cent) when a swap fails after it was sent.";
export const BUILT_LIFETIME_MS = 3 * 60_000;

export type Settled = { status: Attempt["status"]; signature: string | null; message: string | null; swap?: typeof schema.swaps.$inferSelect };

async function mark(id: number, set: Partial<Attempt>) {
  const d = await db();
  await d.update(schema.swapAttempts).set({ ...set, updatedAt: new Date() }).where(and(eq(schema.swapAttempts.id, id), inArray(schema.swapAttempts.status, OPEN)));
}

/** Looks at the chain for one attempt, records a confirmed swap exactly once, and marks failures and expiries. Safe to call repeatedly and from several places. */
export async function settleAttempt(att: Attempt): Promise<Settled> {
  const d = await db();
  const sw = async () => (att.signature ? (await d.select().from(schema.swaps).where(eq(schema.swaps.signature, att.signature)).limit(1))[0] : undefined);
  if (!OPEN.includes(att.status)) return { status: att.status, signature: att.signature, message: att.message, swap: att.status === "confirmed" ? await sw() : undefined };

  if (!att.signature) {
    if (Date.now() - new Date(att.createdAt).getTime() > BUILT_LIFETIME_MS) {
      const message = "This swap was never signed, so nothing was sent or charged.";
      await mark(att.id, { status: "expired", message });
      return { status: "expired", signature: null, message };
    }
    return { status: att.status, signature: null, message: null };
  }

  const height = await rpc<number>("getBlockHeight", [{ commitment: "confirmed" }]); // read first: a transaction cannot land after this moves past its limit
  const res = await rpc<{ value: ({ err: unknown; confirmationStatus?: string } | null)[] }>("getSignatureStatuses", [[att.signature], { searchTransactionHistory: true }]);
  const st = res.value[0];
  if (st) {
    if (st.err) {
      const message = mapTxError(st.err).message + FEE_NOTE;
      await mark(att.id, { status: "failed", message });
      return { status: "failed", signature: att.signature, message };
    }
    if (st.confirmationStatus === "confirmed" || st.confirmationStatus === "finalized") {
      const tx = await rpc<ParsedTx | null>("getTransaction", [att.signature, { encoding: "jsonParsed", commitment: "confirmed", maxSupportedTransactionVersion: 1 }]);
      if (!tx) return { status: att.status, signature: att.signature, message: null }; // not readable yet, ask again soon
      const [u] = await d.select().from(schema.users).where(eq(schema.users.id, att.userId)).limit(1);
      const p = pairByCode(att.pair);
      try {
        if (!u || !p) throw new Error("unknown wallet or pair");
        const fill = readFill(tx, u.wallet, USDC_MINT, p.mint);
        const mi = await mintInfo(p.mint);
        const actualOut = Number(fill.outAtoms) / 10 ** (fill.outDecimals ?? mi.value.decimals);
        await d.insert(schema.swaps).values({ userId: att.userId, pair: att.pair, inAmount: Number(fill.inAtoms) / 10 ** fill.inDecimals, quotedOut: att.quotedOut, fairOut: att.fairOut, actualOut, signature: att.signature }).onConflictDoNothing();
        await mark(att.id, { status: "confirmed", message: null });
        return { status: "confirmed", signature: att.signature, message: null, swap: await sw() };
      } catch {
        const message = "The transaction landed but did not deliver the expected currency to your wallet, so Midrate did not record it as a swap. Check the transaction in your wallet.";
        await mark(att.id, { status: "failed", message });
        return { status: "failed", signature: att.signature, message };
      }
    }
    return { status: att.status, signature: att.signature, message: null }; // seen but not confirmed yet
  }
  if (height > att.lastValidBlockHeight) {
    const message = "This swap expired before it reached the network. Nothing was charged. Get a fresh quote and try again.";
    await mark(att.id, { status: "expired", message });
    return { status: "expired", signature: att.signature, message };
  }
  return { status: att.status, signature: att.signature, message: null };
}

/** A user's own unfinished swaps, settled now. Called on sign-in, on page load and by the status route. */
export async function reconcileUser(userId: number): Promise<{ open: Settled[]; recorded: number }> {
  const d = await db();
  const rows = await d.select().from(schema.swapAttempts).where(and(eq(schema.swapAttempts.userId, userId), inArray(schema.swapAttempts.status, OPEN), gt(schema.swapAttempts.createdAt, new Date(Date.now() - 24 * 3600_000)))).orderBy(desc(schema.swapAttempts.id)).limit(8);
  const open: Settled[] = []; let recorded = 0;
  for (const a of rows) {
    try { const s = await settleAttempt(a); if (s.status === "confirmed") recorded++; else if (OPEN.includes(s.status)) open.push(s); } catch { open.push({ status: a.status, signature: a.signature, message: null }); }
  }
  return { open, recorded };
}

/** For the scheduled job: any swap still open after 20 s, for any user. */
export async function reconcileAll(limit = 20): Promise<{ checked: number; recorded: number }> {
  const d = await db();
  const rows = await d.select().from(schema.swapAttempts).where(and(inArray(schema.swapAttempts.status, OPEN), lt(schema.swapAttempts.updatedAt, new Date(Date.now() - 20_000)), gt(schema.swapAttempts.createdAt, new Date(Date.now() - 24 * 3600_000)))).orderBy(schema.swapAttempts.id).limit(limit);
  let recorded = 0;
  for (const a of rows) { try { if ((await settleAttempt(a)).status === "confirmed") recorded++; } catch { /* next run */ } }
  return { checked: rows.length, recorded };
}

/** The user's swap that might still land (signed within the last few minutes). Starting another now could double-spend. */
export async function openSignedAttempt(userId: number): Promise<Settled | null> {
  const d = await db();
  const rows = await d.select().from(schema.swapAttempts).where(and(eq(schema.swapAttempts.userId, userId), inArray(schema.swapAttempts.status, ["signed", "sent"]), gt(schema.swapAttempts.createdAt, new Date(Date.now() - 15 * 60_000)))).orderBy(desc(schema.swapAttempts.id)).limit(1);
  if (!rows[0]) return null;
  try { const s = await settleAttempt(rows[0]); return OPEN.includes(s.status) && s.status !== "built" ? s : null; } catch { return { status: rows[0].status, signature: rows[0].signature, message: null }; }
}
export const STILL_OPEN_MESSAGE = "You have a swap that is still being confirmed. Wait for it to finish before starting another, so you can't pay twice.";
void sql;
