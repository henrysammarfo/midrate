import { NextResponse } from "next/server";
import { z } from "zod";
import { liveQuote } from "@/lib/market";
import { CODES } from "@/lib/pairs";
import { limited, fail } from "@/lib/http";
export const dynamic = "force-dynamic";
const Q = z.object({ code: z.enum(CODES as [string, ...string[]]), amount: z.coerce.number().min(1).max(20000), slippage: z.coerce.number().int().min(10).max(100).default(100) });
export async function GET(req: Request) {
  const l = limited(req, "quote", 20); if (l) return l;
  const q = Q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return NextResponse.json({ error: "Amount must be between $1 and $20,000, slippage between 0.1% and 1%." }, { status: 400 });
  const usd = Math.round(q.data.amount * 100) / 100;
  try { return NextResponse.json(await liveQuote(q.data.code, usd, q.data.slippage), { headers: { "cache-control": "no-store" } }); } catch (e) { return fail(e); }
}
