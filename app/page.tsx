"use client";
import { useEffect, useRef, useState } from "react";
import { Marquee, PanelHead, StepsPanel, usePanelEntrance, type Mq } from "@/components/Panels";
import RateCard, { type Row } from "@/components/RateCard";
import { api, money, pct, utc } from "@/lib/client";

export default function Landing() {
  const [d, setD] = useState<{ rows: Row[]; at: string } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api("/api/rates").then(setD).catch((e) => setErr(e.message)); }, []);
  const live = useRef<HTMLElement>(null);
  usePanelEntrance(live, false);
  const items: Mq[] = (d?.rows ?? []).flatMap((r) => [
    { k: r.code + "f", label: "$1 into " + r.currency + " · fair", value: money(r.fair, 4), unit: r.code.toUpperCase(), sub: "Coingecko rate" },
    { k: r.code + "l", label: r.symbol + " · lost on $20,000", value: r.loss20k === null ? "no route" : pct(r.loss20k), sub: r.loss500 === null ? "" : pct(r.loss500) + " on $500" },
  ]);
  const eur = d?.rows.find((r) => r.code === "eur"), mxn = d?.rows.find((r) => r.code === "mxn");
  return (
    <>
      <section className="dp livep" ref={live}>
        <PanelHead title="Live from Solana" para={<>Every number here is measured right now: a fair rate from Coingecko currency data against real Jupiter routes over Solana pools. Nothing is typed in by hand.{d ? " Last checked " + utc(d.at) + "." : ""}</>} link={{ text: "See all rates", href: "/rates" }} />
        <Marquee items={items} />
      </section>
      <section className="dp pg big-line">
        <p className="eyebrow">Measured live</p>
        {eur && mxn && eur.loss20k !== null && mxn.loss20k !== null ? (
          <h2 className="line">Same $20,000. <span>{eur.loss20k <= 0.01 ? "Almost nothing" : pct(eur.loss20k)} in euros.</span> <span className="hot">{pct(mxn.loss20k, 1)} in pesos.</span></h2>
        ) : <h2 className="line">{err ? "Live rates are unavailable right now." : <span className="skeleton sk-line" />}</h2>}
        <p className="lead-sm">Loss is against the fair rate, after pool fees, for a single swap right now. Most swap screens never show this gap.</p>
        <div className="rgrid">{d ? d.rows.map((r) => <RateCard key={r.code} r={r} />) : [0, 1, 2].map((i) => <div key={i} className="rcard skeleton" style={{ height: 260 }} />)}</div>
        <p className="attr">Data by <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Coingecko API</a> (currency rates, onchain pools and candles). Routes by Jupiter. Loss and risk labels are Midrate's own calculations.</p>
      </section>
      <StepsPanel />
    </>
  );
}
