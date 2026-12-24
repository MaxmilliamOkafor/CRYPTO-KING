# CRYPTO-KING 👑 v3

**Read-only gem finder and rug scanner for Solana meme coins.** A Chrome extension that watches every launch, drops the dead ones, ranks what survives, follows the coins you hold, and warns you when something breaks.

> ⚠️ **Meme coins are extremely speculative and frequently go to zero. This tool reduces some risks; it cannot detect all scams and does not guarantee profits. Only risk money you can afford to lose. Not financial advice.**

## Install

1. Open `chrome://extensions` and switch on **Developer mode** (top right).
2. Click **Load unpacked** and pick this folder (the one with `README.md` in it). The `dist/` folder inside it works too.
3. Open **gmgn.ai**, **pump.fun** or **dextools.io** and click the 👑 button, bottom right.

No keys, no wallet, no setup. After an update, press ↻ on the extension's card and refresh the page.

## The five tabs

**Higher = better on every score.**

| Tab | What it shows |
|---|---|
| 🏆 **Picks** | One short list. **Early low caps come first** (under $100k, under a day old), then coins further along. Only coins that pass their checks right now. ✓ = full background check done. |
| 📡 **Launches** | Every new Solana launch, re-measured as it ages. Coins that pass come first, then the closest runners-up. |
| 🏔 **Radar** | Coins 1 hour to 21 days old, $12k–$5M market cap, that real people are buying. Scans every minute, even with the panel closed. |
| ⚡ **My coins** | Every coin you follow, **live**: price each second, holders, buyers and the dev's coins, your own profit, and alerts with reasons. |
| 🔍 **Scan** | Any address you paste, plus the coins linked on the page. |

Coins listed on the page itself also get a small score chip next to their name.

## ⚡ My coins: the live board

Open a coin and press **👁 Watch** or **💼 I bought this** (type the market cap you bought at; an amount is optional). Strong launches are added by themselves. Up to 30 coins.

| Label | When it appears | Pops up? |
|---|---|---|
| 🔴 **Rugged: pool empty** | The pool is empty, on two readings in a row | Yes |
| 🎯 **Your limit hit** | Down 35% on what you paid, or a 1.8×+ gain has fallen 40% from its best since you bought | Yes |
| 🟠 **Heads up** | The dev sold · money left the pool · holders dropped 8%+ in about 12 minutes | Dev and pool only |
| 💰 **Profit target** | 2×, 3×, 5×, 10×… what you paid, with how much to sell to get your money back | Yes |
| 🔵 **Dip holding · untested** | Down 20%+, the low held for 3 minutes, holders stayed, buyers are back | No |
| 🟢 **Still growing · untested** | Passes its background check, holders growing, buyers ahead, not in a spike | No |

- **These say what happened, not what comes next.** What is really known about each one is under [Do the alerts work?](#do-the-alerts-work)
- **Every alert is logged and marked** against the price 15 minutes, 1 hour, 6 hours and a day later, so you can see on the board whether they have been right.
- **How live:** the price is *asked for* every second. The free sources update it every few seconds to half a minute, and holders and the dev's coins about every 5 seconds. With the panel closed, coins are checked once a minute.
- **Your entries stay in your browser.** Nothing is read from a wallet.

## How it works

1. **Watch everything.** New launches from every launchpad are read every 10 seconds and re-measured on a schedule. Dead ones are dropped. Young coins that took off while Chrome was closed are caught up on.
2. **Launch score 🌱** (what a coin has *shown* so far): community 25, fair launch 30, real momentum 30, conviction 15 (is it still gaining holders since first seen?).
3. **Full check** on the best few: who holds it, can the supply be printed or your wallet frozen, is there a hidden sell tax, can liquidity be pulled, is there a way out, the dev's record.
4. **King Grade 👑** (0–100%) after the full check. 80%+ needs a clean audit *and* real demand. 💎 marks those.
5. **Staying Power 🏔** for coins 3+ days old: survival, community, distribution, liquidity, real demand, price resilience.
6. **Follow and warn.** Alerts for graduation, 2×/5×/10×, dev or whale build-up, dumping, and holders leaving.

**Always rejected:** live mint or freeze authority, wallet-seizing or sell-blocking token tricks, liquidity that can be pulled, a dev-opened pool under a day old with no proof its liquidity is locked, dev holding over 5%, one wallet over 8%, top 10 wallets over 38%, volume that is only bots, pump.fun Mayhem mode, coins already dead or dumping.

## Is it accurate?

- The data is checked against live services and against each other: see [DATA_SOURCES.md](DATA_SOURCES.md).
- The launch score was tested on real launches recorded on 24 December 2026: see **Backtest** below.
- The dashboard keeps its own **report card**: what every pick did after 1, 7 and 30 days, losers included. **If that number stays below 1×, the picks aren't working. Believe it over any score.**

### pump.fun and PumpSwap, checked against the blockchain

131 real coins, 24 December 2026, compared with their on-chain accounts:

- **Bonding curve:** progress is right to about 0.2 points (typical), including the many new curves priced in USDC, ZEC, WBTC or stock tokens instead of SOL.
- **Graduated:** 46 of 46 were recognised, and all 46 PumpSwap pools had their liquidity burned.
- **Mayhem mode:** 31 of 31 recognised.

### Do the alerts work?

Tested on 24 December 2026, each compared with ordinary moments of similar coins. An alert only counts as working if the difference is bigger than chance.

| Alert | What the test showed | Result |
|---|---|---|
| Pool empty | 31 of 31 coins stayed dead | **Kept** |
| Dev sold | 42 cases: 40% then halved within minutes, and so did 40% of coins whose dev had not sold | Kept as a fact, no longer called an exit warning |
| Fast drop / heavy selling ("Careful") | 11 alerts in a 15-minute live run on 24 coins: 5 were higher afterwards, 5 lower, 1 not measured | **Removed**, now plain text |
| Down 50% from its high | No sign that it falls further than usual; few examples | **Removed** |
| Your stop, trailing profit and target | They follow your own price, so there is nothing to predict | Kept, labelled as your limits |
| Money leaving the pool, holders leaving | Too few examples | Kept as facts |
| Dip holding, still growing | Too few examples | Marked **untested**, never pop up |

### Backtest

2,081 real launches, recorded for 45 minutes on 24 December 2026. Each was scored on what it looked like 3 minutes after launch, then checked later. "Alive" = $5k+ market cap, 40+ holders and still trading.

| Launch score at 3 min | Alive at 10 min | Alive at 30 min |
|---|---|---|
| **35% or more** | **14 of 28** | **2 of 9** |
| Under 35% | 2 of 448 | 0 of 182 |
| Rejected | 34 of 1,605 | 6 of 640 |
| All launches | 50 of 2,081 (2.4%) | 8 of 831 (1.0%) |

- **What works:** a high score picks out the few launches that live. By minute 10 the scanner had dropped 780 of 831 launches, and none of those was alive at 30 minutes.
- **What doesn't:** 45%+ did no better than 35–44%, so don't read much into small score differences on new launches. Rejected coins sometimes run too: they are rejected for being dangerous, not for being unable to go up.
- **Not proven:** that picks make money. The window is short, the 30-minute group is tiny, and the own-pool rule below was found in this same data.

## Limits, honestly

- It narrows the field. It cannot pick winners, and most coins that pass will still fail.
- A dev can always dump tomorrow. That is why it keeps watching what you hold.
- It never says "buy", never touches a wallet and never trades.
- pump.fun, gmgn.ai and dextools.io show a bot check to automated test browsers, so the on-page chips are tested on copies of those pages, not on the live sites.

## For developers

```bash
npm install
npm run build      # bundle into dist/ (committed, so the folder loads as is)
npm test           # scoring, parsers and rules, using captured live responses
npm run test:live  # are the real data sources up, and do they agree?
npm run test:e2e   # the real extension in Chromium against a simulated market
npm run test:load  # both folders load in Chrome
```

| Where | What |
|---|---|
| `config.ts` | Every threshold and weight |
| `background/service-worker.ts` | The only place that uses the network (GMGN excepted, on its own site) |
| `lib/jupiterTokens.ts`, `lib/rugcheckClient.ts`, `lib/merge.ts` | Data in, one picture out |
| `lib/nursery.ts` | Which launches to keep watching |
| `lib/earlyGem.ts`, `lib/longHold.ts`, `lib/radarScreen.ts`, `lib/riskScorer.ts`, `lib/kingGrade.ts` | Scoring (pure functions, unit-tested) |
| `lib/signals.ts`, `lib/liveSeries.ts`, `lib/alertLog.ts`, `background/live.ts` | The live board: rules, history, marking, polling |
| `content/content.ts`, `content/liveView.ts` | The panel and on-page chips |

Optional: a free Helius key (toolbar icon → Turbo) adds a second opinion straight from the blockchain. An X API token adds automatic buzz counts.

`Signal` and `riskScore` run the opposite way (higher = worse) and are internal only. Never show them to the user.
