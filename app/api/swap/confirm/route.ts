import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { rpc } from "@/lib/rpc";
import { feePayer, readFill } from "@/lib/swapparse";
import { fromAtoms } from "@/lib/fair";
import { pairByMint, USDC_MINT } from "@/lib/pairs";
import { badOrigin, limited, fail } from "@/lib/http";
const B = z.object({ quoteId: z.uuid(), signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{80,90}$/) });
export async function POST(req: Request) {
  const l = limited(req, "confirm", 20) || badOrigin(req); if (l) return l;
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const b = B.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const d = await db();
  const [q] = await d.select().from(schema.quotes).where(eq(schema.quotes.id, b.data.quoteId)).limit(1);
  const pair = q ? pairByMint((q.raw as any).outputMint) : undefined;
  if (!q || !pair) return NextResponse.json({ error: "Quote not found." }, { status: 404 });
  try {
    const tx = await rpc<any>("getTransaction", [b.data.signature, { encoding: "jsonParsed", commitment: "confirmed", maxSupportedTransactionVersion: 1 }]);
    if (!tx) return NextResponse.json({ error: "Not confirmed yet. Try again in a few seconds." }, { status: 425 });
    if (feePayer(tx) !== u.wallet) return NextResponse.json({ error: "This transaction was not signed by your wallet." }, { status: 403 });
    if (tx.blockTime && tx.blockTime * 1000 < new Date(q.fetchedAt).getTime() - 5_000) return NextResponse.json({ error: "This transaction is older than the quote." }, { status: 400 });
    const fill = readFill(tx, u.wallet, USDC_MINT, pair.mint);
    const row = { userId: u.id, pair: pair.code, inAmount: fromAtoms(fill.inAtoms, fill.inDecimals), quotedOut: q.outAmount, fairOut: q.fairOut ?? 0, actualOut: fromAtoms(fill.outAtoms, fill.outDecimals), signature: b.data.signature };
    const ins = await d.insert(schema.swaps).values(row).onConflictDoNothing().returning();
    if (!ins.length) return NextResponse.json({ error: "This swap is already saved." }, { status: 409 });
    return NextResponse.json(ins[0]);
  } catch (e) { return fail(e, 400); }
}
