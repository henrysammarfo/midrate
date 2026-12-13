// Security checks: dependency audit, secret scan (repo and built client files), and live HTTP checks against a running server.
import { execSync } from "node:child_process";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
const BASE = process.env.BASE || "http://localhost:3000";
let fails = 0;
const check = (name, ok, info = "") => { console.log((ok ? "PASS " : "FAIL ") + name + (info ? " · " + info : "")); if (!ok) fails++; };

// 1. npm audit (production dependencies)
let audit = {};
try { audit = JSON.parse(execSync("npm audit --omit=dev --json", { stdio: ["ignore", "pipe", "ignore"] }).toString()); } catch (e) { audit = JSON.parse(e.stdout?.toString() || "{}"); }
const v = audit.metadata?.vulnerabilities || {};
check("npm audit: no high or critical in production deps", !(v.high || v.critical), JSON.stringify(v));

// 2. secret scan: tracked files + built client bundles must not contain the Coingecko key or any env secret value
const secrets = [];
for (const f of [".env.local", ".env"]) if (existsSync(f)) for (const line of readFileSync(f, "utf8").split("\n")) { const [k, ...rest] = line.split("="); const val = rest.join("="); if (val && val.length >= 12 && !k.startsWith("NEXT_PUBLIC") && !val.startsWith("pglite:")) secrets.push(val); }
const tracked = execSync("git ls-files", { stdio: ["ignore", "pipe", "ignore"] }).toString().split("\n").filter(Boolean);
const walk = (d) => existsSync(d) ? readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; }) : [];
const files = [...tracked, ...walk(".next/static")];
let leaks = 0;
for (const f of files) { if (!existsSync(f) || statSync(f).size > 5e6) continue; const t = readFileSync(f, "utf8"); for (const s of secrets) if (t.includes(s)) { leaks++; console.log("  leak in " + f); } }
check("no secret values in git-tracked files or browser bundles", leaks === 0, files.length + " files scanned, " + secrets.length + " secrets checked (values not printed)");
const pattern = /(CG-[A-Za-z0-9]{20,}|sk_live_|-----BEGIN [A-Z ]*PRIVATE KEY|gho_[A-Za-z0-9]{20,})/;
const shaped = tracked.filter((f) => f !== "tests/security/run.mjs" && existsSync(f) && statSync(f).size < 5e6 && pattern.test(readFileSync(f, "utf8")));
check("no key-shaped strings in tracked files", shaped.length === 0, shaped.join(", "));

// 3. live HTTP checks
const r0 = await fetch(BASE + "/");
check("security headers", !!r0.headers.get("content-security-policy") && r0.headers.get("x-frame-options") === "DENY" && r0.headers.get("x-content-type-options") === "nosniff");
check("no x-powered-by", !r0.headers.get("x-powered-by"));
let r = await fetch(BASE + "/api/auth/nonce", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: "11111111111111111111111111111111" }) });
check("POST without our Origin is refused (CSRF)", r.status === 403, String(r.status));
r = await fetch(BASE + "/api/auth/nonce", { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" }, body: "{}" });
check("POST from another site is refused", r.status === 403, String(r.status));
r = await fetch(BASE + "/api/auth/nonce", { method: "POST", headers: { origin: BASE, "content-type": "application/json" }, body: JSON.stringify({ wallet: "'; drop table users; --" }) });
check("bad wallet input rejected by validation", r.status === 400, String(r.status));
r = await fetch(BASE + "/api/auth/verify", { method: "POST", headers: { origin: BASE, "content-type": "application/json" }, body: JSON.stringify({ nonce: "x".repeat(16), signature: "1".repeat(80) }) });
check("unknown nonce cannot sign in", r.status === 401, String(r.status));
r = await fetch(BASE + "/api/swap/build", { method: "POST", headers: { origin: BASE, "content-type": "application/json" }, body: JSON.stringify({ quoteId: crypto.randomUUID() }) });
check("building a swap needs a session", r.status === 401, String(r.status));
r = await fetch(BASE + "/api/swap/status?attempt=1", { headers: { cookie: "mr_session=forged" } });
check("forged session cookie is refused", r.status === 401, String(r.status));
r = await fetch(BASE + "/api/swap/send", { method: "POST", headers: { origin: BASE, "content-type": "application/json" }, body: JSON.stringify({ attemptId: 1, signedTransaction: "A".repeat(200) }) });
check("sending a signed swap needs a session", r.status === 401, String(r.status));
r = await fetch(BASE + "/api/swap/send", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
check("sending a signed swap from another origin is refused", r.status === 403 || r.status === 401, String(r.status));
r = await fetch(BASE + "/api/swap/check?quoteId=" + crypto.randomUUID());
check("balance check needs a session", r.status === 401, String(r.status));
r = await fetch(BASE + "/api/swap/pending");
check("signed-out pending check is empty, not an error", r.status === 200 && (await r.json()).recorded === 0);
r = await fetch(BASE + "/api/alerts");
check("alerts need a session", r.status === 401, String(r.status));
r = await fetch(BASE + "/api/quote?code=xyz&amount=5");
check("unknown currency rejected", r.status === 400, String(r.status));
r = await fetch(BASE + "/api/quote?code=eur&amount=999999");
check("amount over $20,000 rejected", r.status === 400, String(r.status));
for (const [amt, re] of [["0", /more than zero/], ["-5", /negative/], ["5.123", /2 decimal/], ["abc", /plain number/], ["", /Enter an amount/], ["20000.01", /20,000/]]) {
  r = await fetch(BASE + "/api/quote?code=eur&amount=" + encodeURIComponent(amt), { headers: { "x-forwarded-for": "198.51.100." + (10 + Math.floor(Math.random() * 200)) } });
  const j = await r.json();
  check("amount '" + amt + "' gets a plain-English 400", r.status === 400 && re.test(j.error) && !/Error|RPC|Jupiter|undefined|stack/.test(j.error), j.error);
}
r = await fetch(BASE + "/api/peg/..%2F..%2Fetc");
check("path tricks rejected", r.status === 400 || r.status === 404, String(r.status));
r = await fetch(BASE + "/api/cron/refresh", { method: "POST" });
check("cron endpoint needs the secret", r.status === 401, String(r.status));
r = await fetch(BASE + "/api/cron/refresh", { method: "POST", headers: { authorization: "Bearer wrong-secret-wrong-secret" } });
check("cron endpoint rejects a wrong secret", r.status === 401, String(r.status));
const ip = "203.0.113." + Math.floor(Math.random() * 200);
let limitedAt = 0;
for (let i = 1; i <= 35; i++) { const x = await fetch(BASE + "/api/quote?code=eur&amount=0", { headers: { "x-forwarded-for": ip } }); if (x.status === 429) { limitedAt = i; break; } }
check("rate limit on /api/quote (30 a minute per visitor)", limitedAt === 31, "429 at request " + limitedAt);
const n = await (await fetch(BASE + "/api/auth/nonce", { method: "POST", headers: { origin: BASE, "content-type": "application/json", "x-forwarded-for": "198.51.100.7" }, body: JSON.stringify({ wallet: "11111111111111111111111111111111" }) })).json();
check("sign-in message says it moves no money", /does not move any money/.test(n.message || ""));
console.log(fails ? fails + " security check(s) failed" : "All security checks passed");
process.exit(fails ? 1 : 0);
