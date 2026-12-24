# Data sources — what is verified, and how

Everything below was checked against **live responses on 24 December 2026**, not
taken from documentation. Re-check any time with `npm run test:live` (about 10
seconds, no keys): it runs the extension's own code against the live services and
compares independent sources with each other.

| Source | Used for | Key needed | Verified how |
|---|---|---|---|
| **Jupiter** token API | New launches, prices, market cap, liquidity, holders, top-10 %, dev %, dev's launch record, real (non-bot) buyers, socials | No | Price within 0.5% of DexScreener; top-10 % within 0.1 point of RugCheck on 20+ coins; curve progress matched the on-chain account (1.38 vs 1.39 SOL) |
| **RugCheck** report | Mint/freeze authority, Token-2022 traps, largest wallet, insiders, liquidity lock, "rugged" verdict | No | Field by field on 26 coins |
| **DexScreener** | Trading pair, extra discovery, price cross-check | No | Against Jupiter |
| **GeckoTerminal** | Daily price history (is it making higher lows?) | No | Live responses |
| **Jupiter** sell quote | Is there a way out, and what does selling cost? (a quote, never a trade) | No | Live responses, including "no route" |
| **GMGN** | Extra detail when you are on gmgn.ai itself | No | **Not verified.** GMGN shows a bot check to test browsers. The scanner works fully without it |
| **Helius** RPC | Second opinion straight from the blockchain | Optional | Tested with simulated responses only |

## What no longer works (and is no longer used)

- **pump.fun's API.** The list and per-coin addresses are gone (404) and the
  replacement answers "Client not allowed". Jupiter covers every pump.fun launch.
- **The free public Solana RPC.** It refuses browser extensions (403). RugCheck's
  report covers the same checks.

## Traps in the data, all handled in code

| Looks like | Really is |
|---|---|
| RugCheck's top-level `transferFee: 0%` | Wrong for tokens that do charge a fee; the truth is in `token_extensions` (`lib/rugcheckClient.ts`) |
| "Dev" with 197,523 launches | A launch service many people share. Treated as unknown, not as a rug farm (`LAUNCH_SERVICE_MIN`) |
| A coin with an X link | 217 of 277 pointed at someone else's tweet. Only the project's own profile, community, site or group counts (`lib/socials.ts`) |
| No "real buyers" figure | Jupiter hasn't judged the coin yet (always so in its first hour). Unknown, not zero (`realBuyers`) |
| Market cap on a pump.fun **Mayhem** coin | Moved by the platform's own bot, which holds half the supply. 0 of 1,352 recorded were still alive after 10 minutes. Rejected |
| A launch with hundreds of holders and no launchpad | The dev opened the pool and bots filled it. 27 of 52 were drained within 10 minutes (launchpad coins: 3 of 36). All 11 still trading had unlocked liquidity (`ownPool`) |
| A coin with no price | Often a drained pool, not missing data. Counts as dead (`lib/merge.ts`) |
| RugCheck says "locked" on a dead coin | Only dust is left in the pool. Ignored when liquidity is gone |
| 24h volume above 10× liquidity | Normal: that is the *median* for live young coins. Only counted as fake when almost no real people are buying (`lib/activity.ts`) |
| A big unlabelled "whale" | Often a liquidity pool. Pools sit off the ed25519 curve, wallets on it (`lib/ed25519.ts`) |
| RugCheck's holder count | Includes emptied accounts. Jupiter's current count is used |

