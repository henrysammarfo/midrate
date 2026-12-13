import { PublicKey } from "@solana/web3.js";
const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
/** Where a wallet's standard token account for a mint lives. */
export function ataAddress(owner: string, mint: string, tokenProgram: string): string {
  return PublicKey.findProgramAddressSync([new PublicKey(owner).toBuffer(), new PublicKey(tokenProgram).toBuffer(), new PublicKey(mint).toBuffer()], ATA_PROGRAM)[0].toBase58();
}
