// Maps what the Solana network (or a simulation) says went wrong into plain English. Pure; unit-tested.
export type TxProblem = { code: "no_sol" | "low_sol" | "low_usdc" | "low_funds" | "slippage" | "expired" | "compute" | "other"; message: string; /** true = the transaction can never land, safe to start over */ definitive: boolean };

const NO_SOL = "This wallet has no SOL to pay network fees. Add a little SOL (about 0.004) and try again.";
const LOW_SOL = "Not enough SOL to pay the network fee and open your new token account. Add a little SOL and try again.";
const LOW_USDC = "Your wallet doesn't hold enough USDC for this swap. Check your balance or lower the amount.";
const LOW_FUNDS = "Your wallet doesn't have enough USDC, or enough SOL for fees, to finish this swap. Check both balances and try again.";
const BAD_USDC = "Your USDC account couldn't be used for this swap. Check that the wallet holds USDC on Solana.";
const SLIP = "The price moved more than your slippage limit before the swap could run, so the network stopped it. You were not charged the swap. Get a fresh quote and try again.";
const EXP = "This swap took too long and expired before it reached the network. Nothing was charged. Get a fresh quote and try again.";

export function mapTxError(err: unknown, logs: string[] = []): TxProblem {
  const text = (typeof err === "string" ? err : JSON.stringify(err ?? "")) + " " + logs.join(" ");
  if (/BlockhashNotFound/i.test(text)) return { code: "expired", message: EXP, definitive: true };
  if (/AccountNotFound|InvalidAccountForFee/i.test(text)) return { code: "no_sol", message: NO_SOL, definitive: true };
  if (/AccountNotFound/i.test(text)) return { code: "no_sol", message: NO_SOL, definitive: true };
  if (/InsufficientFundsForFee/i.test(text)) return { code: "low_sol", message: LOW_SOL, definitive: true };
  if (/InsufficientFundsForRent/i.test(text)) return { code: "low_sol", message: LOW_SOL, definitive: true };
  if (/Attempt to debit an account but found no record of a prior credit/i.test(text)) return { code: "no_sol", message: NO_SOL, definitive: true };
  // Jupiter program errors (developers.jup.ag common-errors): 6001 slippage, 6017 exact-out mismatch (like slippage), 6024 insufficient funds, 6025 bad token account.
  if (/"Custom":6024\b|0x1788/i.test(text)) return { code: "low_funds", message: LOW_FUNDS, definitive: true };
  if (/"Custom":6025\b|0x1789/i.test(text)) return { code: "low_usdc", message: BAD_USDC, definitive: true };
  if (/slippage|AmountOutBelowMinimum|ExceededSlippage|SlippageToleranceExceeded|"Custom":(6001|6017)\b|0x1771|0x1791/i.test(text)) return { code: "slippage", message: SLIP, definitive: true };
  if (/insufficient (funds|lamports)|"Custom":1[,}\]]|custom program error: 0x1\b/i.test(text)) {
    // Token program "insufficient funds" (error 1) means the USDC balance is short; a system-program one means SOL.
    if (/system program|11111111111111111111111111111111.*insufficient lamports|insufficient lamports/i.test(text)) return { code: "low_sol", message: LOW_SOL, definitive: true };
    return { code: "low_usdc", message: LOW_USDC, definitive: true };
  }
  if (/ComputationalBudgetExceeded|exceeded CUs|ProgramFailedToComplete|compute budget/i.test(text)) return { code: "compute", message: "The network ran out of compute room for this swap. Nothing was charged. Try again.", definitive: true };
  return { code: "other", message: "The Solana network rejected this swap in a safety check, and nothing was sent. Get a fresh quote and try again.", definitive: true };
}
