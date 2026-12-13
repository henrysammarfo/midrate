# Wallet, balance and sync audit (13 Dec 2026)

Live site: https://midrate-ds38.netlify.app (Netlify deploy 6b1ef7aee9dc897acd2ececc). Nothing here moved money. No real swap was sent.

## Wallet toolkit
`@solana/wallet-adapter-react` 0.15.40 with `wallets=[]` and `autoConnect` on. The kit finds every Wallet Standard wallet the browser has registered (Phantom, Solflare, Backpack and others). On a phone with no wallet in the browser the picker offers "Open in Phantom app" and "Open in Solflare app" links, which reopen Midrate inside the wallet's own browser. Signing uses the wallet's `signTransaction`; Midrate's server sends the signed bytes, so the signature is known before sending and re-sending is harmless.

## Scenarios
| Scenario | Result | How it was proven |
| --- | --- | --- |
| Quotes: EUR, CHF, GBP, MXN, SGD at $1, $5, $2,000, $20,000 | Pass (19 of 20 have routes; XSGD at $20,000 has none and the page says so) | `tests/integration/flows.mjs` against localhost and the live site |
| Amount 0, negative, 3+ decimals, below $1, above $20,000, junk | Pass, each refused with a plain sentence | unit tests, flows.mjs, security test, browser |
| Stale quote | Pass: server refuses a quote over 45 s old; the page never signs a price over 35 s old, it fetches a new one, unticks the box and asks you to look again | flows.mjs (47 s wait), browser test |
| Empty wallet | Pass: lists no USDC and no SOL, Sign button disabled, wallet never asked, server refuses build too | live mainnet balance read, browser test, flows.mjs |
| SOL but no USDC / USDC but no SOL / 3.20 USDC for 5 | Pass | unit tests (exact boundaries), real-wallet live tests, browser test with scripted balance |
| Real chain answers to a dry run | Pass: empty wallet gives InvalidAccountForFee, too much USDC gives Jupiter error 6024, a normal 5 USDC swap passes; all mapped to plain words | `vitest.live.config.ts` against Solana mainnet |
| User rejects the signature | Pass: "You cancelled in your wallet. Nothing was sent", nothing recorded | flow unit tests, browser test |
| Blockhash expires | Pass: marked expired by block height, never recorded | unit tests with a fake chain |
| Slippage exceeded | Pass: refused before sending (dry run) or marked failed after, plain message, no record | unit tests, browser test |
| Sent transaction fails on chain | Pass: marked failed with a note that the tiny network fee is kept, never recorded | unit tests |
| Network drops halfway | Pass: same signed bytes re-sent up to 4 times, one signature, ends "may or may not have gone through" with no second swap allowed; later confirmed or expired by signature | flow unit tests, browser test (4 sends, 1 signature, 1 build) |
| Reload keeps you signed in | Pass: server cookie plus silent wallet reconnect | browser test on localhost and live (desktop and iPhone-size) |
| Switch account in the wallet | Pass: old server session ended, banner says so, sign in again works | browser test (desktop, iPhone-size, live) |
| Disconnect the wallet | Pass: server session ended, banner says so | browser test |
| Sign out, sign out everywhere | Pass | browser test, flows.mjs |
| Another device sees the same alerts | Pass: two sessions for one wallet, same alert on both, still there after signing in again | flows.mjs on the live Neon database |
| Session expired | Pass: expired row in the live database gives wallet null, 401 "Sign in with your wallet first" and the page shows "Your session ended. Sign in again" | live Neon row with a past expiry; browser test for the page message |
| Swap confirmed while the page was closed | Pass: an unfinished attempt for a real mainnet swap was recorded exactly once with the real amounts; a second check added nothing | live Neon, real mainnet transaction, run twice |
| Netlify badge covering Alerts and History on phones | Fixed: badge sits above the tab bar (badge bottom 760, tabs top 769 on 390x844) | live smoke test |
| Slow or failed cold start of cost curves | Fixed: pages serve the saved copy instantly (rates in 0.07 to 0.7 s on live); a scheduled run rebuilds the two oldest pairs (24 to 26 s, no timeout) | live cron calls |

## Not covered
- A real swap through the app on mainnet (needs a funded wallet; Henry's $5 test).
- A real Phantom or Solflare app browser on an iPhone. A fake Wallet Standard wallet in an iPhone-sized browser was used.
- "Sent transaction fails on chain" and "blockhash expiry" against the real chain; they are tested with a fake chain, and the error words come from real answers and Jupiter's error list.
- 401 on Alerts or History when the session ended is noticed when the tab regains focus, not on the failed request itself.
- Public Solana RPC and keyless Jupiter have rate limits. A free `SOLANA_RPC_URL` and `JUPITER_API_KEY` make busy moments safer.
