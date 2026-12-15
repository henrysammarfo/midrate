"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { VersionedTransaction } from "@solana/web3.js";
import { useWallet } from "@solana/wallet-adapter-react";
import { api, money, pct, short, SYM } from "@/lib/client";
import { runSwap, HttpError, signBlocker, walletErrorMessage, withTimeout, WALLET_WAIT_MS, type FlowDeps, type FlowStage, type AttemptStatus } from "@/lib/swapflow";
import type { BalanceInfo } from "@/lib/balance";
import { useAuth } from "./Providers";
import { IconClose, IconExternal } from "./Icons";

type Q = { code: string; usd: number; fair: number; quoteId: string; route: { out: number; minOut: number; label: string; slippageBps: number; fetchedAt: string }; loss: { pct: number; lostLocal: number; lostUsd: number } };
type Phase = "review" | "working" | "error" | "pending" | "done";
type Fill = { actualOut: number; quotedOut: number; fairOut: number };
const STALE_MS = 35_000;
const WORKING: Record<FlowStage | "requoting", string> = { checking: "Checking your balance…", building: "Preparing a fresh transaction…", signing: "Approve in your wallet…", sending: "Sending to Solana…", confirming: "Waiting for Solana…", requoting: "Getting a fresh price…" };

const wrap = async <T,>(fn: () => Promise<T>): Promise<T> => { try { return await fn(); } catch (e: any) { throw new HttpError(e?.message || "Something went wrong.", e?.status ?? 0); } };
const b64 = (u: Uint8Array) => { let s = ""; u.forEach((c) => (s += String.fromCharCode(c))); return btoa(s); };

export default function SignSheet({ q, symbol, onClose, requote }: { q: Q; symbol: string; onClose: () => void; requote: () => Promise<Q | null> }) {
  const { wallet, signIn, setPicker } = useAuth();
  const w = useWallet();
  const [ok, setOk] = useState(false);
  const [phase, setPhase] = useState<Phase>("review");
  const [stage, setStage] = useState<FlowStage | "requoting">("checking");
  const [msg, setMsg] = useState("");
  const [info, setInfo] = useState("");
  const [sig, setSig] = useState("");
  const [attempt, setAttempt] = useState<number | null>(null);
  const [fill, setFill] = useState<Fill | null>(null);
  const [bal, setBal] = useState<BalanceInfo | null>(null);
  const [balBusy, setBalBusy] = useState(false);
  const [balErr, setBalErr] = useState("");
  const s = SYM[q.code] || "";
  const connected = !!w.connected && !!w.publicKey && w.publicKey.toBase58() === wallet;

  const checkBalance = useCallback(async () => {
    if (!wallet) return;
    setBalBusy(true); setBalErr("");
    try { setBal(await api<BalanceInfo>("/api/swap/check?quoteId=" + q.quoteId)); }
    catch (e: any) { setBal(null); setBalErr(e?.message || "Couldn't check your balance. Try again."); }
    finally { setBalBusy(false); }
  }, [wallet, q.quoteId]);
  useEffect(() => { setBal(null); checkBalance(); }, [checkBalance]);

  const deps: FlowDeps = {
    check: (id) => wrap(() => api<BalanceInfo>("/api/swap/check?quoteId=" + id)),
    build: (id) => wrap(() => api("/api/swap/build", { method: "POST", body: JSON.stringify({ quoteId: id }) })),
    sign: async (t) => {
      if (!w.connected || !w.publicKey || w.publicKey.toBase58() !== wallet) throw new Error("WalletNotConnected");
      if (!w.signTransaction) throw new Error("This wallet does not support signTransaction");
      const tx = VersionedTransaction.deserialize(Uint8Array.from(atob(t), (c) => c.charCodeAt(0)));
      return b64((await withTimeout(Promise.resolve(w.signTransaction(tx)), WALLET_WAIT_MS)).serialize());
    },
    send: (attemptId, signedTransaction) => { setAttempt(attemptId); return wrap(() => api("/api/swap/send", { method: "POST", body: JSON.stringify({ attemptId, signedTransaction }) })); },
    status: (id) => wrap(() => api<AttemptStatus>("/api/swap/status?attempt=" + id)),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  };

  const msgRef = useRef<HTMLDivElement>(null);
  // On a phone the message can sit below the fold: bring it into view whenever it changes.
  useEffect(() => { if (msg || info) msgRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [msg, info]);

  const go = async () => {
    setMsg(""); setInfo("");
    const why = signBlocker({ agreed: ok, connected, balBusy, balErr, bal });
    if (why) { setMsg(why); if (!bal && !balBusy) checkBalance(); return; }
    try { await run(); } catch (e) { setMsg(walletErrorMessage(e)); setPhase("error"); }
  };
  const run = async () => {
    // A price older than 35 seconds is never signed. Fetch a new one and make the person look at it again.
    if (Date.now() - new Date(q.route.fetchedAt).getTime() > STALE_MS) {
      setPhase("working"); setStage("requoting");
      const f = await requote();
      setPhase("review"); setOk(false);
      if (!f || !f.route) setMsg("No route can fill this right now. Try a smaller amount.");
      else setInfo("The price was out of date, so we fetched a new one. Check the new numbers above, tick the box and tap again.");
      return;
    }
    setPhase("working");
    const res = await runSwap(deps, q.quoteId, setStage);
    if (res.kind === "done") { setSig(res.signature); setFill((res.swap as Fill) ?? null); setPhase("done"); return; }
    if (res.kind === "blocked") { setBal(res.balance); setPhase("review"); return; }
    if (res.kind === "error") { setMsg(res.message); setPhase("error"); return; }
    setSig(res.signature ?? ""); setAttempt(res.attemptId); setMsg(res.message); setPhase("pending");
  };
  const recheck = async () => {
    if (attempt === null) return;
    setPhase("working"); setStage("confirming");
    try {
      const st = await api<AttemptStatus>("/api/swap/status?attempt=" + attempt);
      if (st.status === "confirmed") { setFill((st.swap as Fill) ?? null); setPhase("done"); return; }
      if (st.status === "failed" || st.status === "expired") { setMsg(st.message || "This swap did not go through. Nothing was charged."); setPhase("error"); return; }
      setPhase("pending");
    } catch (e: any) { setMsg(e?.message || "Couldn't check. Try again."); setPhase("pending"); }
  };

  const working = phase === "working";
  const short_ = bal && !bal.ok;
  const canSign = !working && phase !== "pending";
  return (
    <div className="sheet-wrap" role="dialog" aria-modal="true" aria-label="Review and sign" onClick={!working ? onClose : undefined}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head"><h2>Review and sign</h2><button type="button" className="btn btn-ghost btn-sm" aria-label="Close" onClick={onClose}><IconClose /></button></div>
        <div className="kv"><span>You pay</span><b className="num">{money(q.usd)} USDC</b></div>
        <div className="kv"><span>Best route gives</span><b className="num">{s}{money(q.route.out)} {symbol}</b></div>
        <div className="kv"><span>At the fair rate</span><b className="num">{s}{money(q.usd * q.fair)}</b></div>
        <div className="kv"><span>You lose</span><b className="num">{s}{money(q.loss.lostLocal)} ({pct(q.loss.pct)})</b></div>
        <div className="kv"><span>Worst case you accept</span><b className="num">{s}{money(q.route.minOut)} ({q.route.slippageBps / 100}% slippage cap)</b></div>
        <div className="kv"><span>Route</span><b>{q.route.label}</b></div>
        {wallet && phase !== "done" ? (
          <div className="balbox" aria-live="polite">
            {balBusy && !bal ? <p className="hint"><i className="spinner" /> Checking your wallet's USDC and SOL…</p> : null}
            {bal ? <div className="kv"><span>Your wallet</span><b className="num">{money(bal.usdc.have)} USDC · {bal.sol.have.toFixed(4)} SOL</b></div> : null}
            {bal && !short_ && bal.newAccount ? <p className="hint">First time holding {symbol}: Solana opens a small account for it (about 0.002 SOL, refundable if you ever close it).</p> : null}
            {bal?.messages.map((m) => <p key={m} className="error-line" role="alert">{m}</p>)}
            {balErr ? <p className="error-line" role="alert">{balErr}</p> : null}
            {(short_ || balErr) && !working ? <button type="button" className="btn btn-secondary btn-sm" onClick={checkBalance} disabled={balBusy}>{balBusy ? "Checking…" : "Check again"}</button> : null}
          </div>
        ) : null}
        <div className="notice">
          <p><b>Before you sign:</b> this swap happens on Solana mainnet with real money, from your own wallet. Midrate never holds your funds and cannot undo a swap. The price can move until it lands; you will get at least the worst-case amount or the swap fails. Small stablecoins can lose their value or be frozen by their issuer. This is not financial advice.</p>
          <label className="check"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /> I understand and I am responsible for this swap.</label>
        </div>
        {!wallet ? <button type="button" className="btn btn-primary btn-lg full" onClick={() => signIn()}>Sign in with your wallet first</button> : !connected ? (
          <button type="button" className="btn btn-primary btn-lg full" onClick={() => (w.wallet ? w.connect().catch(() => setPicker(true)) : setPicker(true))}>Connect the wallet you signed in with</button>
        ) : phase === "done" ? (
          <div className="stack-sm reveal-in">
            {fill ? <>
              <div className="kv"><span>Quoted</span><b className="num">{s}{money(fill.quotedOut)}</b></div>
              <div className="kv"><span>Actually received</span><b className="num">{s}{money(fill.actualOut)}</b></div>
              <div className="kv"><span>Against the fair rate</span><b className="num">{pct(((fill.fairOut - fill.actualOut) / fill.fairOut) * 100)}</b></div></> : <p className="hint">Swap confirmed. It is listed in History.</p>}
            {sig ? <a className="link" href={"https://solscan.io/tx/" + sig} target="_blank" rel="noreferrer">View {short(sig, 6)} on Solscan <IconExternal width={16} /></a> : null}
          </div>
        ) : phase === "pending" ? (
          <button type="button" className="btn btn-secondary btn-lg full" onClick={recheck} disabled={attempt === null}>Check again</button>
        ) : (
          <button type="button" className={"btn btn-break btn-lg full" + (phase === "error" ? " is-error" : "")} disabled={!canSign} onClick={go} data-loading={working || undefined}>
            {working ? <><i className="spinner" />{WORKING[stage]}</> : phase === "error" ? "Try again" : "Sign swap in wallet"}
          </button>
        )}
        <div ref={msgRef}>
          {info ? <p className="hint" role="status">{info}</p> : null}
          {msg ? <p className={phase === "pending" ? "hint" : "error-line"} role="alert">{msg}</p> : null}
        </div>
        {sig && phase !== "done" ? <a className="link" href={"https://solscan.io/tx/" + sig} target="_blank" rel="noreferrer">Transaction {short(sig, 6)} <IconExternal width={16} /></a> : null}
      </div>
    </div>
  );
}
