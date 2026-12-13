import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { balanceForQuote } from "@/lib/chain";
import { openSignedAttempt, STILL_OPEN_MESSAGE } from "@/lib/swaps";
import { limited } from "@/lib/http";
import { plainError } from "@/lib/errors";
import { isAllowedMint, USDC_MINT } from "@/lib/pairs";
export const dynamic = "force-dynamic";
const Q = z.object({ quoteId: z.uuid() });
// Can this wallet afford this quote? Looks at the live USDC and SOL on Solana. Nothing is built or signed.
export async function GET(req: Request) {
  const l = limited(req, "check", 30); if (l) return l;
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "Sign in with your wallet first.", code: "signin" }, { status: 401 });
  const p = Q.safeParse({ quoteId: new URL(req.url).searchParams.get("quoteId") });
  if (!p.success) return NextResponse.json({ error: "Get a quote first." }, { status: 400 });
  try {
    const d = await db();
    const [q] = await d.select().from(schema.quotes).where(eq(schema.quotes.id, p.data.quoteId)).limit(1);
    if (!q) return NextResponse.json({ error: "That quote is no longer available. Get a fresh quote.", code: "stale" }, { status: 404 });
    const raw: any = q.raw;
    if (raw.inputMint !== USDC_MINT || !isAllowedMint(raw.outputMint)) return NextResponse.json({ error: "Only USDC to the five listed currencies is allowed." }, { status: 400 });
    const open = await openSignedAttempt(u.id);
    if (open) return NextResponse.json({ ok: false, messages: [STILL_OPEN_MESSAGE], usdc: { have: 0, need: 0 }, sol: { have: 0, need: 0 }, newAccount: false, pending: true });
    return NextResponse.json(await balanceForQuote(u.wallet, raw, q.sizeUsd), { headers: { "cache-control": "no-store" } });
  } catch (e) { const pe = plainError(e); return NextResponse.json({ error: pe.message }, { status: pe.status }); }
}
