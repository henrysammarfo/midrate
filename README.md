# Midrate: the real cost of swapping dollars into euros, pounds, pesos and more on Solana

Live app: https://midrate-ds38.netlify.app

## The problem
Many freelancers, remote workers and small businesses are paid in dollar stablecoins but spend, save or pay staff in euros, pounds, Swiss francs, Mexican pesos or Singapore dollars. On Solana they can swap dollars into a local-currency stablecoin in seconds. But most swap screens only show how many coins they get. They do not show the real exchange rate for that currency, how much is lost at the amount they swap, or whether a smaller local stablecoin is still holding its value. People find out what the swap really cost only after it is done.

## What Midrate does
Midrate takes a fair exchange rate from Coingecko API currency data, compares the best live Solana route with it, and shows the cost in real money and percent before anything is signed. It also shows how the cost changes with the amount, whether the coin is holding its value, whether its issuer can freeze it, and whether look-alike tokens with the same name exist. You sign the swap from your own wallet. Midrate never holds your money.

## Live quote proof
Open https://midrate-ds38.netlify.app/rates to see all five currencies side by side, or https://midrate-ds38.netlify.app/swap?c=gbp to see one swap checked. Every number comes from live mainnet quotes and live Coingecko data, and each one lists its source and age.

What the live site showed on 15 Dec 2026 at about 15:24 Accra time (UTC+0), for $2,000 USDC into British pounds (VGBP):
- Best live route: £1,494.10
- At the fair rate: £1,559.05
- You lose: £64.95, which is 4.17%
- Fair rate per $1: 0.77952, route rate per $1: 0.74705

These numbers move every minute, so the site may show slightly different values when you open it.

On a phone, open the site inside Phantom's in-app browser on iPhone, so the wallet can connect and sign.

**About the swap:** the "Review and sign" button builds a real swap and asks your wallet to sign a real Solana mainnet trade in Phantom. No demo trade was made for this submission, so there is no swap transaction link to show. A 5 USDC to EURC swap built the same way was simulated on Solana mainnet for a real USDC holder with no errors, and nothing was sent. Reading the actual amount received was tested with a real confirmed mainnet swap used as a test example.

## What it does
- **Find**: type "turn $2,000 into euros" (or pick a currency and drag the amount). Midrate shows the fair rate, the best live route on Solana (Jupiter), and how much you lose in money and percent.
- **Size**: a cost curve from six live quotes ($100 to $20,000) shows how the loss grows with size, plus a split suggestion when doing it in parts is clearly cheaper (our estimate).
- **Check the risk**: is the coin holding its value (30 days of hourly candles), can the issuer freeze coins or create new ones (read from the token's mint account on Solana), is the main pool thin, and are there look-alike tokens with the same name. Midrate only ever quotes five allowlisted token addresses.
- **Execute**: "Review and sign" builds the swap for your signed-in wallet only, you approve it in your wallet, and Midrate then reads the confirmed transaction and stores what actually reached your wallet next to what was quoted.
- **Manage**: alerts ("tell me when $2,000 into euros costs at most 0.10%"), checked every 10 minutes, and a swap history in your account.

Five currencies: euro (EURC), Swiss franc (VCHF), British pound (VGBP), Mexican peso (MXNe), Singapore dollar (XSGD).

## Numbers we checked (13 Dec 2026, 18:15 UTC, live)
Midrate's loss compares the route against the real-world currency rate. Jupiter's own "price impact" compares against the pool's current price. When a pool's price has drifted away from the real rate, Jupiter says "cheap" while you are actually losing money. That gap is why Midrate exists.

| Pair | Midrate loss at $500 | Jupiter price impact at $500 | Midrate loss at $20,000 | Jupiter price impact at $20,000 |
| --- | --- | --- | --- | --- |
| USDC to EURC | -0.06% (route beat the fair rate) | 0.00% | -0.02% | 0.04% |
| USDC to VCHF | 0.92% | 0.10% | 1.27% | 0.45% |
| USDC to VGBP | 3.34% | 0.01% | 4.21% | 0.90% |
| USDC to MXNe | 0.07% | 0.47% | 3.12% | 3.51% |
| USDC to XSGD | 0.38% | 0.66% | no route | no route |

These numbers move every minute; the app always computes them live. Loss = (amount at the fair rate − amount from the route) ÷ amount at the fair rate. Pool fees are already inside the route amount. Proven by unit tests in `tests/fair.test.ts`.

Look-alike found live: a pool named "EURC / USDC" claiming about $460 million of "liquidity" uses token F5dpFGbZ64McLV98THWU2sWDhu75p54WssDKSKRXGtMu, not Circle's EURC (HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr). Midrate shows it as a warning and refuses to quote it.

## How Coingecko API is used
All with the free Demo key, server-side only, cached in the database so the whole app stays under about 150 calls a day.
| Data | Endpoint | Used for | Cached |
| --- | --- | --- | --- |
| Fair rate | `/exchange_rates` (fair USD to X = rate[x] ÷ rate[usd]) | the yardstick for every loss number | 20 min |
| Cross-check | `/simple/price?ids=usd-coin&vs_currencies=...` | shown next to the fair rate, with the gap | 60 min |
| Token and pools | `/onchain/networks/solana/tokens/{mint}?include=top_pools` | main pool, pool depth, thin-pool warning | 6 h |
| Peg history | `/onchain/networks/solana/pools/{pool}/ohlcv/hour` (720 hourly candles) | "is it holding its value", 24 h and 30 day drift, sparkline | 24 h |
| Currency history | `/coins/usd-coin/market_chart` in each currency and USD | converts candle prices into the local currency | 24 h |
| Look-alikes | `/onchain/search/pools?query={symbol}&network=solana` | pools named like ours with a different token address | 24 h |

Every number on screen lists its source and how old it is. "Data by Coingecko API" is shown wherever the data appears. Risk labels, loss and the split estimate are Midrate's own calculations.

## How Solana is used
- **Sign in with your Solana wallet**: the server writes a one-time message (with a nonce that expires in 5 minutes and can be used once), your wallet signs it, the server checks the signature and starts a session stored in the database (httpOnly cookie). Sign out, or sign out of every device.
- **Live routes**: Jupiter Swap API quotes over Solana pools (Orca, Raydium, Meteora and others).
- **Token facts from the chain**: decimals, freeze authority and mint authority are read from each token's mint account over Solana RPC, never typed in.
- **Wallet toolkit**: `@solana/wallet-adapter-react` with the Wallet Standard. Midrate ships no wallet list of its own; it shows whatever the browser has registered (Phantom, Solflare, Backpack and any other Wallet Standard wallet), including inside Phantom's and Solflare's phone app browsers. If the phone browser has no wallet, the picker offers "Open in Phantom app" and "Open in Solflare app" links. The last wallet is reconnected silently on reload (autoConnect).
- **Real swap, step by step**: (1) before anything is built, the server reads your live USDC and SOL from Solana and refuses with a plain sentence if you are short ("You have 3.20 USDC, this swap needs 5.00." or "You need about 0.0031 SOL for the network fee..."). (2) Jupiter builds the transaction for your wallet only; the server checks your wallet pays the fee and is the only signer, then dry-runs it on Solana (nothing is charged). (3) Your wallet signs it; the app never lets a quote older than 35 seconds be signed without showing you the new numbers first. (4) The server checks the signed transaction is exactly the one it built and signed by you, sends it to Solana, and tracks it by its signature. (5) When Solana confirms it, Midrate reads the transaction and stores what actually reached your wallet next to the quote, once, even if the page was closed (the next page load, or the scheduled job, finishes it). A failed or expired transaction is never recorded as a swap.

## What works today, and what is not built yet
Works (checked on 13 Dec 2026, see `docs/live-check.json` and `docs/wallet-audit-2026-12-13.md`):
- Live fair rates, routes, cost curves, peg history, risk chips and look-alike warnings for all five currencies. Quotes for every currency at $1, $5, $2,000 and $20,000 (the one gap: XSGD at $20,000 has no route, and the app says so and suggests a smaller amount or several swaps).
- Typed amounts are checked in plain English: zero, negative, more than 2 decimals, below $1 and above $20,000 are all refused with a sentence that says what to change.
- Wallet sign-in with server sessions; replaying a used sign-in message is refused. Reload keeps you signed in. Switching accounts in the wallet, or disconnecting it, signs you out on the server and says so. An ended session (7 days, or "sign out everywhere" on another device) is noticed when the tab is used again and asks you to sign in again.
- The same alerts and history on every device you sign in on (they live in the database, not in the browser).
- Empty wallet, no USDC, too little USDC, no SOL and too little SOL are caught before signing, on the page and again on the server. Real Solana answers to a dry run were checked and mapped to plain words (empty wallet, not enough USDC or SOL, slippage).
- A signature you cancel, a swap that expires, a price that moves past your slippage limit, a failed transaction and a network that drops halfway each give a clear message and a safe retry that never signs or sends twice.
- A 5 USDC to EURC swap built the same way and simulated on Solana mainnet for a real USDC holder: no errors. Nothing was sent.
- Reading the actual fill from a real confirmed mainnet swap (a real transaction is used as a test fixture).

Not built yet:
- A real swap signed through the app on mainnet with a funded wallet. No demo trade has been made. Everything before the final send was tested against the real chain; the send itself was tested with a fake wallet and scripted server answers.
- Testing inside a real Phantom or Solflare app browser on a phone (not built yet) (the wallet registration was tested with a fake Wallet Standard wallet in a phone-sized browser).
- Push or email alerts (not built yet; alerts show in the app only).
- Devnet: Jupiter routes and these stablecoin pools exist only on mainnet, so there is no devnet version of the swap. Midrate never sends anything during tests.

## Run it
```
npm install
cp .env.example .env.local   # fill in COINGECKO_DEMO_API_KEY, SESSION_SECRET, CRON_SECRET
npm run build && npm start   # http://localhost:3000
```
Without `DATABASE_URL` it uses an embedded Postgres in `./data-local`. Set `DATABASE_URL` to a Neon connection string for hosting. `JUPITER_API_KEY` and `SOLANA_RPC_URL` (for example a free Helius key) are optional; without them the public endpoints are used at their slower rate limits. Two scheduled Netlify functions (`netlify/functions/`): one rebuilds the two oldest cost curves every 10 minutes (skipped when nobody has visited for 6 hours, to save hosting compute; pages always serve the saved copy instantly and show its age), one checks alerts and finishes unfinished swaps every 10 minutes.

## Tests
- Unit (`npm test`, vitest): 116 tests. Fair-rate maths, loss, decimals, cost curve, split, peg drift, risk chips, allowlist and look-alike rejection, plain-request parser, sign-in signatures, reading a real fill, alerts, amount rules, plain errors, Solana error mapping, balance maths (empty wallet, SOL but no USDC, USDC but no SOL, exact boundaries), the whole swap flow with injected steps (every failure path, never signs or sends twice), signed-transaction checks (tampering, wrong signer), recording by signature (confirmed once, failed, expired, duplicate and parallel settles), session/wallet sync rules.
- Live chain (`npx vitest run --config vitest.live.config.ts`): real mainnet, read-only: an empty wallet, a funded wallet, real token-account addresses, dry runs (empty wallet answers InvalidAccountForFee, too much USDC answers Jupiter error 6024, a normal swap passes).
- Quotes and sessions over HTTP (`node tests/integration/flows.mjs`, needs the server running): 20 live quotes (5 currencies x 4 sizes), 7 bad amounts, empty-wallet refusal at check and build, two devices on one wallet, sign-out, sign-out everywhere, stale quote refused.
- Browser (`node tests/e2e/wallet-e2e.cjs`, needs the server running): a fake Wallet Standard wallet named Phantom, Solflare and Backpack in a desktop and an iPhone-sized browser: detection, sign-in, reload with autoConnect, account switch, disconnect, sign-out, ended session; then the swap sheet: empty wallet, 3.20 USDC, cancelled signature, slippage refusal, network drop (one signature, four sends, no second swap), success, stale price.
- Security (`npm run test:security`, needs the server running): dependency audit (0 high, 0 critical), secret scan of git files and browser bundles, security headers, cross-site POST refused, input validation, plain-English amount errors, sessions required on every swap route, forged cookies refused, cron secret, rate limit (429 on the 31st quote in a minute).
- Live check (`node tests/integration/live.mjs`): sign-in, replay refusal, live quote, empty wallet refused before build, mainnet simulation, real fill fixture.
- Load (`npm run test:load`, autocannon, 20 connections, 10 s, local production build):

| Endpoint | Requests a second | p50 | p90 | p97.5 | p99 | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| /api/rates | 679 | 27 ms | 34 ms | 43 ms | 47 ms | 0 |
| /api/curve?code=eur | 429 | 45 ms | 51 ms | 56 ms | 82 ms | 0 |
| /api/peg/mxn | 219 | 88 ms | 94 ms | 104 ms | 176 ms | 0 |

## Please read
Midrate is an information tool, not financial advice. You sign every swap from your own wallet and you are responsible for it. Prices move between the quote and the fill; you get at least the worst-case amount shown or the swap fails. Small stablecoins can lose their value against the currency they track, and issuers can freeze them. This code has not had an outside audit.

## Credits
Look and feel: the free "Nightward" template from MotionSites (https://motionsites.ai/design/velvet-shield-landing), renamed and rewritten for Midrate. The hero video and the three step icons are that template's own media, loaded from its public links. Data by Coingecko API. Routes by Jupiter.

## Screenshots
Taken on 13 Dec 2026 from the live app.
![Landing](docs/screenshots/landing-desktop.png)
![Swap](docs/screenshots/swap-desktop.png)
![Swap on a phone](docs/screenshots/swap-iphone14.png)
![Rates](docs/screenshots/rates-desktop.png)
