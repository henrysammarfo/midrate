import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { buildMessage, isWallet } from "@/lib/siws";
import { randomToken } from "@/lib/session";
import { badOrigin, limited } from "@/lib/http";
const B = z.object({ wallet: z.string().refine(isWallet, "not a Solana address") });
export async function POST(req: Request) {
  const l = limited(req, "nonce", 20) || badOrigin(req); if (l) return l;
  const b = B.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Send a valid Solana wallet address." }, { status: 400 });
  const host = new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://" + (req.headers.get("host") || "localhost")).host;
  const nonce = randomToken(16), issuedAt = new Date().toISOString();
  const message = buildMessage(host, b.data.wallet, nonce, issuedAt);
  const d = await db();
  await d.insert(schema.nonces).values({ nonce, wallet: b.data.wallet, message, expiresAt: new Date(Date.now() + 5 * 60_000) });
  return NextResponse.json({ nonce, message });
}
