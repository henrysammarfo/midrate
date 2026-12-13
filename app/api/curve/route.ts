import { touchVisit } from "@/lib/visit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { curve, splitSuggestion } from "@/lib/market";
import { CODES } from "@/lib/pairs";
import { limited, fail } from "@/lib/http";
export const dynamic = "force-dynamic";
const Q = z.object({ code: z.enum(CODES as [string, ...string[]]), amount: z.coerce.number().min(1).max(20000).optional() });
export async function GET(req: Request) {
  await touchVisit();
  const l = limited(req, "curve", 120); if (l) return l;
  const q = Q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return NextResponse.json({ error: "Pick one of the five currencies and an amount up to $20,000." }, { status: 400 });
  try {
    const c = await curve(q.data.code);
    return NextResponse.json({ ...c, split: q.data.amount ? splitSuggestion(c.points as any, q.data.amount) : null }, { headers: { "cache-control": "public, max-age=30" } });
  } catch (e) { return fail(e); }
}
