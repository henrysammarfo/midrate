"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/Providers";
import NeedSignIn from "@/components/NeedSignIn";
import { IconExternal, IconLogout } from "@/components/Icons";
import { api, money, pct, short, SYM } from "@/lib/client";
import { pairByCode } from "@/lib/pairs";

export default function History() {
  const { wallet, loading, signOut } = useAuth();
  const [rows, setRows] = useState<any[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!wallet) { setRows(null); return; }
    let live = true;
    const load = () => api("/api/swaps").then((r) => { if (live) setRows(r.swaps); }).catch((e) => { if (live) setErr(e.message); });
    load();
    // A swap confirmed while the page was closed is picked up by its signature and shown here once.
    api<{ recorded: number }>("/api/swap/pending").then((r) => { if (r.recorded > 0) load(); }).catch(() => {});
    return () => { live = false; };
  }, [wallet]);
  return (
    <section className="dp pg">
      <div className="lhead"><h2>Your swaps</h2><p>Read from the Solana transaction itself after it lands, never from what the app expected.</p></div>
      {loading ? null : !wallet ? <NeedSignIn what="your swaps" /> : (
        <div className="stack">
          {err ? <p className="error-line">{err}</p> : null}
          <div className="list">
            <div className="list-head"><span className="field-label">Signed in as {short(wallet, 5)}</span><span className="chips"><button type="button" className="btn btn-secondary btn-sm" onClick={() => signOut(false)}><IconLogout width={16} />Sign out</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => signOut(true)}>Sign out everywhere</button></span></div>
            {rows === null ? <div className="row"><span className="skeleton" style={{ height: 40, width: "100%" }} /></div> : rows.length === 0 ? <p className="empty row">No swaps yet. Swaps you sign on the Swap tab show up here with the quote next to what you really got.</p> : rows.map((r) => {
              const s = SYM[r.pair] || "";
              return (
                <a key={r.id} className="row" href={"https://solscan.io/tx/" + r.signature} target="_blank" rel="noreferrer">
                  <span className="row-id">{r.pair.toUpperCase()}</span>
                  <span className="row-main"><span className="row-title">{money(r.inAmount)} USDC into {pairByCode(r.pair)?.symbol}</span>
                    <span className="row-sub">Quoted {s}{money(r.quotedOut)} · got {s}{money(r.actualOut)} · {pct(((r.fairOut - r.actualOut) / r.fairOut) * 100)} vs fair · {new Date(r.createdAt).toISOString().slice(0, 16).replace("T", " ")} UTC</span></span>
                  <span className="row-right"><IconExternal width={18} /></span>
                </a>);
            })}
          </div>
        </div>
      )}
    </section>
  );
}
