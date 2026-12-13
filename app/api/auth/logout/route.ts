import { NextResponse } from "next/server";
import { endSession } from "@/lib/session";
import { badOrigin } from "@/lib/http";
export async function POST(req: Request) {
  const l = badOrigin(req); if (l) return l;
  const b = await req.json().catch(() => ({}));
  await endSession(b?.everywhere === true);
  return NextResponse.json({ ok: true });
}
