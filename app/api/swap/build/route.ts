import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { VersionedTransaction } from "@solana/web3.js";
import { db, schema } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { buildSwap } from "@/lib/jupiter";
import { isAllowedMint, USDC_MINT } from "@/lib/pairs";
import { badOrigin, limited, fail } from "@/lib/http";
const B = z.object({ quoteId: z.uuid() });
export async function POST(req: Request) {
  const l = limited(req, "build", 10) || badOrigin(req); if (l) return l;
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "Sign in with your wallet first." }, { status: 401 });
  const b = B.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const d = await db();
  const [q] = await d.select().from(schema.quotes).where(eq(schema.quotes.id, b.data.quoteId)).limit(1);
  if (!q) return NextResponse.json({ error: "Quote not found. Get a fresh quote." }, { status: 404 });
  if (Date.now() - new Date(q.fetchedAt).getTime() > 45_000) return NextResponse.json({ error: "This quote is older than 45 seconds. Get a fresh quote so you sign today's price." }, { status: 409 });
  const raw: any = q.raw;
  if (raw.inputMint !== USDC_MINT || !isAllowedMint(raw.outputMint)) return NextResponse.json({ error: "Only USDC to the five listed currencies is allowed." }, { status: 400 });
  try {
    const s = await buildSwap(raw, u.wallet);
    // Check what we hand to the wallet: the user pays the fee and is the only required signer.
    const tx = VersionedTransaction.deserialize(Buffer.from(s.swapTransaction, "base64"));
    const keys = tx.message.staticAccountKeys;
    if (keys[0].toBase58() !== u.wallet || tx.message.header.numRequiredSignatures !== 1) return NextResponse.json({ error: "Built transaction failed our safety check." }, { status: 502 });
    return NextResponse.json({ transaction: s.swapTransaction, lastValidBlockHeight: s.lastValidBlockHeight, priorityFeeLamports: s.prioritizationFeeLamports ?? null });
  } catch (e) { return fail(e); }
}
