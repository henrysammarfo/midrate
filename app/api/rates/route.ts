import { touchVisit } from "@/lib/visit";
import { NextResponse } from "next/server";
import { ratesTable } from "@/lib/market";
import { limited, fail } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  await touchVisit();
  const l = limited(req, "rates", 120); if (l) return l;
  try { return NextResponse.json(await ratesTable(), { headers: { "cache-control": "public, max-age=30" } }); } catch (e) { return fail(e); }
}
