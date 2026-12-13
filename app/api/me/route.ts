import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
export const dynamic = "force-dynamic";
export async function GET() {
  const u = await currentUser();
  return NextResponse.json({ wallet: u?.wallet ?? null }, { headers: { "cache-control": "no-store" } });
}
