import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { verifySignature } from "@/lib/siws";
import { createSession } from "@/lib/session";
import { badOrigin, limited } from "@/lib/http";
const B = z.object({ nonce: z.string().min(10).max(40), signature: z.string().min(60).max(100) });
export async function POST(req: Request) {
  const l = limited(req, "verify", 20) || badOrigin(req); if (l) return l;
  const b = B.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Bad sign-in request." }, { status: 400 });
  const d = await db();
  // Use the nonce exactly once: mark it used first, then check the signature.
  const [n] = await d.update(schema.nonces).set({ usedAt: new Date() })
    .where(and(eq(schema.nonces.nonce, b.data.nonce), isNull(schema.nonces.usedAt), gt(schema.nonces.expiresAt, new Date()))).returning();
  if (!n) return NextResponse.json({ error: "This sign-in request expired or was already used. Try again." }, { status: 401 });
  if (!verifySignature(n.message, b.data.signature, n.wallet)) return NextResponse.json({ error: "Signature does not match this wallet." }, { status: 401 });
  const u = await createSession(n.wallet);
  return NextResponse.json({ wallet: u.wallet });
}
