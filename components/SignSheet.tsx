"use client";
import { useState } from "react";
import { VersionedTransaction } from "@solana/web3.js";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { api, money, pct, short, SYM } from "@/lib/client";
import { useAuth } from "./Providers";
import { IconClose, IconExternal } from "./Icons";

type Q = { code: string; usd: number; fair: number; quoteId: string; route: { out: number; minOut: number; label: string; slippageBps: number; fetchedAt: string }; loss: { pct: number; lostLocal: number; lostUsd: number } };
type Step = "review" | "building" | "signing" | "confirming" | "done" | "error";

export default function SignSheet({ q, symbol, onClose, requote }: { q: Q; symbol: string; onClose: () => void; requote: () => Promise<Q | null> }) {
  const { wallet, signIn } = useAuth();
  const w = useWallet();
  const { connection } = useConnection();
  const [ok, setOk] = useState(false);
  const [step, setStep] = useState<Step>("review");
  const [err, setErr] = useState("");
  const [sig, setSig] = useState("");
  const [fill, setFill] = useState<{ actualOut: number; quotedOut: number; fairOut: number } | null>(null);
  const s = SYM[q.code] || "";
  const go = async () => {
    setErr("");
    try {
      let quote = q;
      if (Date.now() - new Date(q.route.fetchedAt).getTime() > 35_000) { setStep("building"); const f = await requote(); if (!f) throw new Error("No route right now."); quote = f; }
      setStep("building");
      const b = await api<{ transaction: string }>("/api/swap/build", { method: "POST", body: JSON.stringify({ quoteId: quote.quoteId }) });
      if (!w.publicKey || w.publicKey.toBase58() !== wallet) throw new Error("Connect the same wallet you signed in with.");
      const tx = VersionedTransaction.deserialize(Uint8Array.from(atob(b.transaction), (c) => c.charCodeAt(0)));
      setStep("signing");
      const signature = await w.sendTransaction(tx, connection, { skipPreflight: false, maxRetries: 3 });
      setSig(signature);
      setStep("confirming");
      for (let i = 0; i < 25; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        try { const row = await api("/api/swap/confirm", { method: "POST", body: JSON.stringify({ quoteId: quote.quoteId, signature }) }); setFill(row); setStep("done"); return; }
        catch (e: any) { if (e.status !== 425) throw e; }
      }
      throw new Error("Not confirmed after 75 seconds. Check the explorer link; History updates once it lands.");
    } catch (e: any) { setErr(e?.message || "Something went wrong"); setStep("error"); }
  };
  return (
    <div className="sheet-wrap" role="dialog" aria-modal="true" aria-label="Review and sign" onClick={step === "review" || step === "error" || step === "done" ? onClose : undefined}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head"><h2>Review and sign</h2><button type="button" className="btn btn-ghost btn-sm" aria-label="Close" onClick={onClose}><IconClose /></button></div>
        <div className="kv"><span>You pay</span><b className="num">{money(q.usd)} USDC</b></div>
        <div className="kv"><span>Best route gives</span><b className="num">{s}{money(q.route.out)} {symbol}</b></div>
        <div className="kv"><span>At the fair rate</span><b className="num">{s}{money(q.usd * q.fair)}</b></div>
        <div className="kv"><span>You lose</span><b className="num">{s}{money(q.loss.lostLocal)} ({pct(q.loss.pct)})</b></div>
        <div className="kv"><span>Worst case you accept</span><b className="num">{s}{money(q.route.minOut)} ({q.route.slippageBps / 100}% slippage cap)</b></div>
        <div className="kv"><span>Route</span><b>{q.route.label}</b></div>
        <div className="notice">
          <p><b>Before you sign:</b> this swap happens on Solana mainnet with real money, from your own wallet. Midrate never holds your funds and cannot undo a swap. The price can move until it lands; you will get at least the worst-case amount or the swap fails. Small stablecoins can lose their value or be frozen by their issuer. This is not financial advice.</p>
          <label className="check"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /> I understand and I am responsible for this swap.</label>
        </div>
        {!wallet ? <button type="button" className="btn btn-primary btn-lg full" onClick={() => signIn()}>Sign in with your wallet first</button> : (
          step === "done" && fill ? (
            <div className="stack-sm reveal-in">
              <div className="kv"><span>Quoted</span><b className="num">{s}{money(fill.quotedOut)}</b></div>
              <div className="kv"><span>Actually received</span><b className="num">{s}{money(fill.actualOut)}</b></div>
              <div className="kv"><span>Against the fair rate</span><b className="num">{pct(((fill.fairOut - fill.actualOut) / fill.fairOut) * 100)}</b></div>
              <a className="link" href={"https://solscan.io/tx/" + sig} target="_blank" rel="noreferrer">View {short(sig, 6)} on Solscan <IconExternal width={16} /></a>
            </div>
          ) : (
            <button type="button" className={"btn btn-break btn-lg full" + (step === "error" ? " is-error" : "")} disabled={!ok || ["building", "signing", "confirming"].includes(step)} onClick={go} data-loading={["building", "signing", "confirming"].includes(step) || undefined}>
              {step === "building" ? <><i className="spinner" />Preparing a fresh transaction…</> : step === "signing" ? <><i className="spinner" />Approve in your wallet…</> : step === "confirming" ? <><i className="spinner" />Waiting for Solana…</> : step === "error" ? "Try again" : "Sign swap in wallet"}
            </button>
          )
        )}
        {err ? <p className="error-line" role="alert">{err}</p> : null}
        {sig && step !== "done" ? <a className="link" href={"https://solscan.io/tx/" + sig} target="_blank" rel="noreferrer">Transaction {short(sig, 6)} <IconExternal width={16} /></a> : null}
      </div>
    </div>
  );
}
