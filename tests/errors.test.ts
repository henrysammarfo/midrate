import { describe, it, expect } from "vitest";
import { plainError, UserError } from "../lib/errors";
describe("plain errors", () => {
  it("keeps our own plain messages and their status", () => { expect(plainError(new UserError("Pick a currency", 400))).toEqual({ message: "Pick a currency", status: 400 }); });
  it("hides raw upstream text, keys and stack names", () => {
    for (const raw of ["Jupiter quote 500", "Jupiter swap 429", "Coingecko 429", "RPC Too many requests from your IP", "TimeoutError: The operation was aborted due to timeout", "TypeError: fetch failed", "Daily Coingecko budget used", "Error: relation \"quotes\" does not exist abcdefghijklmnopqrstuvwxyz0123456789ABCDEF"]) {
      const p = plainError(new Error(raw));
      expect(p.message).not.toMatch(/RPC|Jupiter|Coingecko 4|TypeError|relation|abcdefghijklmnop|Timeout/);
      expect(p.message.length).toBeGreaterThan(20);
      expect([502, 503, 504]).toContain(p.status);
    }
  });
  it("an unknown crash says nothing was sent from the wallet", () => { expect(plainError(new Error("boom")).message).toMatch(/Nothing was sent from your wallet/); expect(plainError("weird")).toBeTruthy(); expect(plainError(undefined).status).toBe(502); });
  it("a busy route finder says to wait, a slow call says too long", () => { expect(plainError(new Error("Jupiter quote 429")).message).toMatch(/busy/); expect(plainError(new Error("Jupiter quote 429")).status).toBe(503); expect(plainError(new Error("aborted")).status).toBe(504); });
});
