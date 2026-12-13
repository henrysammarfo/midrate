import "server-only";
import { rpc } from "./rpc";
import { ataAddress } from "./ata";
import { USDC_MINT, pairByMint } from "./pairs";
import { mintInfo } from "./market";
import { checkBalance, type BalanceInfo } from "./balance";

const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
/** Live wallet balances from the Solana network: SOL, USDC (all USDC accounts added up) and whether the output token account exists. */
export async function walletBalances(wallet: string, outMint: string, outProgram: string) {
  const ata = ataAddress(wallet, outMint, outProgram);
  const [sol, usdc, out] = await Promise.all([
    rpc<{ value: number }>("getBalance", [wallet, { commitment: "confirmed" }]),
    rpc<{ value: { account: { data: { parsed: { info: { tokenAmount: { amount: string } } } } } }[] }>("getTokenAccountsByOwner", [wallet, { mint: USDC_MINT }, { encoding: "jsonParsed", commitment: "confirmed" }]),
    rpc<{ value: unknown | null }>("getAccountInfo", [ata, { encoding: "base64", commitment: "confirmed", dataSlice: { offset: 0, length: 0 } }]),
  ]);
  let usdcAtoms = 0n;
  for (const a of usdc.value) usdcAtoms += BigInt(a.account.data.parsed.info.tokenAmount.amount);
  return { solLamports: BigInt(sol.value), usdcAtoms, hasOutAccount: out.value !== null };
}

export async function balanceForQuote(wallet: string, quoteRaw: { outputMint: string }, usd: number): Promise<BalanceInfo> {
  const pair = pairByMint(quoteRaw.outputMint);
  if (!pair) throw new Error("mint not found");
  const mi = await mintInfo(pair.mint);
  const b = await walletBalances(wallet, pair.mint, mi.value.program || TOKEN_PROGRAM);
  return checkBalance({ usd, ...b, outSymbol: pair.symbol });
}

/** Ask the network to run the transaction without sending it. Nothing is charged. */
export async function simulate(txBase64: string): Promise<{ err: unknown; logs: string[] }> {
  const r = await rpc<{ value: { err: unknown; logs: string[] | null } }>("simulateTransaction", [txBase64, { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true, commitment: "processed" }]);
  return { err: r.value.err, logs: r.value.logs ?? [] };
}
