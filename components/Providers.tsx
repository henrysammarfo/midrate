"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ConnectionProvider, WalletProvider, useWallet } from "@solana/wallet-adapter-react";
import bs58 from "bs58";
import { api } from "@/lib/client";
import { decideSync, NOTICE } from "@/lib/sessionsync";
import { IconClose } from "./Icons";

type Auth = { wallet: string | null; loading: boolean; busy: boolean; error: string | null; notice: string | null; signIn: () => Promise<void>; signOut: (everywhere?: boolean) => Promise<void>; picker: boolean; setPicker: (v: boolean) => void };
const Ctx = createContext<Auth | null>(null);
export const useAuth = () => useContext(Ctx)!;

export function signInMessage(e: any): string {
  const t = String(e?.name || "") + " " + String(e?.message || "") + " " + String(e?.code || "");
  if (e?.status) return e.message;
  if (/reject|denied|declin|cancel|4001|dismiss|closed/i.test(t)) return "You cancelled in your wallet. Tap Sign in to try again.";
  if (/signMessage|not support|cannot sign messages/i.test(t)) return "This wallet can't sign a sign-in message. Try Phantom, Solflare or Backpack.";
  if (/lock/i.test(t)) return "Your wallet is locked. Unlock it, then try again.";
  return "Sign-in didn't finish. Open your wallet and try again.";
}

function AuthProvider({ children }: { children: ReactNode }) {
  const w = useWallet();
  const [wallet, setWallet] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [want, setWant] = useState(false);
  const walletRef = useRef<string | null>(null);
  const wasConnected = useRef(false);
  const manual = useRef(false);
  useEffect(() => { walletRef.current = wallet; }, [wallet]);

  // Swaps that landed while the page was closed are picked up by signature and recorded once.
  const catchUp = useCallback(() => {
    api<{ recorded: number }>("/api/swap/pending").then((r) => {
      if (r.recorded > 0) setNotice(r.recorded + (r.recorded === 1 ? " swap that finished while you were away was added to History." : " swaps that finished while you were away were added to History."));
    }).catch(() => {});
  }, []);
  const refreshMe = useCallback(async (first = false) => {
    try {
      const r = await api<{ wallet: string | null }>("/api/me");
      if (walletRef.current && !r.wallet) setNotice(NOTICE.expired);
      setWallet(r.wallet);
      if (first && r.wallet) catchUp();
    } catch { /* offline: keep what we have */ } finally { if (first) setLoading(false); }
  }, [catchUp]);
  useEffect(() => { refreshMe(true); }, [refreshMe]);
  // The session may end while the tab is open (7 days, another device signing out everywhere): check when the tab comes back.
  useEffect(() => {
    const re = () => { if (document.visibilityState === "visible") refreshMe(); };
    const expired = () => { if (walletRef.current) { setWallet(null); setNotice(NOTICE.expired); } };
    document.addEventListener("visibilitychange", re); addEventListener("focus", re); addEventListener("pageshow", re); addEventListener("mr:expired", expired);
    return () => { document.removeEventListener("visibilitychange", re); removeEventListener("focus", re); removeEventListener("pageshow", re); removeEventListener("mr:expired", expired); };
  }, [refreshMe]);

  // Keep the wallet and the server session telling the same story.
  useEffect(() => {
    if (w.connected) wasConnected.current = true;
    const act = decideSync({ serverWallet: wallet, connected: w.connected, connecting: w.connecting, connectedWallet: w.publicKey?.toBase58() ?? null, wasConnected: wasConnected.current });
    if (act === "ok" || manual.current) return;
    api("/api/auth/logout", { method: "POST", body: "{}" }).catch(() => {});
    setWallet(null);
    setNotice(act === "logout-switched" ? NOTICE.switched : NOTICE.disconnected);
    if (act === "logout-disconnected") wasConnected.current = false;
  }, [wallet, w.connected, w.connecting, w.publicKey]);

  const finish = useCallback(async () => {
    if (!w.publicKey) throw new Error("WalletNotConnected");
    if (!w.signMessage) throw new Error("cannot sign messages");
    const pk = w.publicKey.toBase58();
    const n = await api<{ nonce: string; message: string }>("/api/auth/nonce", { method: "POST", body: JSON.stringify({ wallet: pk }) });
    const sig = await w.signMessage(new TextEncoder().encode(n.message));
    const r = await api<{ wallet: string }>("/api/auth/verify", { method: "POST", body: JSON.stringify({ nonce: n.nonce, signature: bs58.encode(sig) }) });
    setWallet(r.wallet);
    setNotice(null);
    catchUp();
  }, [w, catchUp]);

  useEffect(() => {
    if (!want || !w.connected) return;
    setWant(false);
    setBusy(true);
    finish().catch((e) => setError(signInMessage(e))).finally(() => setBusy(false));
  }, [want, w.connected, finish]);
  // Wallet connection errors (only shown when the person just asked to connect).
  useEffect(() => {
    const h = (ev: Event) => { if (want || busy) { setError(String((ev as CustomEvent).detail)); setWant(false); } };
    addEventListener("mr:walleterror", h); return () => removeEventListener("mr:walleterror", h);
  }, [want, busy]);

  const signIn = useCallback(async () => {
    setError(null); setNotice(null);
    if (w.connected) { setBusy(true); try { await finish(); } catch (e: any) { setError(signInMessage(e)); } finally { setBusy(false); } return; }
    if (w.wallet) { setWant(true); w.connect().catch(() => {}); return; }
    setPicker(true);
    setWant(true);
  }, [w, finish]);

  const signOut = useCallback(async (everywhere = false) => {
    manual.current = true;
    await api("/api/auth/logout", { method: "POST", body: JSON.stringify({ everywhere }) }).catch(() => {});
    setWallet(null); setNotice(null); wasConnected.current = false;
    await w.disconnect().catch(() => {});
    setTimeout(() => { manual.current = false; }, 800);
  }, [w]);

  const v = useMemo(() => ({ wallet, loading, busy, error, notice, signIn, signOut, picker, setPicker }), [wallet, loading, busy, error, notice, signIn, signOut, picker]);
  return (
    <Ctx.Provider value={v}>
      {notice ? <div className="mr-banner" role="status"><span>{notice}</span><button type="button" aria-label="Dismiss" onClick={() => setNotice(null)}><IconClose width={18} height={18} /></button></div> : null}
      {children}
    </Ctx.Provider>
  );
}

export default function Providers({ children }: { children: ReactNode }) {
  const endpoint = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
  // wallets=[]: the kit finds every Wallet Standard wallet in the browser (Phantom, Solflare, Backpack and more). autoConnect reconnects the last wallet on reload.
  const onError = useCallback((e: Error) => {
    const t = (e?.name || "") + " " + (e?.message || "");
    const msg = /reject|denied|declin|cancel|4001/i.test(t) ? "You cancelled in your wallet. Tap Sign in to try again." : /NotReady|not installed/i.test(t) ? "That wallet isn't available in this browser. Install it or open Midrate inside the wallet's app." : "The wallet didn't connect. Open it and try again.";
    dispatchEvent(new CustomEvent("mr:walleterror", { detail: msg }));
  }, []);
  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={[]} autoConnect onError={onError}>
        <AuthProvider>{children}</AuthProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
