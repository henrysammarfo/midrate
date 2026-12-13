"use client";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import { useAuth } from "./Providers";
import { IconClose, IconExternal } from "./Icons";

// Lists wallets the browser actually has (Wallet Standard). No wallet is ever bundled or faked.
export default function WalletPicker() {
  const { wallets, select } = useWallet();
  const { picker, setPicker } = useAuth();
  if (!picker) return null;
  const ready = wallets.filter((w) => w.readyState === WalletReadyState.Installed || w.readyState === WalletReadyState.Loadable);
  return (
    <div className="sheet-wrap" role="dialog" aria-modal="true" aria-label="Choose a wallet" onClick={() => setPicker(false)}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head"><h2>Sign in with your wallet</h2><button type="button" className="btn btn-ghost btn-sm" aria-label="Close" onClick={() => setPicker(false)}><IconClose /></button></div>
        <p className="lead-sm">Signing in only proves you own the wallet. It never moves money. Midrate never holds your funds.</p>
        {ready.length ? (
          <div className="stack-sm">{ready.map((w) => (
            <button key={w.adapter.name} type="button" className="row wrow" onClick={() => { select(w.adapter.name); setPicker(false); }}>
              {w.adapter.icon ? <img src={w.adapter.icon} alt="" width={28} height={28} /> : <span />}
              <span className="row-title">{w.adapter.name}</span>
            </button>))}
          </div>
        ) : (
          <div className="stack-sm">
            <p className="empty">No Solana wallet found in this browser.</p>
            <div className="chips"><a className="chip" href="https://phantom.com/download" target="_blank" rel="noreferrer">Get Phantom <IconExternal width={16} /></a><a className="chip" href="https://solflare.com/download" target="_blank" rel="noreferrer">Get Solflare <IconExternal width={16} /></a></div>
          </div>
        )}
      </div>
    </div>
  );
}
