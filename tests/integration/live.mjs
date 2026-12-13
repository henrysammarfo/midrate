// Live end-to-end check against a running Midrate server (default http://localhost:3000). Reads only; never sends a transaction.
// 1) Sign In With Solana using a fresh keypair over HTTP. 2) Live quote. 3) Server builds the swap for the signed-in wallet.
// 4) Same Jupiter build for a real USDC-holding wallet, simulated on mainnet RPC (no signature, nothing sent).
// 5) Saves a real confirmed USDC->EURC swap as a fixture for the fill-reading unit test.
import nacl from "tweetnacl";
import bs58 from "bs58";
import { writeFileSync, mkdirSync, existsSync } from "node:fs";
const BASE = process.env.BASE || "http://localhost:3000";
const RPC = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", EURC = "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr";
const rpc = async (method, params) => {
  for (let i = 0; ; i++) {
    const j = await (await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json().catch(() => ({ error: { message: "bad json" } }));
    if (!j.error) return j.result;
    if (i < 5 && /too many|429|bad json/i.test(j.error.message)) { await new Promise((r) => setTimeout(r, 2000 * (i + 1))); continue; }
    throw new Error(method + " " + j.error.message);
  }
};
const out = {};
const ok = (k, v) => { out[k] = v; console.log("PASS", k, typeof v === "object" ? JSON.stringify(v) : v); };
const H = { origin: BASE, "content-type": "application/json" };

// 1. sign in
const kp = nacl.sign.keyPair();
const wallet = bs58.encode(kp.publicKey);
let r = await fetch(BASE + "/api/auth/nonce", { method: "POST", headers: H, body: JSON.stringify({ wallet }) });
const n = await r.json();
const sig = bs58.encode(nacl.sign.detached(new TextEncoder().encode(n.message), kp.secretKey));
r = await fetch(BASE + "/api/auth/verify", { method: "POST", headers: H, body: JSON.stringify({ nonce: n.nonce, signature: sig }) });
const cookie = (r.headers.get("set-cookie") || "").split(";")[0];
if (r.status !== 200 || !cookie.startsWith("mr_session=")) throw new Error("sign-in failed " + r.status);
const me = await (await fetch(BASE + "/api/me", { headers: { cookie } })).json();
if (me.wallet !== wallet) throw new Error("session wallet mismatch");
ok("siws_session", { wallet: wallet.slice(0, 6) + "...", httpOnly: true });
r = await fetch(BASE + "/api/auth/verify", { method: "POST", headers: H, body: JSON.stringify({ nonce: n.nonce, signature: sig }) });
if (r.status !== 401) throw new Error("nonce replay was accepted");
ok("nonce_replay_rejected", r.status);

// 2. live quote
const q = await (await fetch(BASE + "/api/quote?code=eur&amount=5")).json();
if (!q.quoteId || !q.route) throw new Error("no quote " + JSON.stringify(q));
ok("live_quote_5usd_eur", { out: q.route.out, fair: q.fair, lossPct: Number(q.loss.pct.toFixed(4)), route: q.route.label });

// 3. server build for the signed-in wallet
r = await fetch(BASE + "/api/swap/build", { method: "POST", headers: { ...H, cookie }, body: JSON.stringify({ quoteId: q.quoteId }) });
const b = await r.json();
// A brand-new wallet has no USDC and no SOL, so the server must refuse to build and say so in plain English.
if (r.status !== 409 || b.code !== "balance" || !/no USDC/.test(b.error) || !/no SOL/.test(b.error) || /RPC|Jupiter|Error/.test(b.error)) throw new Error("empty wallet was not refused plainly " + r.status + " " + JSON.stringify(b));
ok("empty_wallet_refused_before_build", { status: r.status, error: b.error });

// 5. a real confirmed USDC -> EURC swap for the unit-test fixture
const peg = await (await fetch(BASE + "/api/peg/eur")).json();
const sigs = await rpc("getSignaturesForAddress", [peg.mainPool.address, { limit: 40 }]);
let fixture = null;
const payers = [];
for (const s of sigs.filter((x) => !x.err)) {
  const tx = await rpc("getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" }]);
  if (!tx?.meta) continue;
  const payer = tx.transaction.message.accountKeys[0].pubkey;
  if (!payers.includes(payer)) payers.push(payer);
  const d = (mint) => { const f = (arr) => (arr || []).filter((b) => b.owner === payer && b.mint === mint).reduce((a, b) => a + BigInt(b.uiTokenAmount.amount), 0n); return f(tx.meta.postTokenBalances) - f(tx.meta.preTokenBalances); };
  const de = d(EURC), du = d(USDC);
  if (!fixture && ((de > 0n && du < 0n) || (de < 0n && du > 0n))) { fixture = { signature: s.signature, payer, inMint: de > 0n ? USDC : EURC, outMint: de > 0n ? EURC : USDC, inAtoms: (de > 0n ? -du : -de).toString(), outAtoms: (de > 0n ? de : du).toString(), tx }; if (payers.length > 8) break; }
  await new Promise((res) => setTimeout(res, 900));
}
if (fixture && !existsSync(new URL("../fixtures/eurc-swap.json", import.meta.url))) { mkdirSync(new URL("../fixtures/", import.meta.url), { recursive: true }); writeFileSync(new URL("../fixtures/eurc-swap.json", import.meta.url), JSON.stringify(fixture)); ok("real_fill_fixture", { signature: fixture.signature, direction: fixture.inMint === USDC ? "USDC->EURC" : "EURC->USDC", in: Number(fixture.inAtoms) / 1e6, out: Number(fixture.outAtoms) / 1e6 }); }
else console.log("SKIP real_fill_fixture: fixture already saved or none found");
// 4. same build for a real USDC holder (a recent trader in the EURC pool that still holds USDC and SOL), simulated (sigVerify off, nothing sent)
let holder = null;
for (const p of payers) {
  const ta = await rpc("getTokenAccountsByOwner", [p, { mint: USDC }, { encoding: "jsonParsed" }]);
  const bal = (ta.value || []).reduce((a, x) => a + Number(x.account.data.parsed.info.tokenAmount.amount), 0);
  const sol = await rpc("getBalance", [p]);
  if (bal >= 6_000_000 && sol.value > 10_000_000) { holder = p; break; }
  await new Promise((res) => setTimeout(res, 300));
}
if (!holder) throw new Error("no recent trader holding USDC found");
const raw = await (await fetch("https://api.jup.ag/swap/v1/quote?inputMint=" + USDC + "&outputMint=" + EURC + "&amount=5000000&slippageBps=100&restrictIntermediateTokens=true")).json();
await new Promise((res) => setTimeout(res, 2200));
const sw = await (await fetch("https://api.jup.ag/swap/v1/swap", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ quoteResponse: raw, userPublicKey: holder, dynamicComputeUnitLimit: true, prioritizationFeeLamports: { priorityLevelWithMaxLamports: { maxLamports: 100000, priorityLevel: "medium" } } }) })).json();
const sim = await rpc("simulateTransaction", [sw.swapTransaction, { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true, commitment: "processed" }]);
if (sim.value.err) throw new Error("simulation failed " + JSON.stringify(sim.value.err) + " " + (sim.value.logs || []).slice(-4).join(" | "));
ok("mainnet_simulation_5usdc_to_eurc", { holder: holder.slice(0, 6) + "...", unitsConsumed: sim.value.unitsConsumed, err: null });

writeFileSync(new URL("../../docs/live-check.json", import.meta.url), JSON.stringify({ at: new Date().toISOString(), ...out }, null, 1));
