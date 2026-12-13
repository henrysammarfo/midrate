import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { checkSigned } from "@/lib/signed";
import { db, schema } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { badOrigin, limited } from "@/lib/http";
import { plainError } from "@/lib/errors";
import { rpc, RpcError } from "@/lib/rpc";
import { mapTxError } from "@/lib/txerrors";
import { BUILT_LIFETIME_MS, settleAttempt } from "@/lib/swaps";
export const dynamic = "force-dynamic";
const B = z.object({ attemptId: z.number().int().positive(), signedTransaction: z.string().min(100).max(4000) });
const err = (error: string, status: number, extra: object = {}) => NextResponse.json({ error, ...extra }, { status });

// Takes the wallet-signed transaction, checks it is exactly what we built and signed by this user, and sends it to Solana.
// Sending the same signed bytes twice is safe: the signature is fixed, so the network only ever runs it once.
export async function POST(req: Request) {
  const l = limited(req, "send", 20) || badOrigin(req); if (l) return l;
  const u = await currentUser();
  if (!u) return err("Your session ended. Sign in again, then check History: if the swap went through it will be listed.", 401, { code: "signin" });
  const b = B.safeParse(await req.json().catch(() => null));
  if (!b.success) return err("That signed swap could not be read. Try again from a fresh quote.", 400);
  const d = await db();
  const [att] = await d.select().from(schema.swapAttempts).where(and(eq(schema.swapAttempts.id, b.data.attemptId), eq(schema.swapAttempts.userId, u.id))).limit(1);
  if (!att) return err("That swap request was not found. Get a fresh quote.", 404);
  if (att.status === "confirmed" || att.status === "sent") return NextResponse.json({ signature: att.signature, status: att.status });
  if (att.status === "failed" || att.status === "expired") return err(att.message || "This swap did not go through. Get a fresh quote.", 409, { code: att.status });
  if (Date.now() - new Date(att.createdAt).getTime() > BUILT_LIFETIME_MS && !att.signature) { await settleAttempt(att); return err("This swap request expired. Nothing was sent. Get a fresh quote and try again.", 410, { code: "expired" }); }
  const chk = checkSigned(b.data.signedTransaction, att.msgHash, u.wallet);
  if (!chk.ok) return err(chk.message, 400);
  const signature = chk.signature;
  await d.update(schema.swapAttempts).set({ signature, status: "signed", updatedAt: new Date() }).where(and(eq(schema.swapAttempts.id, att.id), eq(schema.swapAttempts.status, "built")));
  try {
    await rpc("sendTransaction", [b.data.signedTransaction, { encoding: "base64", skipPreflight: false, preflightCommitment: "confirmed", maxRetries: 3 }]);
  } catch (e) {
    const text = e instanceof Error ? e.message + " " + JSON.stringify((e as RpcError).data ?? "") : "";
    if (!/AlreadyProcessed|already been processed/i.test(text)) {
      // The network refused it in its pre-send check: it can never land.
      if (e instanceof RpcError && (e.code === -32002 || /simulation failed|BlockhashNotFound/i.test(e.message))) {
        const p = mapTxError(e.data?.err ?? e.message, e.data?.logs ?? []);
        await d.update(schema.swapAttempts).set({ status: "failed", message: p.message, updatedAt: new Date() }).where(and(eq(schema.swapAttempts.id, att.id), eq(schema.swapAttempts.status, "signed")));
        return err(p.message, 422, { code: p.code });
      }
      const pe = plainError(e); // network trouble: the same signed bytes can be sent again
      return err(pe.message, pe.status === 502 ? 503 : pe.status, { code: "retry" });
    }
  }
  await d.update(schema.swapAttempts).set({ status: "sent", updatedAt: new Date() }).where(and(eq(schema.swapAttempts.id, att.id), eq(schema.swapAttempts.status, "signed")));
  return NextResponse.json({ signature, status: "sent" });
}
