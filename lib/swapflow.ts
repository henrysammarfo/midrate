// The browser-side swap flow, written with injected steps so every branch is unit-tested without a wallet or network.
// Rules it enforces: never sign without passing the balance check; sign once per build; never build again while a signed
// swap might still land; retry only the "send" step (the same signed bytes, safe to repeat).
import type { BalanceInfo } from "./balance";

export type AttemptStatus = { status: "built" | "signed" | "sent" | "confirmed" | "failed" | "expired"; signature: string | null; message?: string | null; swap?: unknown };
export class HttpError extends Error { constructor(message: string, public status: number) { super(message); } }
export type FlowDeps = {
  check(quoteId: string): Promise<BalanceInfo>;
  build(quoteId: string): Promise<{ attemptId: number; transaction: string }>;
  sign(txBase64: string): Promise<string>;
  send(attemptId: number, signedBase64: string): Promise<{ signature: string }>;
  status(attemptId: number): Promise<AttemptStatus>;
  sleep(ms: number): Promise<void>;
};
export type FlowStage = "checking" | "building" | "signing" | "sending" | "confirming";
export type FlowResult =
  | { kind: "done"; signature: string; swap: unknown }
  /** Not enough USDC or SOL. Nothing was built and the wallet was never asked to sign. */
  | { kind: "blocked"; messages: string[]; balance: BalanceInfo }
  /** Failed before anything could land. Safe to start again from a fresh quote. */
  | { kind: "error"; stage: FlowStage | "chain"; message: string }
  /** The swap may still land. Do not start another one; it will be recorded when it confirms. */
  | { kind: "pending"; attemptId: number; signature: string | null; message: string };

const msgOf = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

export const WALLET_WAIT_MS = 90_000;
export const NO_RESPONSE = "Your wallet didn't respond. Open Phantom, close any waiting request, then tap the button again. Nothing was sent and you were not charged.";
/** Stops a wallet that never answers (some in-app browsers drop the request without a popup) from leaving the button stuck. */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => { const e = new Error("WalletNoResponse"); e.name = "WalletNoResponse"; reject(e); }, ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

/** Why the sign button can't go yet, in plain words, or null when it can. The button is never silently dead: a tap always says something. */
export function signBlocker(i: { agreed: boolean; connected: boolean; balBusy: boolean; balErr: string; bal: BalanceInfo | null }): string | null {
  if (!i.connected) return "Your wallet isn't connected. Connect the wallet you signed in with, then try again.";
  if (i.balBusy) return "Still checking your wallet's USDC and SOL. Give it a second, then tap again.";
  if (i.balErr || !i.bal) return i.balErr || "We couldn't check your wallet's balance, so we didn't ask you to sign. Tap Check again.";
  if (!i.bal.ok) return (i.bal.messages.length ? i.bal.messages.join(" ") : "Your wallet doesn't have enough USDC or SOL for this swap.") + " Nothing was sent.";
  if (!i.agreed) return "Tick the box above to confirm you understand the risks, then tap again.";
  return null;
}

export function walletErrorMessage(e: unknown): string {
  const t = (e instanceof Error ? e.name + " " + e.message : String(e ?? "")) + " " + String((e as any)?.code ?? "");
  if (/WalletNoResponse/.test(t)) return NO_RESPONSE;
  if (/reject|denied|declin|cancel|4001|dismiss|closed/i.test(t)) return "You cancelled in your wallet. Nothing was sent and you were not charged. Tap the button to try again.";
  if (/blockhash|expired|timeout|timed out/i.test(t)) return "The wallet took too long and the swap request expired. Nothing was sent. Get a fresh quote and try again.";
  if (/not connected|WalletNotConnected|disconnected/i.test(t)) return "Your wallet isn't connected. Connect it and try again.";
  if (/lock/i.test(t)) return "Your wallet is locked. Unlock it, then try again.";
  if (/does not support|not support|SignTransaction/i.test(t)) return "This wallet can't sign this kind of swap. Try Phantom, Solflare or Backpack.";
  return "Your wallet couldn't sign this swap. Nothing was sent. Try again.";
}

export async function runSwap(deps: FlowDeps, quoteId: string, on: (s: FlowStage) => void = () => {}, o: { pollMs?: number; maxPolls?: number; sendTries?: number } = {}): Promise<FlowResult> {
  const pollMs = o.pollMs ?? 2000, maxPolls = o.maxPolls ?? 45, sendTries = o.sendTries ?? 4;
  on("checking");
  let bal: BalanceInfo;
  try { bal = await deps.check(quoteId); } catch (e) { return { kind: "error", stage: "checking", message: msgOf(e, "Couldn't check your balance. Try again.") }; }
  if (!bal.ok) return { kind: "blocked", messages: bal.messages, balance: bal };

  on("building");
  let b: { attemptId: number; transaction: string };
  try { b = await deps.build(quoteId); } catch (e) { return { kind: "error", stage: "building", message: msgOf(e, "Couldn't prepare the swap. Try again.") }; }

  on("signing");
  let signed: string;
  try { signed = await deps.sign(b.transaction); } catch (e) { return { kind: "error", stage: "signing", message: walletErrorMessage(e) }; }

  on("sending");
  let signature: string | null = null;
  for (let i = 0; i < sendTries && !signature; i++) {
    try { signature = (await deps.send(b.attemptId, signed)).signature; break; }
    catch (e) {
      const code = e instanceof HttpError ? e.status : 0;
      // A clear "no" from the server (bad input, rejected by the network, expired): it can never land.
      if (code >= 400 && code < 500 && code !== 429 && code !== 408) return { kind: "error", stage: "sending", message: msgOf(e, "The network rejected this swap. Nothing was charged.") };
      // Anything else (network drop, busy server): ask the server what it saw, then repeat the same signed bytes.
      try {
        const st = await deps.status(b.attemptId);
        if (st.status === "failed" || st.status === "expired") return { kind: "error", stage: "chain", message: st.message || "This swap did not go through. Nothing was charged." };
        if (st.signature && (st.status === "sent" || st.status === "confirmed")) { signature = st.signature; break; }
      } catch { /* still offline: fall through to the retry */ }
      if (i < sendTries - 1) await deps.sleep(1000 * (i + 1));
    }
  }
  if (!signature) {
    return { kind: "pending", attemptId: b.attemptId, signature: null, message: "We lost the connection while sending. Your swap may or may not have gone through. Don't start another one. Reload in a minute and check History; Midrate records it if it landed." };
  }

  on("confirming");
  for (let i = 0; i < maxPolls; i++) {
    await deps.sleep(pollMs);
    let st: AttemptStatus;
    try { st = await deps.status(b.attemptId); } catch { continue; }
    if (st.status === "confirmed") return { kind: "done", signature, swap: st.swap ?? null };
    if (st.status === "failed" || st.status === "expired") return { kind: "error", stage: "chain", message: st.message || "This swap did not go through. Nothing was charged." };
  }
  return { kind: "pending", attemptId: b.attemptId, signature, message: "The swap was sent but Solana hasn't confirmed it yet. Don't start another one. It will appear in History when it lands." };
}
