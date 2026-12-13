import "server-only";
import { cookies } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { db, schema } from "./db";

export const COOKIE = "mr_session";
const DAYS = 7;

async function sha256(s: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Buffer.from(h).toString("hex");
}
export function randomToken(bytes = 32): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(bytes))).toString("base64url");
}

export async function createSession(wallet: string) {
  const d = await db();
  const [u] = await d.insert(schema.users).values({ wallet }).onConflictDoUpdate({ target: schema.users.wallet, set: { wallet } }).returning();
  const token = randomToken();
  await d.insert(schema.sessions).values({ tokenHash: await sha256(token), userId: u.id, expiresAt: new Date(Date.now() + DAYS * 86400_000) });
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: DAYS * 86400 });
  return u;
}

export async function currentUser(): Promise<{ id: number; wallet: string } | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const d = await db();
  const rows = await d.select({ id: schema.users.id, wallet: schema.users.wallet }).from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.tokenHash, await sha256(token)), gt(schema.sessions.expiresAt, new Date()))).limit(1);
  return rows[0] ?? null;
}

export async function endSession(everywhere: boolean) {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  const d = await db();
  if (token) {
    const h = await sha256(token);
    if (everywhere) {
      const [s] = await d.select().from(schema.sessions).where(eq(schema.sessions.tokenHash, h)).limit(1);
      if (s) await d.delete(schema.sessions).where(eq(schema.sessions.userId, s.userId));
    } else await d.delete(schema.sessions).where(eq(schema.sessions.tokenHash, h));
  }
  jar.set(COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
}
