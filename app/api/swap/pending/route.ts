import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
import { limited } from "@/lib/http";
import { reconcileUser } from "@/lib/swaps";
export const dynamic = "force-dynamic";
// Picks up any swap that landed while the page was closed. Called after sign-in and when History opens.
export async function GET(req: Request) {
  const l = limited(req, "pending", 30); if (l) return l;
  const u = await currentUser();
  if (!u) return NextResponse.json({ open: [], recorded: 0 });
  try { return NextResponse.json(await reconcileUser(u.id), { headers: { "cache-control": "no-store" } }); }
  catch { return NextResponse.json({ open: [], recorded: 0 }); }
}
