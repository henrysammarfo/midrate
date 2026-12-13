import { PAIRS } from "./pairs";
// Reads plain requests like "turn $2,000 into euros" or "500 pesos". Pure; unit-tested.
const WORDS: Record<string, string> = { euro: "eur", euros: "eur", eur: "eur", eurc: "eur", "€": "eur", franc: "chf", francs: "chf", chf: "chf", swiss: "chf", vchf: "chf", pound: "gbp", pounds: "gbp", gbp: "gbp", sterling: "gbp", "£": "gbp", vgbp: "gbp", peso: "mxn", pesos: "mxn", mxn: "mxn", mxne: "mxn", mexican: "mxn", singapore: "sgd", sgd: "sgd", xsgd: "sgd" };
export function parseAsk(text: string): { usd: number | null; code: string | null } {
  const t = String(text || "").toLowerCase().slice(0, 120);
  const m = t.replace(/,(?=\d{3})/g, "").match(/(\d+(?:\.\d+)?)\s*(k)?/);
  let usd = m ? Number(m[1]) * (m[2] ? 1000 : 1) : null;
  if (usd !== null && (!Number.isFinite(usd) || usd <= 0)) usd = null;
  let code: string | null = null;
  for (const tok of t.split(/[^a-z€£]+|(?=[€£])/)) if (WORDS[tok]) { code = WORDS[tok]; break; }
  if (!code) for (const p of PAIRS) if (t.includes(p.currency.toLowerCase())) code = p.code;
  return { usd, code };
}
