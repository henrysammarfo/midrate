import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq, count } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { evaluate } from "@/lib/alerts";
import { CODES } from "@/lib/pairs";
import { badOrigin, limited, fail } from "@/lib/http";
export const dynamic = "force-dynamic";
const C = z.object({ pair: z.enum(CODES as [string, ...string[]]), thresholdBps: z.number().int().min(1).max(500), sizeUsd: z.number().min(100).max(20000) });
export async function GET(req: Request) {
  const l = limited(req, "alerts", 60); if (l) return l;
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const d = await db();
  const rows = await d.select().from(schema.alerts).where(eq(schema.alerts.userId, u.id));
  try { return NextResponse.json({ alerts: await evaluate(rows) }, { headers: { "cache-control": "no-store" } }); } catch (e) { return fail(e); }
}
export async function POST(req: Request) {
  const l = limited(req, "alerts-w", 20) || badOrigin(req); if (l) return l;
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const b = C.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Pick a currency, a threshold up to 5% and a size from $100 to $20,000." }, { status: 400 });
  const d = await db();
  const [{ n }] = await d.select({ n: count() }).from(schema.alerts).where(eq(schema.alerts.userId, u.id));
  if (n >= 10) return NextResponse.json({ error: "You can keep up to 10 alerts." }, { status: 400 });
  const [row] = await d.insert(schema.alerts).values({ userId: u.id, ...b.data }).returning();
  return NextResponse.json(row);
}
export async function DELETE(req: Request) {
  const l = limited(req, "alerts-w", 20) || badOrigin(req); if (l) return l;
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: "Bad id" }, { status: 400 });
  const d = await db();
  await d.delete(schema.alerts).where(and(eq(schema.alerts.id, id), eq(schema.alerts.userId, u.id)));
  return NextResponse.json({ ok: true });
}
