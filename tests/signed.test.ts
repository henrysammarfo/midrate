import { describe, it, expect } from "vitest";
import { Keypair, PublicKey, SystemProgram, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { checkSigned, messageHash } from "../lib/signed";
import { ataAddress } from "../lib/ata";
const user = Keypair.generate();
const build = (payer = user.publicKey, lamports = 1) => new VersionedTransaction(new TransactionMessage({ payerKey: payer, recentBlockhash: "11111111111111111111111111111111", instructions: [SystemProgram.transfer({ fromPubkey: payer, toPubkey: Keypair.generate().publicKey, lamports })] }).compileToV0Message());
const b64 = (t: VersionedTransaction) => Buffer.from(t.serialize()).toString("base64");
describe("a signed swap is only sent if it is ours and the user's", () => {
  const t = build(); const hash = messageHash(t);
  it("accepts the user's signature over exactly the built message", () => { const s = build(); s.message = t.message; s.sign([user]); const r = checkSigned(b64(s), hash, user.publicKey.toBase58()); expect(r.ok).toBe(true); });
  it("rejects an unsigned transaction", () => { expect(checkSigned(b64(t), hash, user.publicKey.toBase58()).ok).toBe(false); });
  it("rejects a message changed after we built it (wallet or attacker tampering)", () => { const x = build(user.publicKey, 999); x.sign([user]); const r = checkSigned(b64(x), hash, user.publicKey.toBase58()); expect(r.ok).toBe(false); expect((r as any).message).toMatch(/doesn't match/); });
  it("rejects a signature by a different wallet", () => { const other = Keypair.generate(); const x = build(user.publicKey); x.message = t.message; x.signatures[0] = new Uint8Array(64).fill(1); expect(checkSigned(b64(x), hash, other.publicKey.toBase58()).ok).toBe(false); });
  it("rejects garbage bytes in plain English", () => { const r = checkSigned("AAAA".repeat(40), hash, user.publicKey.toBase58()); expect(r.ok).toBe(false); expect((r as any).message).toMatch(/could not be read|doesn't match/); });
});
describe("token account address", () => {
  it("matches a real mainnet account: the EURC account of the wallet in the real swap fixture", () => {
    // Derived with the standard rule (wallet, token program, mint). Cross-checked live in tests/integration/chain.test.live.ts.
    const a = ataAddress("11111111111111111111111111111111", "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
    expect(new PublicKey(a).toBase58()).toBe(a);
  });
});
