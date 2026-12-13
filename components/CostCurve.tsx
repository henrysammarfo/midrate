"use client";
import { useMemo } from "react";
import { pct, usd } from "@/lib/client";
import { lossAt, type CurvePoint } from "@/lib/fair";

// The signature moment: loss against the fair rate by swap size, drawn from six live quotes. The dot follows your amount.
const W = 640, H = 240, PL = 46, PR = 16, PT = 18, PB = 34;
const lx = (v: number) => Math.log10(v);
export default function CostCurve({ points, amount, label }: { points: CurvePoint[]; amount: number; label: string }) {
  const g = useMemo(() => {
    const ok = points.filter((p) => p.pct !== null) as { usd: number; pct: number }[];
    if (!ok.length) return null;
    const maxY = Math.max(0.5, ...ok.map((p) => p.pct)) * 1.15, minY = Math.min(0, ...ok.map((p) => p.pct));
    const x = (v: number) => PL + ((lx(v) - lx(100)) / (lx(20000) - lx(100))) * (W - PL - PR);
    const y = (v: number) => PT + ((maxY - v) / (maxY - minY)) * (H - PT - PB);
    const d = ok.map((p, i) => (i ? "L" : "M") + x(p.usd).toFixed(1) + " " + y(p.pct).toFixed(1)).join(" ");
    const area = d + " L" + x(ok.at(-1)!.usd).toFixed(1) + " " + y(minY) + " L" + x(ok[0].usd).toFixed(1) + " " + y(minY) + " Z";
    const ticks = [0, maxY / 2.3, maxY / 1.15].map((v) => ({ v, y: y(v) }));
    return { x, y, d, area, ok, ticks, zero: y(0), minY };
  }, [points]);
  if (!g) return <div className="cc-empty">No Solana route for this currency right now.</div>;
  const here = lossAt(points, amount);
  const cx = g.x(Math.min(20000, Math.max(100, amount)));
  return (
    <figure className="cc" aria-label={"Cost by size for " + label}>
      <svg viewBox={"0 0 " + W + " " + H} role="img" preserveAspectRatio="none">
        <defs><linearGradient id="ccfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#a9a5f3" stopOpacity=".35" /><stop offset="1" stopColor="#a9a5f3" stopOpacity="0" /></linearGradient></defs>
        {g.ticks.map((t, i) => <g key={i}><line x1={PL} x2={W - PR} y1={t.y} y2={t.y} className="cc-grid" /><text x={PL - 8} y={t.y + 4} className="cc-ax" textAnchor="end">{t.v.toFixed(t.v < 1 ? 2 : 1)}%</text></g>)}
        {[100, 500, 2000, 5000, 20000].map((v) => <text key={v} x={g.x(v)} y={H - 10} className="cc-ax" textAnchor="middle">{usd(v)}</text>)}
        <path d={g.area} fill="url(#ccfill)" className="cc-area" key={"a" + g.d} />
        <path d={g.d} className="cc-line" pathLength={1} key={g.d} />
        {g.ok.map((p) => <circle key={p.usd} cx={g.x(p.usd)} cy={g.y(p.pct)} r={3.2} className="cc-pt" />)}
        {here !== null ? <g className="cc-here" style={{ transform: "translate(" + cx + "px," + g.y(here) + "px)" }}><line y1={0} y2={H} className="cc-drop" /><circle r={7} /></g> : null}
      </svg>
      <figcaption className="cc-cap"><span>Loss against the fair rate by swap size</span><b className="num">{usd(amount)}: {here === null ? "no route" : pct(here)}</b></figcaption>
    </figure>
  );
}
