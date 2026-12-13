import { touchVisit } from "@/lib/visit";
import { NextResponse } from "next/server";
import { liveQuote } from "@/lib/market";
import { pairByCode } from "@/lib/pairs";
import { validateAmount } from "@/lib/amount";
import { limited, fail } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  await touchVisit();
  const l = limited(req, "quote", 30); if (l) return l;
  const sp = new URL(req.url).searchParams;
  const p = pairByCode(sp.get("code") || sp.get("c") || "");
  if (!p) return NextResponse.json({ error: "Pick one of the five currencies: EUR, CHF, GBP, MXN or SGD." }, { status: 400 });
  const a = validateAmount(sp.get("amount"));
  if (!a.ok) return NextResponse.json({ error: a.message }, { status: 400 });
  const sl = Number(sp.get("slippage") ?? 100);
  if (!Number.isInteger(sl) || sl < 10 || sl > 100) return NextResponse.json({ error: "Slippage must be between 0.1% and 1%." }, { status: 400 });
  try { return NextResponse.json(await liveQuote(p.code, a.usd, sl), { headers: { "cache-control": "no-store" } }); } catch (e) { return fail(e); }
}
