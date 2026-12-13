import { NextResponse } from "next/server";
import { peg } from "@/lib/market";
import { pairByCode } from "@/lib/pairs";
import { limited, fail } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const l = limited(req, "peg", 120); if (l) return l;
  const { code } = await ctx.params;
  if (!pairByCode(code)) return NextResponse.json({ error: "Unknown currency" }, { status: 400 });
  try { return NextResponse.json(await peg(code), { headers: { "cache-control": "public, max-age=60" } }); } catch (e) { return fail(e); }
}
