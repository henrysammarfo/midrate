"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ConnectionProvider, WalletProvider, useWallet } from "@solana/wallet-adapter-react";
import bs58 from "bs58";
import { api } from "@/lib/client";

type Auth = { wallet: string | null; loading: boolean; busy: boolean; error: string | null; signIn: () => Promise<void>; signOut: (everywhere?: boolean) => Promise<void>; picker: boolean; setPicker: (v: boolean) => void };
const Ctx = createContext<Auth | null>(null);
export const useAuth = () => useContext(Ctx)!;

function AuthProvider({ children }: { children: ReactNode }) {
  const w = useWallet();
  const [wallet, setWallet] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [want, setWant] = useState(false);
  useEffect(() => { api<{ wallet: string | null }>("/api/me").then((r) => setWallet(r.wallet)).catch(() => {}).finally(() => setLoading(false)); }, []);

  const finish = useCallback(async () => {
    if (!w.publicKey || !w.signMessage) throw new Error("This wallet cannot sign messages.");
    const pk = w.publicKey.toBase58();
    const n = await api<{ nonce: string; message: string }>("/api/auth/nonce", { method: "POST", body: JSON.stringify({ wallet: pk }) });
    const sig = await w.signMessage(new TextEncoder().encode(n.message));
    const r = await api<{ wallet: string }>("/api/auth/verify", { method: "POST", body: JSON.stringify({ nonce: n.nonce, signature: bs58.encode(sig) }) });
    setWallet(r.wallet);
  }, [w]);

  useEffect(() => {
    if (!want || !w.connected) return;
    setWant(false);
    setBusy(true);
    finish().catch((e) => setError(e?.message || "Sign-in failed")).finally(() => setBusy(false));
  }, [want, w.connected, finish]);

  const signIn = useCallback(async () => {
    setError(null);
    if (w.connected) { setBusy(true); try { await finish(); } catch (e: any) { setError(e?.message || "Sign-in failed"); } finally { setBusy(false); } return; }
    setPicker(true);
    setWant(true);
  }, [w.connected, finish]);

  const signOut = useCallback(async (everywhere = false) => {
    await api("/api/auth/logout", { method: "POST", body: JSON.stringify({ everywhere }) }).catch(() => {});
    setWallet(null);
    w.disconnect().catch(() => {});
  }, [w]);

  const v = useMemo(() => ({ wallet, loading, busy, error, signIn, signOut, picker, setPicker }), [wallet, loading, busy, error, signIn, signOut, picker]);
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}

export default function Providers({ children }: { children: ReactNode }) {
  const endpoint = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={[]} autoConnect={false}>
        <AuthProvider>{children}</AuthProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
