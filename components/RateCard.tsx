"use client";
import Link from "next/link";
import { money, pct } from "@/lib/client";

export function Spark({ data }: { data: [number, number][] }) {
  if (!data?.length) return <span className="spark-none">no recent trades</span>;
  const vs = data.map((d) => d[1]);
  const lo = Math.min(0.99, ...vs), hi = Math.max(1.01, ...vs);
  const y = (v: number) => 28 - ((v - lo) / (hi - lo)) * 26;
  const d = vs.map((v, i) => (i ? "L" : "M") + ((i / Math.max(1, vs.length - 1)) * 100).toFixed(1) + " " + y(v).toFixed(1)).join(" ");
  return (<svg className="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-label="30-day value chart"><line x1="0" x2="100" y1={y(1)} y2={y(1)} className="spark-one" /><path d={d} /></svg>);
}

export type Row = { code: string; symbol: string; currency: string; fair: number; best500: number | null; warming?: boolean; loss500: number | null; loss20k: number | null; liquidityUsd: number | null; nowPct: number | null; drift30: number | null; spark: [number, number][]; lookAlikes: number; gapPct: number | null; usdcCross: number | null };
const lvl = (p: number | null) => (p === null ? "high" : p < 0.3 ? "ok" : p < 1 ? "watch" : "high");

export default function RateCard({ r }: { r: Row }) {
  return (
    <Link href={"/swap?c=" + r.code} className="rcard">
      <div className="rc-top"><span className="rc-code">{r.code.toUpperCase()}</span><span className="rc-name">{r.currency}<small>{r.symbol}</small></span></div>
      <dl className="rc-grid">
        <div><dt>Fair rate per $1</dt><dd className="num">{money(r.fair, 4)}</dd></div>
        <div><dt>Best route at $500</dt><dd className="num">{r.best500 ? money(r.best500 / 500, 4) : r.warming ? "updating…" : "no route"}</dd></div>
        <div><dt>Loss at $500</dt><dd className={"num lv-" + lvl(r.loss500)}>{r.loss500 === null ? (r.warming ? "updating…" : "no route") : pct(r.loss500)}</dd></div>
        <div><dt>Loss at $20,000</dt><dd className={"num lv-" + lvl(r.loss20k)}>{r.loss20k === null ? "no route" : pct(r.loss20k)}</dd></div>
        <div><dt>Main pool depth</dt><dd className="num">{r.liquidityUsd === null ? "none" : "$" + Math.round(r.liquidityUsd).toLocaleString("en-US")}</dd></div>
        <div><dt>Value now</dt><dd className="num">{r.nowPct === null ? "–" : (100 + r.nowPct).toFixed(2) + "%"}</dd></div>
      </dl>
      <div className="rc-spark"><span>30 days vs 1.00</span><Spark data={r.spark} /></div>
      {r.lookAlikes ? <p className="rc-warn">{r.lookAlikes} look-alike {r.symbol} token{r.lookAlikes > 1 ? "s" : ""} on Solana. We only quote the real one.</p> : null}
    </Link>
  );
}
