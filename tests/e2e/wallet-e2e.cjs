// Browser test with a fake Wallet Standard wallet (named Phantom, Solflare and Backpack) against a running Midrate server.
// The fake wallet signs with throwaway keys in this script. No money, no real swap, no secrets. Needs: BASE (default http://localhost:3000).
const path = require("node:path");
const nacl = require(path.resolve(__dirname, "../../node_modules/tweetnacl"));
const bs58m = require(path.resolve(__dirname, "../../node_modules/bs58"));
const bs58 = bs58m.default || bs58m;
const web3 = require(path.resolve(__dirname, "../../node_modules/@solana/web3.js"));
const { chromium } = require(process.env.PLAYWRIGHT || "/workspace/hackathons/breakit/shotkit/node_modules/playwright-core");
const BASE = process.env.BASE || "http://localhost:3000";
const keys = [0, 1].map(() => { const kp = nacl.sign.keyPair(); return { ...kp, address: bs58.encode(kp.publicKey), pub: Array.from(kp.publicKey) }; });
const kpOf = (i) => web3.Keypair.fromSecretKey(keys[i].secretKey);
let fails = 0; const check = (n, ok, info = "") => { console.log((ok ? "PASS " : "FAIL ") + n + (info ? " · " + info : "")); if (!ok) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Runs inside the page before the app loads: registers three Wallet Standard wallets the same way Phantom, Solflare and Backpack do.
function injected(k) {
  const fake = { idx: Number(sessionStorage.getItem("__fidx") || 0), trusted: sessionStorage.getItem("__ftrust") === "1", reject: false, connects: [], signTx: 0, signMsg: 0, active: null };
  window.__fake = fake;
  const b64 = (u8) => { let s = ""; u8.forEach((c) => (s += String.fromCharCode(c))); return btoa(s); };
  const un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const acct = () => ({ address: k[fake.idx].address, publicKey: new Uint8Array(k[fake.idx].pub), chains: ["solana:mainnet"], features: ["solana:signMessage", "solana:signTransaction"] });
  const make = (name) => {
    const listeners = new Set();
    const w = { version: "1.0.0", name, icon: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=", chains: ["solana:mainnet"], accounts: [], features: {} };
    const emit = () => listeners.forEach((l) => l({ accounts: w.accounts }));
    w.features["standard:connect"] = { version: "1.0.0", connect: async (input) => { fake.connects.push({ name, silent: !!(input && input.silent) }); if (input && input.silent && !fake.trusted) return { accounts: [] }; fake.trusted = true; sessionStorage.setItem("__ftrust", "1"); fake.active = w; w.accounts = [acct()]; return { accounts: w.accounts }; } };
    w.features["standard:disconnect"] = { version: "1.0.0", disconnect: async () => { w.accounts = []; fake.trusted = false; sessionStorage.removeItem("__ftrust"); } };
    w.features["standard:events"] = { version: "1.0.0", on: (ev, l) => { listeners.add(l); return () => listeners.delete(l); } };
    w.features["solana:signMessage"] = { version: "1.0.0", signMessage: async (...inputs) => { const out = []; for (const i of inputs) { fake.signMsg++; out.push({ signedMessage: i.message, signature: un64(await window.__signMsg(fake.idx, b64(i.message))) }); } return out; } };
    w.features["solana:signTransaction"] = { version: "1.0.0", supportedTransactionVersions: ["legacy", 0], signTransaction: async (...inputs) => { const out = []; for (const i of inputs) { if (fake.reject) throw Object.assign(new Error("User rejected the request."), { code: 4001 }); fake.signTx++; out.push({ signedTransaction: un64(await window.__signTx(fake.idx, b64(i.transaction))) }); } return out; } };
    w.__emit = emit;
    return w;
  };
  const all = ["Phantom", "Solflare", "Backpack"].map(make);
  fake.switchTo = (i) => { fake.idx = i; sessionStorage.setItem("__fidx", String(i)); const w = fake.active; if (w) { w.accounts = [acct()]; w.__emit(); } };
  fake.disconnectFromWallet = () => { const w = fake.active; if (w) { w.accounts = []; w.__emit(); } };
  for (const w of all) {
    const cb = ({ register }) => register(w);
    try { window.dispatchEvent(new CustomEvent("wallet-standard:register-wallet", { detail: cb })); } catch {}
    try { window.addEventListener("wallet-standard:app-ready", ({ detail }) => cb(detail)); } catch {}
  }
}

async function newPage(browser, mobile) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1" } : { viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(String(e.message))); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.exposeFunction("__signMsg", (i, b) => Buffer.from(nacl.sign.detached(Buffer.from(b, "base64"), keys[i].secretKey)).toString("base64"));
  await page.exposeFunction("__signTx", (i, b) => { const tx = web3.VersionedTransaction.deserialize(Buffer.from(b, "base64")); tx.sign([kpOf(i)]); return Buffer.from(tx.serialize()).toString("base64"); });
  await page.addInitScript(injected, keys.map((k) => ({ address: k.address, pub: k.pub })));
  return { ctx, page, errs };
}
const me = async (ctx) => { const cookies = await ctx.cookies(BASE); const c = cookies.find((x) => x.name === "mr_session"); if (!c) return null; const r = await fetch(BASE + "/api/me", { headers: { cookie: "mr_session=" + c.value } }); return (await r.json()).wallet; };
const meFromPage = (page) => page.evaluate(() => fetch("/api/me", { cache: "no-store" }).then((r) => r.json()).then((j) => j.wallet));
async function signInOnHistory(page) {
  await page.goto(BASE + "/history", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Sign in with wallet" }).click();
  await page.getByRole("dialog", { name: "Choose a wallet" }).waitFor();
}
const fakeTx = (i) => { const payer = kpOf(i).publicKey; const t = new web3.VersionedTransaction(new web3.TransactionMessage({ payerKey: payer, recentBlockhash: bs58.encode(Buffer.alloc(32, 7)), instructions: [web3.SystemProgram.transfer({ fromPubkey: payer, toPubkey: payer, lamports: 1 })] }).compileToV0Message()); return Buffer.from(t.serialize()).toString("base64"); };

(async () => {
  const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  for (const mobile of [false, true]) {
    const tag = mobile ? "[iPhone 390px] " : "[desktop] ";
    const { ctx, page, errs } = await newPage(browser, mobile);
    // 1. detection
    await signInOnHistory(page);
    const names = await page.locator('[aria-label="Choose a wallet"] .row-title').allTextContents();
    check(tag + "Wallet Standard finds Phantom, Solflare and Backpack", ["Phantom", "Solflare", "Backpack"].every((n) => names.includes(n)), names.join(", "));
    // 2. sign in
    await page.getByRole("button", { name: "Phantom" }).click();
    await page.getByText("Signed in as").waitFor({ timeout: 20000 });
    check(tag + "sign in with the wallet gives a server session", (await me(ctx)) === keys[0].address);
    // 3. reload keeps the session and auto-reconnects the wallet
    await page.reload({ waitUntil: "networkidle" });
    await page.getByText("Signed in as").waitFor({ timeout: 20000 });
    await sleep(1500);
    const f = await page.evaluate(() => window.__fake.connects);
    check(tag + "reload: still signed in, wallet reconnected silently (autoConnect)", (await meFromPage(page)) === keys[0].address && f.some((c) => c.silent), JSON.stringify(f));
    // 4. switching the account in the wallet drops the old session
    await page.evaluate(() => window.__fake.switchTo(1));
    await page.getByText("You switched accounts in your wallet").waitFor({ timeout: 15000 });
    check(tag + "account switch: old session ended on the server and the page says so", (await meFromPage(page)) === null);
    // 5. signing in with the new account
    await page.getByRole("button", { name: "Dismiss" }).click();
    await page.getByRole("button", { name: "Sign in with wallet" }).click();
    await page.getByText("Signed in as").waitFor({ timeout: 20000 });
    check(tag + "after the switch, signing in again creates a session for the new account", (await meFromPage(page)) === keys[1].address);
    // 6. disconnecting in the wallet logs out
    await page.evaluate(() => window.__fake.disconnectFromWallet());
    await page.getByText("Your wallet disconnected").waitFor({ timeout: 15000 });
    check(tag + "wallet disconnect: server session cleared and the page says so", (await meFromPage(page)) === null);
    // 7. sign in again then sign out from the button
    await page.evaluate(() => window.__fake.switchTo(0));
    await page.getByRole("button", { name: "Dismiss" }).click();
    await page.getByRole("button", { name: "Sign in with wallet" }).click();
    if (await page.getByRole("dialog", { name: "Choose a wallet" }).isVisible().catch(() => false)) await page.getByRole("button", { name: "Phantom" }).click();
    await page.getByText("Signed in as").waitFor({ timeout: 20000 });
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await sleep(1200);
    check(tag + "Sign out clears the cookie session and disconnects the wallet", (await meFromPage(page)) === null && (await me(ctx)) === null);
    // 8. session ended elsewhere (another device signed out everywhere): the open tab notices when it is used again
    await page.getByRole("button", { name: "Sign in with wallet" }).click();
    if (await page.getByRole("dialog", { name: "Choose a wallet" }).isVisible().catch(() => false)) await page.getByRole("button", { name: "Phantom" }).click();
    await page.getByText("Signed in as").waitFor({ timeout: 20000 });
    const cookie = (await ctx.cookies(BASE)).find((x) => x.name === "mr_session").value;
    await fetch(BASE + "/api/auth/logout", { method: "POST", headers: { origin: BASE, "content-type": "application/json", cookie: "mr_session=" + cookie }, body: JSON.stringify({ everywhere: true }) });
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.getByText("Your session ended").waitFor({ timeout: 15000 });
    check(tag + "expired/ended session: the page asks to sign in again cleanly", (await page.getByRole("button", { name: "Sign in with wallet" }).count()) > 0);
    check(tag + "no console errors", errs.filter((e) => !/favicon|Failed to load resource.*(401|404)/.test(e)).length === 0, errs.slice(0, 2).join(" | "));
    await ctx.close();
  }

  // Swap sheet scenarios (desktop). The server replies for build/send/status are scripted so we can test every wallet and network outcome; signing is done by the fake wallet for real.
  const { ctx, page, errs } = await newPage(browser, false);
  await signInOnHistory(page); await page.getByRole("button", { name: "Phantom" }).click(); await page.getByText("Signed in as").waitFor({ timeout: 20000 });
  const counts = { build: 0, send: 0, status: 0 };
  let mode = "empty";
  const bal = (ok, messages) => ({ ok, messages, newAccount: false, usdc: { have: ok ? 50 : 3.2, need: 5 }, sol: { have: ok ? 0.5 : 0.1, need: 0.001 } });
  await page.route("**/api/swap/check*", (r) => { if (mode === "empty") return r.continue(); return r.fulfill({ json: mode === "low" ? bal(false, ["You have 3.20 USDC, this swap needs 5.00."]) : bal(true, []) }); });
  await page.route("**/api/swap/build", (r) => { counts.build++; return r.fulfill({ json: { attemptId: 11, transaction: fakeTx(0), lastValidBlockHeight: 1 } }); });
  const sendReply = { fn: (r) => r.fulfill({ json: { signature: "SIG", status: "sent" } }) };
  await page.route("**/api/swap/send", (r) => { counts.send++; return sendReply.fn(r); });
  const statusReply = { fn: (r) => r.fulfill({ json: { status: "confirmed", signature: "SIG", swap: { actualOut: 4.6, quotedOut: 4.64, fairOut: 4.63 } } }) };
  await page.route("**/api/swap/status*", (r) => { counts.status++; return statusReply.fn(r); });
  let staleQuotes = false;
  await page.route("**/api/quote*", async (r) => { const res = await r.fetch(); const j = await res.json(); if (staleQuotes && j.route) j.route.fetchedAt = new Date(Date.now() - 60_000).toISOString(); return r.fulfill({ response: res, json: j }); });
  const open = async () => {
    await page.goto(BASE + "/swap?c=eur", { waitUntil: "networkidle" });
    await page.locator(".amt-input").fill("5");
    await page.locator(".qbig").waitFor({ timeout: 40000 });
    await page.waitForFunction(() => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent === "Review and sign"); return b && !b.disabled; }, null, { timeout: 40000 });
    await page.getByRole("button", { name: "Review and sign" }).click();
    await page.getByRole("dialog", { name: "Review and sign" }).waitFor();
  };
  const sheetBtn = () => page.getByRole("button", { name: /Sign swap in wallet|Try again/ });
  const reset = () => { counts.build = counts.send = counts.status = 0; };

  // A. empty wallet, real chain: both reasons shown and the button cannot be pressed
  mode = "empty"; await open();
  await page.getByText("This wallet has no USDC on Solana").waitFor({ timeout: 30000 });
  const txt = await page.getByRole("dialog").innerText();
  check("empty wallet: sheet lists 'no USDC' and 'no SOL' in plain words", /no USDC on Solana. This swap needs 5.00 USDC/.test(txt) && /no SOL/.test(txt), txt.split("\n").filter((l) => /wallet|USDC|SOL/i.test(l)).join(" / ").slice(0, 400));
  await page.locator(".check input").check();
  check("empty wallet: Sign button is disabled even after ticking the box", await sheetBtn().isDisabled());
  const fake0 = await page.evaluate(() => window.__fake.signTx);
  check("empty wallet: the wallet was never asked to sign", fake0 === 0 && counts.build === 0);

  // B. low USDC
  mode = "low"; await open();
  await page.getByText("You have 3.20 USDC, this swap needs 5.00.").waitFor({ timeout: 20000 });
  await page.locator(".check input").check();
  check("3.20 USDC for a 5 USDC swap: exact words shown, signing blocked", await sheetBtn().isDisabled() && counts.build === 0);

  // C. user rejects the signature
  mode = "ok"; reset(); await open(); await page.getByText("Your wallet").first().waitFor({ timeout: 20000 });
  await page.locator(".check input").check(); await page.evaluate(() => { window.__fake.reject = true; });
  await sheetBtn().click();
  await page.getByText("You cancelled in your wallet. Nothing was sent").waitFor({ timeout: 20000 });
  check("rejecting the signature: clear message, nothing sent to the server", counts.send === 0 && counts.status === 0);
  await page.evaluate(() => { window.__fake.reject = false; });

  // D. network refuses (slippage): server says no, plain message, retry offered
  sendReply.fn = (r) => r.fulfill({ status: 422, json: { error: "The price moved more than your slippage limit before the swap could run, so the network stopped it. You were not charged the swap. Get a fresh quote and try again.", code: "slippage" } });
  reset(); await sheetBtn().click();
  await page.getByText("The price moved more than your slippage limit").waitFor({ timeout: 20000 });
  check("slippage exceeded: plain message, button says Try again, nothing recorded as done", (await page.getByText("Actually received").count()) === 0 && (await sheetBtn().innerText()).includes("Try again") && counts.send === 1);

  // E. network drops while sending: same signed bytes retried, never a second signature, ends 'may or may not have gone through'
  sendReply.fn = (r) => r.abort("failed"); statusReply.fn = (r) => r.abort("failed"); reset();
  const signedBefore = await page.evaluate(() => window.__fake.signTx);
  await sheetBtn().click();
  await page.getByText("may or may not have gone through").waitFor({ timeout: 40000 });
  const signedAfter = await page.evaluate(() => window.__fake.signTx);
  check("network drop: 4 send attempts with ONE signature, no new build, pending message, no 'done'", counts.send === 4 && signedAfter - signedBefore === 1 && counts.build === 1 && (await page.getByText("Actually received").count()) === 0, "send=" + counts.send + " signatures=" + (signedAfter - signedBefore) + " builds=" + counts.build);
  check("network drop: Sign button is gone so a second swap cannot be started", (await page.getByRole("button", { name: "Sign swap in wallet" }).count()) === 0);

  // F. success path
  sendReply.fn = (r) => r.fulfill({ json: { signature: "SIG", status: "sent" } }); statusReply.fn = (r) => r.fulfill({ json: { status: "confirmed", signature: "SIG", swap: { actualOut: 4.6, quotedOut: 4.64, fairOut: 4.63 } } });
  mode = "ok"; reset(); await open(); await page.getByText("Your wallet").first().waitFor({ timeout: 20000 });
  await page.locator(".check input").check(); await sheetBtn().click();
  await page.getByText("Actually received").waitFor({ timeout: 30000 });
  check("success: shows quoted vs received and a Solscan link", (await page.locator('a[href*="solscan.io/tx/SIG"]').count()) > 0 && counts.send === 1);

  // G. a price older than 35 s is never signed: it is refreshed and the person must look again
  staleQuotes = true; mode = "ok"; reset(); await open(); await page.getByText("Your wallet").first().waitFor({ timeout: 20000 });
  const sig0 = await page.evaluate(() => window.__fake.signTx);
  await page.locator(".check input").check(); await sheetBtn().click();
  await page.getByText("The price was out of date").waitFor({ timeout: 40000 });
  check("stale quote: refreshed, box unticked, nothing built or signed", counts.build === 0 && (await page.evaluate(() => window.__fake.signTx)) === sig0 && !(await page.locator(".check input").isChecked()));
  staleQuotes = false;
  check("no console errors in the swap scenarios", errs.filter((e) => !/favicon|Failed to load resource|net::ERR_FAILED/.test(e)).length === 0, errs.slice(0, 3).join(" | "));
  await browser.close();
  console.log(fails ? fails + " e2e check(s) failed" : "All wallet e2e checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error("E2E CRASH", e); process.exit(2); });
