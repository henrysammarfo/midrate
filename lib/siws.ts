import nacl from "tweetnacl";
import bs58 from "bs58";
// Sign In With Solana: the server writes the exact message, the wallet signs it, the server checks the signature.
export const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isWallet(s: unknown): s is string {
  if (typeof s !== "string" || !BASE58.test(s)) return false;
  try { return bs58.decode(s).length === 32; } catch { return false; }
}

export function buildMessage(host: string, wallet: string, nonce: string, issuedAt: string): string {
  return host + " wants you to sign in with your Solana account:\n" + wallet + "\n\nSign in to Midrate. This only proves you own this wallet. It does not move any money or approve any transaction.\n\nURI: https://" + host + "\nNonce: " + nonce + "\nIssued At: " + issuedAt;
}

export function verifySignature(message: string, signatureB58: string, wallet: string): boolean {
  try {
    const sig = bs58.decode(signatureB58);
    if (sig.length !== 64) return false;
    return nacl.sign.detached.verify(new TextEncoder().encode(message), sig, bs58.decode(wallet));
  } catch {
    return false;
  }
}
