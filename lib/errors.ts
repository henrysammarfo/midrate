// Turns any failure into a sentence a person can act on. Raw upstream text never reaches the screen.
export class UserError extends Error {
  constructor(message: string, public status = 400) { super(message); this.name = "UserError"; }
}
export type Plain = { message: string; status: number };

export function plainError(e: unknown): Plain {
  if (e instanceof UserError) return { message: e.message, status: e.status };
  const raw = e instanceof Error ? (e.name + " " + e.message) : String(e ?? "");
  if (/Daily Coingecko budget/i.test(raw)) return { message: "Today's rate-data allowance is used up, so only the last saved numbers can be shown. Try again later.", status: 503 };
  if (/Coingecko key missing/i.test(raw)) return { message: "Rate data is not set up on this server yet.", status: 503 };
  if (/Coingecko (429|5\d\d)|Coingecko/i.test(raw)) return { message: "The rate-data service is busy right now. Try again in a minute.", status: 503 };
  if (/Jupiter (quote|swap) (429)/i.test(raw)) return { message: "The route finder is busy. Wait a few seconds and try again.", status: 503 };
  if (/Jupiter/i.test(raw)) return { message: "The route finder did not answer. Try again in a few seconds.", status: 503 };
  if (/TimeoutError|AbortError|aborted|timed out|ETIMEDOUT/i.test(raw)) return { message: "That took too long. Try again.", status: 504 };
  if (/RPC|Too many requests|429|fetch failed|ECONN|ENOTFOUND/i.test(raw)) return { message: "The Solana network connection is busy. Try again in a few seconds.", status: 503 };
  if (/mint not found/i.test(raw)) return { message: "Couldn't read this token from the Solana network. Try again in a moment.", status: 503 };
  return { message: "Something went wrong on our side. Nothing was sent from your wallet. Try again.", status: 502 };
}
