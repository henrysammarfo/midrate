# Midrate: the real cost of swapping dollars into euros, pounds, pesos and more on Solana

People paid in dollar stablecoins who spend in another currency (freelancers, remote workers, small businesses) can swap on Solana in seconds. But most swap screens don't show the real exchange rate, the hidden cost at their size, or whether a small local stablecoin has slipped from its value. They find out after the swap.

Midrate takes a fair rate from Coingecko API currency data, measures every Solana route against it using Coingecko onchain pool data, and shows the cost and the risk in plain numbers before anything is signed. You sign the swap from your own wallet. Midrate never holds your money.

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
- **Real swap**: the server asks Jupiter to build the transaction for your wallet only and checks that your wallet is the fee payer and the only signer. Your wallet signs and sends it. Midrate then reads the confirmed transaction (`getTransaction`) and stores the amount that actually reached your wallet. It refuses transactions not signed by your wallet, failed transactions, and transactions older than the quote.

## What works today, and what is not built yet
Works (checked on 13 Dec 2026, see `docs/live-check.json`):
- Live fair rates, routes, cost curves, peg history, risk chips and look-alike warnings for all five currencies.
- Wallet sign-in with server sessions; replaying a used sign-in message is refused.
- Building a real swap transaction for a signed-in wallet.
- A 5 USDC to EURC swap built the same way and simulated on Solana mainnet for a real USDC holder: no errors (72,412 compute units). Nothing was sent.
- Reading the actual fill from a real confirmed mainnet swap (transaction YNBG5r2g..., used as a test fixture).
- Alerts and history saved per account.

Not built yet:
- A real swap signed through the app on mainnet (needs a small funded wallet; it will be recorded here with its transaction link once done).
- Push or email alerts (alerts show in the app only).
- Public hosting (the app runs locally; the database for hosting is Neon and is not connected yet).
- Devnet: Jupiter routes and these stablecoin pools exist only on mainnet, so there is no devnet version of the swap. Midrate never sends anything during tests.

## Run it
```
npm install
cp .env.example .env.local   # fill in COINGECKO_DEMO_API_KEY, SESSION_SECRET, CRON_SECRET
npm run build && npm start   # http://localhost:3000
```
Without `DATABASE_URL` it uses an embedded Postgres in `./data-local`. Set `DATABASE_URL` to a Neon connection string for hosting. `JUPITER_API_KEY` is optional (keyless works at a slower rate). Two scheduled Netlify functions (`netlify/functions/`) refresh rates every 15 minutes and check alerts every 10.

## Tests
- Unit (`npm test`, vitest): 43 tests. Fair-rate maths, loss, decimals, cost curve, split, peg drift, risk chips, allowlist and look-alike rejection, plain-request parser, sign-in signatures, reading a real fill, alerts.
- Security (`npm run test:security`, needs the server running): dependency audit (0 high, 0 critical), secret scan of git files and browser bundles, security headers, cross-site POST refused, input validation, sessions required, forged cookies refused, cron secret, rate limit (429 on the 21st quote in a minute).
- Live check (`node tests/integration/live.mjs`): sign-in, replay refusal, live quote, server build, mainnet simulation, real fill fixture.
- Load (`npm run test:load`, autocannon, 20 connections, 10 s, local production build):

| Endpoint | Requests a second | p50 | p90 | p97.5 | p99 | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| /api/rates | 1,277 | 14 ms | 19 ms | 25 ms | 29 ms | 0 |
| /api/curve?code=eur | 442 | 43 ms | 49 ms | 55 ms | 82 ms | 0 |
| /api/peg/mxn | 212 | 91 ms | 98 ms | 104 ms | 185 ms | 0 |

## Please read
Midrate is an information tool, not financial advice. You sign every swap from your own wallet and you are responsible for it. Prices move between the quote and the fill; you get at least the worst-case amount shown or the swap fails. Small stablecoins can lose their value against the currency they track, and issuers can freeze them. This code has not had an outside audit.

## Credits
Look and feel: the free "Nightward" template from MotionSites (https://motionsites.ai/design/velvet-shield-landing), renamed and rewritten for Midrate. The hero video and the three step icons are that template's own media, loaded from its public links. Data by Coingecko API. Routes by Jupiter.

## Screenshots
![Landing](docs/screenshots/landing-desktop.png)
![Swap](docs/screenshots/swap-desktop.png)
![Swap on a phone](docs/screenshots/swap-iphone14.png)
![Rates](docs/screenshots/rates-desktop.png)
