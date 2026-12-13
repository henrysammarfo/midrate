import "server-only";
import { env } from "./env";
export class RpcError extends Error {
  constructor(message: string, public code?: number, public data?: any) { super("RPC " + message); this.name = "RpcError"; }
}
// JSON-RPC with a short retry when the public endpoint rate-limits us.
export async function rpc<T = any>(method: string, params: unknown[]): Promise<T> {
  for (let i = 0; ; i++) {
    const r = await fetch(env.rpcUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), cache: "no-store", signal: AbortSignal.timeout(15_000) });
    const j: any = await r.json().catch(() => ({ error: { message: "RPC " + r.status } }));
    if (!j.error) return j.result as T;
    const msg = String(j.error.message || j.error.code);
    if (i < 3 && (r.status === 429 || /too many/i.test(msg))) { await new Promise((res) => setTimeout(res, 1500 * (i + 1))); continue; }
    throw new RpcError(msg, j.error.code, j.error.data);
  }
}
