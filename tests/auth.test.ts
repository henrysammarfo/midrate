import { describe, it, expect } from "vitest";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { buildMessage, verifySignature, isWallet } from "../lib/siws";
const kp = nacl.sign.keyPair();
const wallet = bs58.encode(kp.publicKey);
const msg = buildMessage("midrate.netlify.app", wallet, "n0nce-abc-123", "2026-12-13T18:00:00.000Z");
const sign = (m: string, k = kp) => bs58.encode(nacl.sign.detached(new TextEncoder().encode(m), k.secretKey));
describe("Sign In With Solana", () => {
  it("message binds host, wallet, nonce and time, and says it moves no money", () => {
    for (const s of ["midrate.netlify.app", wallet, "Nonce: n0nce-abc-123", "Issued At: 2026-12-13T18:00:00.000Z", "does not move any money"]) expect(msg).toContain(s);
  });
  it("accepts the wallet's own signature", () => { expect(verifySignature(msg, sign(msg), wallet)).toBe(true); });
  it("rejects a signature over a different message (e.g. other nonce)", () => { expect(verifySignature(msg, sign(msg.replace("n0nce-abc-123", "other")), wallet)).toBe(false); });
  it("rejects another wallet's signature", () => { expect(verifySignature(msg, sign(msg, nacl.sign.keyPair()), wallet)).toBe(false); });
  it("rejects malformed signatures", () => {
    expect(verifySignature(msg, "abc", wallet)).toBe(false);
    expect(verifySignature(msg, "0OIl".repeat(20), wallet)).toBe(false);
    expect(verifySignature(msg, bs58.encode(new Uint8Array(64)), wallet)).toBe(false);
  });
  it("only accepts 32-byte base58 wallet addresses", () => {
    expect(isWallet(wallet)).toBe(true);
    expect(isWallet("11111111111111111111111111111111")).toBe(true);
    expect(isWallet("not-a-wallet")).toBe(false);
    expect(isWallet(bs58.encode(new Uint8Array(31).fill(7)))).toBe(false);
    expect(isWallet(42)).toBe(false);
  });
});
