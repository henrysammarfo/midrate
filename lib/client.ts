"use client";
export async function api<T = any>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, { ...init, headers: { ...(init?.body ? { "content-type": "application/json" } : {}), ...(init?.headers || {}) }, credentials: "same-origin" });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || "Request failed (" + r.status + ")"), { status: r.status });
  return j as T;
}
export const money = (n: number | null | undefined, d = 2) => (n === null || n === undefined || !Number.isFinite(n) ? "–" : n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
export const pct = (n: number | null | undefined, d = 2) => (n === null || n === undefined || !Number.isFinite(n) ? "–" : (n > 0 ? "" : n < 0 ? "−" : "") + Math.abs(n).toFixed(d) + "%");
export const usd = (n: number) => "$" + n.toLocaleString("en-US", { maximumFractionDigits: n < 100 ? 2 : 0 });
export const ago = (iso?: string) => { if (!iso) return ""; const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000); return s < 60 ? Math.round(s) + "s ago" : s < 3600 ? Math.round(s / 60) + " min ago" : Math.round(s / 3600) + " h ago"; };
export const utc = (iso?: string) => (iso ? new Date(iso).toISOString().slice(11, 16) + " UTC" : "");
export const short = (s: string, n = 4) => s.slice(0, n) + "…" + s.slice(-n);
export const SYM: Record<string, string> = { eur: "€", gbp: "£", chf: "CHF ", mxn: "MX$", sgd: "S$" };
