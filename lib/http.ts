import "server-only";
import { NextResponse } from "next/server";
import { env } from "./env";

const buckets = new Map<string, { n: number; reset: number }>();
/** Simple per-IP limiter (per server instance). */
export function limited(req: Request, name: string, max: number, windowMs = 60_000): NextResponse | null {
  const ip = (req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  const k = name + ":" + ip, now = Date.now();
  const b = buckets.get(k);
  if (!b || b.reset < now) { buckets.set(k, { n: 1, reset: now + windowMs }); return null; }
  if (++b.n > max) return NextResponse.json({ error: "Too many requests. Try again in a minute." }, { status: 429, headers: { "retry-after": String(Math.ceil((b.reset - now) / 1000)) } });
  if (buckets.size > 20_000) buckets.clear();
  return null;
}

/** State-changing requests must come from our own site as JSON. */
export function badOrigin(req: Request): NextResponse | null {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  const allowed = new Set([env.siteUrl.replace(/\/$/, ""), host ? "http://" + host : "", host ? "https://" + host : ""]);
  if (!origin || !allowed.has(origin)) return NextResponse.json({ error: "Bad origin" }, { status: 403 });
  if (!(req.headers.get("content-type") || "").includes("application/json") && req.method !== "DELETE") return NextResponse.json({ error: "JSON only" }, { status: 415 });
  return null;
}

export function fail(e: unknown, status = 502) {
  const msg = e instanceof Error ? e.message : "Something went wrong";
  return NextResponse.json({ error: msg.replace(/[A-Za-z0-9_-]{30,}/g, "[hidden]") }, { status });
}
