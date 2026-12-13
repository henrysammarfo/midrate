import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { currentUser } from "@/lib/session";
export const dynamic = "force-dynamic";
export async function GET() {
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const d = await db();
  const rows = await d.select().from(schema.swaps).where(eq(schema.swaps.userId, u.id)).orderBy(desc(schema.swaps.createdAt)).limit(100);
  return NextResponse.json({ swaps: rows }, { headers: { "cache-control": "no-store" } });
}
