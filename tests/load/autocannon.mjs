// Load test: cached read endpoints. Each connection uses its own visitor address so the per-visitor limit (120 a minute) is not what we measure.
import autocannon from "autocannon";
const BASE = process.env.BASE || "http://localhost:3000";
const targets = ["/api/rates", "/api/curve?code=eur", "/api/peg/mxn"];
const rows = [];
for (const path of targets) {
  let i = 0;
  const res = await autocannon({ url: BASE + path, connections: 20, duration: Number(process.env.SECS || 10), requests: [{ setupRequest: (req) => { req.headers = { ...req.headers, "x-forwarded-for": "10.0." + (i++ % 250) + "." + (i % 250) }; return req; } }] });
  rows.push({ path, requests: res.requests.total, rps: Math.round(res.requests.average), p50: res.latency.p50, p90: res.latency.p90, p97_5: res.latency.p97_5, p99: res.latency.p99, non2xx: res.non2xx, errors: res.errors });
}
console.table(rows);
