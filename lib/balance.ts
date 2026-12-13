// What a wallet needs before a swap, and the sentence to show when it falls short. Pure; unit-tested.
export const USDC_DECIMALS = 6;
export const LAMPORTS_PER_SOL = 1_000_000_000n;
export const BASE_FEE = 5_000n; // one signature
export const PRIORITY_CAP = 100_000n; // the most we ask Jupiter to spend on priority (also capped in the build)
export const TOKEN_ACCOUNT_RENT = 2_039_280n; // rent-exempt deposit for one new token account
export const WALLET_RESERVE = 890_880n; // Solana keeps this much in every wallet account

export type BalanceInput = { usd: number; usdcAtoms: bigint; solLamports: bigint; hasOutAccount: boolean; outSymbol: string };
export type BalanceInfo = {
  ok: boolean;
  messages: string[];
  newAccount: boolean;
  usdc: { have: number; need: number };
  sol: { have: number; need: number };
};

export const usdcNeeded = (usd: number): bigint => BigInt(Math.round(usd * 100)) * 10_000n;
export function solNeeded(hasOutAccount: boolean): bigint {
  return BASE_FEE + PRIORITY_CAP + (hasOutAccount ? 0n : TOKEN_ACCOUNT_RENT) + WALLET_RESERVE;
}
const solText = (l: bigint) => (Number(l) / 1e9).toFixed(4);
const solUp = (l: bigint) => (Math.ceil(Number(l) / 1e5) / 1e4).toFixed(4); // round up to 4 decimals
const usdcText = (a: bigint) => (Number(a) / 1e6).toFixed(2);

export function checkBalance(i: BalanceInput): BalanceInfo {
  const needUsdc = usdcNeeded(i.usd), needSol = solNeeded(i.hasOutAccount);
  const messages: string[] = [];
  if (i.usdcAtoms < needUsdc) {
    messages.push(i.usdcAtoms === 0n
      ? "This wallet has no USDC on Solana. This swap needs " + usdcText(needUsdc) + " USDC."
      : "You have " + usdcText(i.usdcAtoms) + " USDC, this swap needs " + usdcText(needUsdc) + ".");
  }
  if (i.solLamports < needSol) {
    const why = i.hasOutAccount
      ? "the network fee and the small balance Solana keeps in every wallet"
      : "the network fee, about 0.002 SOL to open your " + i.outSymbol + " account, and the small balance Solana keeps in every wallet";
    messages.push(i.solLamports === 0n
      ? "This wallet has no SOL. You need about " + solUp(needSol) + " SOL for " + why + "."
      : "You need about " + solUp(needSol) + " SOL for " + why + ". You have " + solText(i.solLamports) + " SOL.");
  }
  return {
    ok: messages.length === 0, messages, newAccount: !i.hasOutAccount,
    usdc: { have: Number(i.usdcAtoms) / 1e6, need: Number(needUsdc) / 1e6 },
    sol: { have: Number(i.solLamports) / 1e9, need: Number(needSol) / 1e9 },
  };
}
