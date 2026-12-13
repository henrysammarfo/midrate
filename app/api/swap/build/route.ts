import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { VersionedTransaction } from "@solana/web3.js";
import { db, schema } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { buildSwap } from "@/lib/jupiter";
import { isAllowedMint, pairByMint, USDC_MINT } from "@/lib/pairs";
import { badOrigin, limited } from "@/lib/http";
import { plainError } from "@/lib/errors";
import { balanceForQuote, simulate } from "@/lib/chain";
import { mapTxError } from "@/lib/txerrors";
import { messageHash } from "@/lib/signed";
import { openSignedAttempt, STILL_OPEN_MESSAGE } from "@/lib/swaps";
export const dynamic = "force-dynamic";
const B = z.object({ quoteId: z.uuid() });
const err = (error: string, status: number, extra: object = {}) => NextResponse.json({ error, ...extra }, { status });

export async function POST(req: Request) {
  const l = limited(req, "build", 10) || badOrigin(req); if (l) return l;
  const u = await currentUser();
  if (!u) return err("Sign in with your wallet first.", 401, { code: "signin" });
  const b = B.safeParse(await req.json().catch(() => null));
  if (!b.success) return err("Get a quote first.", 400);
  const d = await db();
  const [q] = await d.select().from(schema.quotes).where(eq(schema.quotes.id, b.data.quoteId)).limit(1);
  if (!q) return err("That quote is no longer available. Get a fresh quote.", 404, { code: "stale" });
  if (Date.now() - new Date(q.fetchedAt).getTime() > 45_000) return err("This quote is older than 45 seconds, so the price may have moved. Get a fresh quote and check the new numbers before you sign.", 409, { code: "stale" });
  const raw: any = q.raw;
  const pair = pairByMint(raw.outputMint);
  if (raw.inputMint !== USDC_MINT || !isAllowedMint(raw.outputMint) || !pair) return err("Only USDC to the five listed currencies is allowed.", 400);
  try {
    if (await openSignedAttempt(u.id)) return err(STILL_OPEN_MESSAGE, 409, { code: "pending" });
    // 1. Can this wallet pay? Same live check the page runs, repeated here so a custom client can't skip it.
    const bal = await balanceForQuote(u.wallet, raw, q.sizeUsd);
    if (!bal.ok) return err(bal.messages.join(" "), 409, { code: "balance", balance: bal });
    // 2. Build, then check what we hand to the wallet: the user pays the fee and is the only required signer.
    const s = await buildSwap(raw, u.wallet);
    const tx = VersionedTransaction.deserialize(Buffer.from(s.swapTransaction, "base64"));
    if (tx.message.staticAccountKeys[0].toBase58() !== u.wallet || tx.message.header.numRequiredSignatures !== 1) return err("The prepared swap failed our safety check, so it was not sent to your wallet. Try again.", 502);
    // 3. Dry run on the live network. Nothing is charged; it shows what the chain would say.
    const sim = await simulate(s.swapTransaction);
    if (sim.err) { const p = mapTxError(sim.err, sim.logs); return err(p.message, 422, { code: p.code }); }
    const msgHash = messageHash(tx);
    const [att] = await d.insert(schema.swapAttempts).values({ userId: u.id, quoteId: q.id, pair: pair.code, inAmount: q.sizeUsd, quotedOut: q.outAmount, fairOut: q.fairOut ?? 0, msgHash, lastValidBlockHeight: s.lastValidBlockHeight }).returning({ id: schema.swapAttempts.id });
    return NextResponse.json({ attemptId: att.id, transaction: s.swapTransaction, lastValidBlockHeight: s.lastValidBlockHeight, balance: bal });
  } catch (e) { const pe = plainError(e); return err(pe.message, pe.status); }
}
