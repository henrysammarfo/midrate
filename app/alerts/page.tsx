"use client";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/Providers";
import NeedSignIn from "@/components/NeedSignIn";
import { IconTrash } from "@/components/Icons";
import { api, ago, pct, usd } from "@/lib/client";
import { PAIRS, pairByCode } from "@/lib/pairs";

export default function Alerts() {
  const { wallet, loading } = useAuth();
  const [list, setList] = useState<any[] | null>(null);
  const [pair, setPair] = useState("eur");
  const [bps, setBps] = useState(10);
  const [size, setSize] = useState(2000);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const load = useCallback(() => api("/api/alerts").then((r) => setList(r.alerts)).catch((e) => setErr(e.message)), []);
  useEffect(() => { if (wallet) load(); }, [wallet, load]);
  const add = async () => { setSaving(true); setErr(""); try { await api("/api/alerts", { method: "POST", body: JSON.stringify({ pair, thresholdBps: bps, sizeUsd: size }) }); await load(); } catch (e: any) { setErr(e.message); } finally { setSaving(false); } };
  const del = async (id: number) => { await api("/api/alerts?id=" + id, { method: "DELETE" }).catch(() => {}); load(); };
  return (
    <section className="dp pg">
      <div className="lhead"><h2>Your alerts</h2><p>Alerts show here and when you next sign in. Push and email alerts are not built yet.</p></div>
      {loading ? null : !wallet ? <NeedSignIn what="and save alerts" /> : (
        <div className="two-col">
          <div className="surface panel stack">
            <p className="eyebrow">New alert</p>
            <div className="chips">{PAIRS.map((p) => <button key={p.code} type="button" className={"chip" + (pair === p.code ? " on" : "")} onClick={() => setPair(p.code)}>{p.code.toUpperCase()}</button>)}</div>
            <label className="field"><span className="field-label">Amount</span><input className="input" type="number" min={100} max={20000} value={size} onChange={(e) => setSize(Number(e.target.value))} /></label>
            <label className="field"><span className="field-label">Tell me when I lose at most</span>
              <select className="input" value={bps} onChange={(e) => setBps(Number(e.target.value))}>{[5, 10, 25, 50, 100, 200].map((b) => <option key={b} value={b}>{(b / 100).toFixed(2)}%</option>)}</select></label>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={add}>{saving ? <><i className="spinner" />Saving</> : "Save alert"}</button>
            {err ? <p className="error-line">{err}</p> : null}
          </div>
          <div className="list">
            <div className="list-head"><span className="field-label">Saved</span><span className="hint">Checked every 10 minutes</span></div>
            {list === null ? <div className="row"><span className="skeleton" style={{ height: 40, width: "100%" }} /></div> : list.length === 0 ? <p className="empty row">No alerts yet.</p> : list.map((a) => (
              <div key={a.id} className={"row arow" + (a.hitNow ? " hit" : "")}>
                <span className="row-id">{a.pair.toUpperCase()}</span>
                <span className="row-main"><span className="row-title">{usd(a.sizeUsd)} into {pairByCode(a.pair)?.symbol}, at most {pct(a.thresholdBps / 100)}</span>
                  <span className="row-sub">Now {a.lastLossBps === null ? "no route" : pct(a.lastLossBps / 100)} · {a.hitNow ? "Cheap enough now" : a.lastHitAt ? "Last hit " + ago(a.lastHitAt) : "Not hit yet"}</span></span>
                <button type="button" className="btn btn-ghost btn-sm" aria-label="Delete alert" onClick={() => del(a.id)}><IconTrash /></button>
              </div>))}
          </div>
        </div>
      )}
    </section>
  );
}
