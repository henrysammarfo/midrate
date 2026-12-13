// Reads what a wallet actually received from a confirmed Solana transaction (jsonParsed). Pure; unit-tested.
export type TokenBal = { accountIndex: number; mint: string; owner?: string; uiTokenAmount: { amount: string; decimals: number } };
export type ParsedTx = {
  meta: { err: unknown; preTokenBalances?: TokenBal[]; postTokenBalances?: TokenBal[] } | null;
  transaction: { message: { accountKeys: ({ pubkey: string; signer: boolean } | string)[] } };
  blockTime?: number | null;
};

function sum(bals: TokenBal[] | undefined, owner: string, mint: string): { atoms: bigint; decimals: number | null } {
  let atoms = 0n, decimals: number | null = null;
  for (const b of bals ?? []) if (b.owner === owner && b.mint === mint) { atoms += BigInt(b.uiTokenAmount.amount); decimals = b.uiTokenAmount.decimals; }
  return { atoms, decimals };
}

export function feePayer(tx: ParsedTx): string {
  const k = tx.transaction.message.accountKeys[0];
  return typeof k === "string" ? k : k.pubkey;
}

export function walletDelta(tx: ParsedTx, owner: string, mint: string): { atoms: bigint; decimals: number | null } {
  const pre = sum(tx.meta?.preTokenBalances, owner, mint), post = sum(tx.meta?.postTokenBalances, owner, mint);
  return { atoms: post.atoms - pre.atoms, decimals: post.decimals ?? pre.decimals };
}

export function readFill(tx: ParsedTx, owner: string, inMint: string, outMint: string) {
  if (!tx.meta) throw new Error("transaction has no result yet");
  if (tx.meta.err) throw new Error("transaction failed on chain");
  const out = walletDelta(tx, owner, outMint), inn = walletDelta(tx, owner, inMint);
  if (out.atoms <= 0n) throw new Error("wallet received none of the output token");
  if (inn.atoms >= 0n) throw new Error("wallet did not spend the input token");
  return { outAtoms: out.atoms, outDecimals: out.decimals!, inAtoms: -inn.atoms, inDecimals: inn.decimals! };
}
