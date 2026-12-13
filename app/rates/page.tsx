"use client";
import { useEffect, useState } from "react";
import RateCard, { type Row } from "@/components/RateCard";
import { api, ago, pct } from "@/lib/client";

export default function Rates() {
  const [d, setD] = useState<{ rows: Row[]; sources: { label: string; url: string; fetchedAt: string }[]; at: string } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api("/api/rates").then(setD).catch((e) => setErr(e.message)); }, []);
  return (
    <section className="dp pg">
      <div className="lhead"><h2>Side by side</h2><p>Five local-currency stablecoins on Solana, measured live. Tap one to check your own amount.</p></div>
      {err ? <p className="error-line">{err}</p> : null}
      <div className="rgrid">{d ? d.rows.map((r) => <RateCard key={r.code} r={r} />) : [0, 1, 2, 3, 4].map((i) => <div key={i} className="rcard skeleton" style={{ height: 260 }} />)}</div>
      {d ? (
        <div className="surface panel srcs">
          <p className="eyebrow">Where these numbers come from</p>
          <ul>{d.sources.map((s) => <li key={s.label}><a href={s.url} target="_blank" rel="noreferrer">{s.label}</a> · {ago(s.fetchedAt)}</li>)}
            <li>Jupiter Swap API routes at $100, $500, $2,000, $5,000, $10,000 and $20,000 (refreshed every 10 minutes)</li>
            <li>Fair-rate cross-check gap (Coingecko USDC price vs /exchange_rates): {d.rows.map((r) => r.code.toUpperCase() + " " + pct(r.gapPct, 3)).join(", ")}</li>
          </ul>
          <p className="attr">Data by Coingecko API. Loss = (fair amount − route amount) ÷ fair amount. Our labels, not advice.</p>
        </div>
      ) : null}
    </section>
  );
}
