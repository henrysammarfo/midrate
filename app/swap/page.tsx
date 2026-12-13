"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import CostCurve from "@/components/CostCurve";
import RiskChip, { type Chip } from "@/components/RiskChip";
import SignSheet from "@/components/SignSheet";
import { Spark } from "@/components/RateCard";
import { api, ago, money, pct, usd, SYM } from "@/lib/client";
import { PAIRS, pairByCode } from "@/lib/pairs";
import { parseAsk } from "@/lib/parse";
import { validateAmount } from "@/lib/amount";

const toSlider = (v: number) => Math.round((Math.log(v / 100) / Math.log(200)) * 1000);
const fromSlider = (s: number) => { const v = 100 * Math.pow(200, s / 1000); return v < 1000 ? Math.round(v / 10) * 10 : Math.round(v / 100) * 100; };

function SwapInner() {
  const sp = useSearchParams();
  const [code, setCode] = useState<string>(pairByCode(sp.get("c") || "")?.code || "eur");
  const [amount, setAmount] = useState(2000);
  const [amtText, setAmtText] = useState("2000");
  const av = validateAmount(amtText);
  const amtErr = av.ok ? "" : av.message;
  const avUsd = av.ok ? av.usd : null;
  const [ask, setAsk] = useState("");
  const [curve, setCurve] = useState<any>(null);
  const [peg, setPeg] = useState<any>(null);
  const [q, setQ] = useState<any>(null);
  const [qErr, setQErr] = useState("");
  const [loadingQ, setLoadingQ] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [split, setSplit] = useState<any>(null);
  const p = pairByCode(code)!;
  const s = SYM[code] || "";
  const seq = useRef(0);

  useEffect(() => { setCurve(null); setPeg(null); api("/api/curve?code=" + code).then(setCurve).catch(() => {}); api("/api/peg/" + code).then(setPeg).catch(() => {}); }, [code]);
  useEffect(() => { if (avUsd !== null) setAmount(avUsd); else { seq.current++; setQ(null); setQErr(""); setLoadingQ(false); } }, [avUsd]);
  const fetchQuote = useCallback(async () => {
    const n = ++seq.current;
    setLoadingQ(true); setQErr("");
    try { const r = await api("/api/quote?code=" + code + "&amount=" + amount); if (n === seq.current) setQ(r); return r; }
    catch (e: any) { if (n === seq.current) { setQErr(e.message); setQ(null); } return null; }
    finally { if (n === seq.current) setLoadingQ(false); }
  }, [code, amount]);
  useEffect(() => { const t = setTimeout(fetchQuote, 650); return () => clearTimeout(t); }, [fetchQuote]);
  useEffect(() => { if (!curve) return; const t = setTimeout(() => api("/api/curve?code=" + code + "&amount=" + amount).then((c) => setSplit(c.split)).catch(() => {}), 700); return () => clearTimeout(t); }, [curve, code, amount]);

  const onAsk = (v: string) => { setAsk(v); const r = parseAsk(v); if (r.usd) setAmtText(String(Math.round(r.usd * 100) / 100)); if (r.code) setCode(r.code); };
  // The button only works for a quote that matches what is typed right now, never one left over from another amount or currency.
  const matches = !!q?.route && q.code === code && q.usd === amount && !amtErr;
  const chips: Chip[] = [...(q?.chip ? [q.chip] : []), ...(peg?.chips ?? [])];
  return (
    <>
      <section className="dp pg swap">
        <div className="swap-grid">
          <div className="stack">
            <label className="field"><span className="field-label">What do you want to do?</span>
              <input className="input big" value={ask} onChange={(e) => onAsk(e.target.value)} placeholder="turn $2,000 into euros" aria-describedby="ask-help" /></label>
            <p id="ask-help" className="field-help">Or pick below. USDC in, local stablecoin out. Up to $20,000.</p>
            <div className="chips" role="radiogroup" aria-label="Currency">{PAIRS.map((x) => <button key={x.code} type="button" role="radio" aria-checked={code === x.code} className={"chip" + (code === x.code ? " on" : "")} onClick={() => setCode(x.code)}>{x.code.toUpperCase()} <small>{x.symbol}</small></button>)}</div>
            <div className="field">
              <div className="amt-row"><span className="field-label">Amount</span><span className="amt-in"><b aria-hidden="true">$</b><input className="input amt-input num" inputMode="decimal" autoComplete="off" value={amtText} onChange={(e) => setAmtText(e.target.value)} aria-label="Amount in US dollars" aria-invalid={!!amtErr} aria-describedby="amt-err" /></span></div>
              {amtErr ? <p id="amt-err" className="error-line" role="alert">{amtErr}</p> : <p id="amt-err" className="field-help">From $1 to $20,000, up to 2 decimals.</p>}
              <input type="range" min={0} max={1000} value={toSlider(Math.min(20000, Math.max(100, amount)))} onChange={(e) => setAmtText(String(fromSlider(Number(e.target.value))))} aria-label="Amount in dollars" className="slider" />
              <div className="amt-ticks"><span>$100</span><span>$2k</span><span>$20k</span></div>
            </div>
          </div>
          <div className="quote surface panel" aria-live="polite">
            <p className="eyebrow">{amtErr ? "Your amount" : usd(amount)} USDC into {p.currency.toLowerCase()} ({p.symbol})</p>
            {amtErr ? <p className="error-line" role="alert">Fix the amount to see a quote.</p> : qErr ? <p className="error-line" role="alert">{qErr}</p> : null}
            {!amtErr && q?.route ? (
              <>
                <div className="qbig"><span className="num">{s}{money(q.route.out)}</span><small>best live route</small></div>
                <div className="kv"><span>At the fair rate</span><b className="num">{s}{money(q.loss.fairOut)}</b></div>
                <div className="kv lossrow"><span>You lose</span><b className={"num lv-" + q.chip.level}>{q.loss.pct < 0 ? "+" + s + money(-q.loss.lostLocal) + " (route beats fair)" : s + money(q.loss.lostLocal) + " · " + pct(q.loss.pct)}</b></div>
                <div className="kv"><span>Fair rate per $1</span><b className="num">{money(q.fair, 5)}</b></div>
                <div className="kv"><span>Route rate per $1</span><b className="num">{money(q.route.rate, 5)}</b></div>
                <div className="kv"><span>Pool fees inside the rate</span><b className="num">{q.route.fees.usdcFee ? "$" + money(q.route.fees.usdcFee, 4) : ""}{q.route.fees.localFee ? " " + s + money(q.route.fees.localFee, 4) : ""}{!q.route.fees.usdcFee && !q.route.fees.localFee ? "in route" : ""}</b></div>
                <div className="kv"><span>Route</span><b>{q.route.label}</b></div>
                <details className="srcd"><summary>Sources and times</summary><ul>{q.sources.map((x: any) => <li key={x.label}><a href={x.url} target="_blank" rel="noreferrer">{x.label}</a> · {ago(x.fetchedAt)}</li>)}</ul></details>
                <button type="button" className="btn btn-break btn-lg full" onClick={() => setSheet(true)} disabled={loadingQ || !matches}>Review and sign</button>
              </>
            ) : !amtErr && q && !q.route ? <p className="empty">No Solana route can fill {usd(amount)} into {p.symbol} right now. Try a smaller amount, or split it into several swaps.</p> : amtErr ? null : <div className="stack-sm"><span className="skeleton" style={{ height: 44 }} /><span className="skeleton" style={{ height: 120 }} /></div>}
            {loadingQ && q ? <p className="hint"><i className="spinner" /> Updating quote…</p> : null}
          </div>
        </div>
      </section>
      <section className="dp pg">
        <div className="two-col">
          <div className="stack">
            <p className="eyebrow">Cost by size</p>
            {curve ? <CostCurve points={curve.points} amount={amount} label={p.symbol} /> : <span className="skeleton" style={{ height: 240 }} />}
            {split ? <p className="split">Doing this as <b>{split.parts} swaps of {usd(split.partUsd)}</b>, spaced out so the pool can refill, would cost about <b>{pct(split.partPct)}</b> each instead of {pct(split.wholePct)}, saving about <b>{"$" + money(split.savedUsd)}</b>. Our estimate from the live curve; pools do not always refill.</p> : null}
            {curve ? <p className="attr">Six live Jupiter quotes measured against the Coingecko fair rate · {ago(curve.fetchedAt)}</p> : null}
          </div>
          <div className="stack">
            <p className="eyebrow">Risk check for {p.symbol}</p>
            <div className="risks">{chips.length ? chips.map((c) => <RiskChip key={c.id} c={c} />) : <span className="skeleton" style={{ height: 160 }} />}</div>
            {peg ? <div className="pegbox"><div className="amt-row"><span className="field-label">Value vs 1.00 {p.code.toUpperCase()}, 30 days</span><b className="num">{peg.nowPct === null ? "–" : (100 + peg.nowPct).toFixed(2) + "%"}</b></div><Spark data={peg.spark} />{peg.mainPool ? <p className="attr">Hourly candles from {peg.mainPool.name} (Data by Coingecko API onchain)</p> : null}</div> : null}
            {peg?.lookAlikes?.length ? <div className="lookalike"><p className="eyebrow">Look-alikes we block</p>{peg.lookAlikes.slice(0, 3).map((l: any) => <p key={l.mint} className="hash mono">{l.name} · {l.mint} · {"\"$" + Math.round(l.liquidityUsd).toLocaleString("en-US") + "\" liquidity"}</p>)}<p className="hint">Real {p.symbol}: <span className="mono">{p.mint}</span></p></div> : null}
          </div>
        </div>
      </section>
      {sheet && !amtErr && q?.route ? <SignSheet q={q} symbol={p.symbol} onClose={() => setSheet(false)} requote={fetchQuote} /> : null}
    </>
  );
}
export default function Swap() { return <Suspense><SwapInner /></Suspense>; }
