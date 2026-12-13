import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { limited } from "@/lib/http";
import { plainError } from "@/lib/errors";
import { settleAttempt } from "@/lib/swaps";
export const dynamic = "force-dynamic";
// Asks the chain about one swap attempt and records it once when it has confirmed.
export async function GET(req: Request) {
  const l = limited(req, "status", 120); if (l) return l;
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "Your session ended. Sign in again to see this swap.", code: "signin" }, { status: 401 });
  const id = Number(new URL(req.url).searchParams.get("attempt"));
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const d = await db();
  const [att] = await d.select().from(schema.swapAttempts).where(and(eq(schema.swapAttempts.id, id), eq(schema.swapAttempts.userId, u.id))).limit(1);
  if (!att) return NextResponse.json({ error: "That swap request was not found." }, { status: 404 });
  try { return NextResponse.json(await settleAttempt(att), { headers: { "cache-control": "no-store" } }); }
  catch (e) { const pe = plainError(e); return NextResponse.json({ error: pe.message }, { status: pe.status }); }
}
