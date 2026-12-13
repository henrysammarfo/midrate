// One amount rule for the browser and the server, with plain-English reasons. Pure; unit-tested.
export const MIN_USD = 1;
export const MAX_USD = 20000;
export type AmountResult = { ok: true; usd: number } | { ok: false; message: string };
const bad = (message: string): AmountResult => ({ ok: false, message });

export function validateAmount(raw: unknown): AmountResult {
  if (raw === null || raw === undefined) return bad("Enter an amount in dollars, for example 5.");
  let s = typeof raw === "number" ? (Number.isFinite(raw) ? String(raw) : "x") : String(raw);
  s = s.trim().replace(/^\$\s*/, "").replace(/,/g, "");
  if (!s) return bad("Enter an amount in dollars, for example 5.");
  if (s.startsWith("-")) return bad("The amount can't be negative. Enter how many dollars you want to swap.");
  if (!/^\d+(\.\d+)?$/.test(s)) return bad("Enter the amount as a plain number, like 5 or 2000.50.");
  const dec = s.split(".")[1] ?? "";
  if (dec.length > 2) return bad("Use at most 2 decimal places, for example 5.25.");
  if (s.replace(".", "").length > 12) return bad("The most Midrate quotes at once is $20,000. For more, split it into several swaps.");
  const usd = Number(s);
  if (usd === 0) return bad("The amount must be more than zero. The smallest swap is $1.");
  if (usd < MIN_USD) return bad("The smallest swap is $1. You entered $" + s + ".");
  if (usd > MAX_USD) return bad("The most Midrate quotes at once is $20,000. For more, split it into several swaps.");
  return { ok: true, usd };
}
