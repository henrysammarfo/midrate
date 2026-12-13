// Quotes, balance refusal and sync/reconnect over real HTTP against a running Midrate server (default http://localhost:3000).
// Reads only. It signs in with throwaway keypairs, never sends a transaction, never moves money.
import nacl from "tweetnacl";
import bs58 from "bs58";
const BASE = process.env.BASE || "http://localhost:3000";
const H = { origin: BASE, "content-type": "application/json" };
let fails = 0, ipn = 10;
const ip = () => ({ "x-forwarded-for": "198.51.100." + (ipn++ % 250) });
const check = (name, ok, info = "") => { console.log((ok ? "PASS " : "FAIL ") + name + (info ? " · " + info : "")); if (!ok) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RAW = /Jupiter|Coingecko|RPC|TypeError|Error:|undefined|\bat \w+\.|ECONN/;

// 1. quotes: every currency at every size
const codes = ["eur", "chf", "gbp", "mxn", "sgd"], sizes = [1, 5, 2000, 20000];
const rows = []; let eurQuote = null;
for (const c of codes) for (const a of sizes) {
  let r, j; for (let t = 0; t < 3; t++) { r = await fetch(BASE + "/api/quote?code=" + c + "&amount=" + a, { headers: ip() }); j = await r.json(); if (r.status !== 503) break; await sleep(4000); }
  const good = r.status === 200 && (j.route ? j.route.out > 0 && Number.isFinite(j.loss.pct) : j.route === null);
  check("quote " + c.toUpperCase() + " $" + a, good, r.status === 200 ? (j.route ? "out " + j.route.out.toFixed(2) + " loss " + j.loss.pct.toFixed(3) + "% via " + j.route.label : "no route (plain message shown by the page)") : r.status + " " + j.error);
  rows.push({ c, a, route: !!j.route });
  if (c === "eur" && a === 5 && j.quoteId) eurQuote = j;
}
check("every size has a route except possibly the biggest in the thinnest pools", rows.filter((x) => !x.route).every((x) => x.a >= 5000), "no route: " + (rows.filter((x) => !x.route).map((x) => x.c + "$" + x.a).join(", ") || "none"));

// 2. bad amounts
for (const [a, re] of [["0", /more than zero/], ["-1", /negative/], ["5.999", /2 decimal/], ["20000.01", /20,000/], ["1e3", /plain number/], ["", /Enter an amount/], ["0.5", /smallest swap/]]) {
  const r = await fetch(BASE + "/api/quote?code=eur&amount=" + encodeURIComponent(a), { headers: ip() }); const j = await r.json();
  check("amount '" + a + "' refused plainly", r.status === 400 && re.test(j.error) && !RAW.test(j.error), j.error);
}

// 3. sign-in helpers and devices
async function signIn(kp) {
  const wallet = bs58.encode(kp.publicKey);
  const n = await (await fetch(BASE + "/api/auth/nonce", { method: "POST", headers: H, body: JSON.stringify({ wallet }) })).json();
  const sig = bs58.encode(nacl.sign.detached(new TextEncoder().encode(n.message), kp.secretKey));
  const r = await fetch(BASE + "/api/auth/verify", { method: "POST", headers: H, body: JSON.stringify({ nonce: n.nonce, signature: sig }) });
  return (r.headers.get("set-cookie") || "").split(";")[0];
}
const get = (p, cookie) => fetch(BASE + p, { headers: { cookie } });
const post = (p, cookie, body, method = "POST") => fetch(BASE + p, { method, headers: { ...H, cookie }, body: JSON.stringify(body) });
const kp = nacl.sign.keyPair(), wallet = bs58.encode(kp.publicKey);
const phone = await signIn(kp), laptop = await signIn(kp);
check("two devices, same wallet, two separate sessions", phone !== laptop && phone.startsWith("mr_session=") && laptop.startsWith("mr_session="));
check("reload keeps the session (cookie still valid)", (await (await get("/api/me", phone)).json()).wallet === wallet);

// 4. balance refusal with the real chain: empty throwaway wallet
if (eurQuote) {
  let r = await get("/api/swap/check?quoteId=" + eurQuote.quoteId, phone); let j = await r.json();
  check("empty wallet: check says not ok, lists USDC and SOL", r.status === 200 && j.ok === false && j.messages.length === 2 && /no USDC/.test(j.messages[0]) && /no SOL/.test(j.messages[1]), JSON.stringify(j.messages));
  r = await post("/api/swap/build", phone, { quoteId: eurQuote.quoteId }); j = await r.json();
  check("empty wallet: build refused with the same plain words (cannot be bypassed)", r.status === 409 && j.code === "balance" && !RAW.test(j.error), j.error);
  r = await post("/api/swap/send", phone, { attemptId: 999999, signedTransaction: "A".repeat(200) }); j = await r.json();
  check("sending for an unknown swap request is refused plainly", r.status === 404 && !RAW.test(j.error), j.error);
  r = await get("/api/swap/status?attempt=999999", phone); j = await r.json();
  check("status of an unknown swap request is a plain 404", r.status === 404 && !RAW.test(j.error), j.error);
  r = await get("/api/swap/check?quoteId=" + crypto.randomUUID(), phone); j = await r.json();
  check("a quote we never made is 'get a fresh quote', not a crash", r.status === 404 && /fresh quote/.test(j.error), j.error);
}

// 5. same alerts and history on two devices
let r = await post("/api/alerts", phone, { pair: "eur", thresholdBps: 25, sizeUsd: 500 }); const a = await r.json();
check("alert created on the phone", r.status === 200 && a.id > 0);
const onLaptop = await (await get("/api/alerts", laptop)).json();
check("laptop sees the same alert (data lives on the server, not in the browser)", onLaptop.alerts?.some((x) => x.id === a.id));
r = await post("/api/auth/logout", phone, {});
check("signing out on the phone clears the phone session", !(await (await get("/api/me", phone)).json()).wallet);
check("...and leaves the laptop signed in", (await (await get("/api/me", laptop)).json()).wallet === wallet);
r = await post("/api/auth/logout", laptop, { everywhere: true });
check("sign out everywhere ends the laptop session too", !(await (await get("/api/me", laptop)).json()).wallet);
const again = await signIn(kp);
check("signing in again on a new device still shows the same alert", (await (await get("/api/alerts", again)).json()).alerts?.some((x) => x.id === a.id));
await post("/api/alerts?id=" + a.id, again, {}, "DELETE");

// 6. a stale quote is refused at build, even for a wallet we cannot check (empty) -> it must say stale first only when older than 45 s
if (eurQuote) {
  console.log("waiting 47 s to age a quote past the 45 second limit...");
  await sleep(47_000);
  const s = await signIn(nacl.sign.keyPair());
  const r2 = await post("/api/swap/build", s, { quoteId: eurQuote.quoteId }); const j2 = await r2.json();
  check("quote older than 45 s is refused with 'get a fresh quote'", r2.status === 409 && j2.code === "stale" && /fresh quote/.test(j2.error), j2.error);
}
console.log(fails ? fails + " check(s) failed" : "All flow checks passed");
process.exit(fails ? 1 : 0);
