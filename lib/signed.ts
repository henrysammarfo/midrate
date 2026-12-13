import { createHash } from "node:crypto";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { PublicKey, VersionedTransaction } from "@solana/web3.js";

export const messageHash = (tx: VersionedTransaction) => createHash("sha256").update(tx.message.serialize()).digest("hex");

/** A signed swap is accepted only if it is exactly the transaction we built and the signer is the signed-in wallet. */
export function checkSigned(signedBase64: string, expectedHash: string, wallet: string): { ok: true; signature: string } | { ok: false; message: string } {
  const no = { ok: false as const, message: "The signed swap doesn't match the one we prepared, so it was not sent. Nothing was charged. Get a fresh quote and try again." };
  let tx: VersionedTransaction;
  try { tx = VersionedTransaction.deserialize(Buffer.from(signedBase64, "base64")); } catch { return { ok: false, message: "That signed swap could not be read. Try again from a fresh quote." }; }
  const sig0 = tx.signatures[0];
  if (tx.signatures.length !== 1 || !sig0 || messageHash(tx) !== expectedHash) return no;
  try { if (!nacl.sign.detached.verify(tx.message.serialize(), sig0, new PublicKey(wallet).toBytes())) return no; } catch { return no; }
  return { ok: true, signature: bs58.encode(sig0) };
}
