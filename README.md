# CRYPTO-KING 👑 v3

**Read-only gem finder and rug scanner for Solana meme coins.** A Chrome extension that watches every launch, drops the dead ones, ranks what survives, follows the coins you hold, and warns you when something breaks.

> ⚠️ **Meme coins are extremely speculative and frequently go to zero. This tool reduces some risks; it cannot detect all scams and does not guarantee profits. Only risk money you can afford to lose. Not financial advice.**

## Install

1. Open `chrome://extensions` and switch on **Developer mode** (top right).
2. Click **Load unpacked** and pick this folder (the one with `README.md` in it). The `dist/` folder inside it works too.
3. Open **gmgn.ai**, **pump.fun** or **dextools.io** and click the 👑 button, bottom right.

No keys, no wallet, no setup. After an update, press ↻ on the extension's card and refresh the page.

## The six tabs

**Higher = better on every score.**

| Tab | What it shows |
|---|---|
| 💰 **Millionaire Gems** | Tiny (under $120k), 12 hours to 7 days old, heavily traded, **90%+ of the liquidity locked or burned**, everything else passing. Shows what a sale would really pay out. [How it was chosen](#-millionaire-gems) |
| 🏆 **Picks** | **Early coins, 12 hours to 3 days old,** that pass their checks right now, low caps leading. Then 💎 still small (3–7 days, under $250k) and ⏳ next in line (1–12 hours old). Already crashed, older and overnight coins are folded away. |
| 📡 **Launches** | Every new Solana launch, usually within seconds: ✅ lived 12+ hours and passing · 🆕 dropped in the last minute · ⏳ too new to trust. 🏁 shows each new coin's place among all the new ones. |
| 🏔 **Radar** | Coins 12 hours to 21 days old, $12k–$5M market cap, that real people are buying. Scans every minute, even with the panel closed. |
| ⚡ **My coins** | Every coin you follow, **live**: price each second, holders, buyers and the dev's coins, your own profit, and alerts with reasons. |
| 🔍 **Scan** | Any address you paste, plus the coins linked on the page. |

**The liquidity icon is on every coin, on every tab:** 🔒 98% = that share is locked or burned · 🔓 = less than 80% is locked, the rest can be pulled out · ❔ = not confirmed, treat it as open · ⛽ = still on its bonding curve, no pool yet. 🔒 only appears after all the coin's pools were counted.

Coins listed on the page itself also get a small score chip next to their name. It carries the 🔒 or 🔓 too.

## ⚡ My coins: the live board

Open a coin and press **👁 Watch** or **💼 I bought this** (type the market cap you bought at; an amount is optional). Coins that survive 12 hours and pass are added by themselves. Up to 30 coins.

| Label | When it appears | Pops up? |
|---|---|---|
| 🔴 **Rugged: pool empty** | The pool is empty, on two readings in a row | Yes |
| 🎯 **Your limit hit** | Down 35% on what you paid, or a 1.8×+ gain has fallen 40% from its best since you bought | Yes |
| 🟠 **Heads up** | Crashing: 25%+ down in about a minute · the dev sold · money left the pool · holders dropped 8%+ in about 12 minutes | All but holders |
| 💰 **Profit target** | 2×, 3×, 5×, 10×… what you paid, with how much to sell to get your money back | Yes |

- **There is no "buy now" or "buy the dip" label.** We built both, tested them, and they were no better than chance.
- **Up 60%+ in 10 minutes shows "don't chase it"**, the one price pattern that held up in the test.
- **These say what happened, not what comes next.** What is really known about each one is under [Do the alerts work?](#do-the-alerts-work)
- **Every alert is logged and marked** against the price 15 minutes, 1 hour, 6 hours and a day later, so you can see on the board whether they have been right.
- **How live:** the price is *asked for* every second. The free sources update it every few seconds to half a minute, and holders and the dev's coins about every 5 seconds. 
- **While you do something else:** once you press **💼 I bought this**, that coin is checked every 2 seconds even with the panel closed, as long as Chrome is open and the computer is awake. Its warnings stay on screen and a loud alarm plays for about 45 seconds. Turn it off or test it under ⚡ My coins. Coins you only watch are checked once a minute.
- **Current price on every coin, on every tab,** refreshed about every 2 seconds while you look. `$0.0(5)1337` means five zeros after the point: $0.000001337. Grey = no newer price than a minute ago.
- **Your entries stay in your browser.** Nothing is read from a wallet.

## 🔒 The ten locks

Every coin card shows ten ways its makers could take your money, and whether each one is **confirmed** shut. "Could not check" never counts as shut.

No new coins can be made · your wallet can't be frozen · the pool's money is burned or locked · no trap code or sales tax · a test sale works · the dev holds 2% or less · no wallet holds over 5% · top 10 wallets hold 25% or less · linked insider wallets hold 10% or less · it has lived 12+ hours.

**Locked liquidity is a must.** A coin is only listed if 80%+ of the money in **all** its pools is locked or burned (90%+ for Millionaire Gems), and a lock that ends within 30 days doesn't count. Before 3.6 the check trusted the pool with the most locked money: 11 of 66 coins read "locked" while a real part could be pulled out. KEKIUS's biggest pool, $38.9k, was fully open.

**Also kept off the list right now, whatever the score:** coins that are falling, coins that lost 15%+ of their holders, and coins with 1,000+ holders but almost no real buyers (one had 11,825 holders and 6 real buyers in a day). Coins 65%+ below their high go in a separate fold. If the earlier high isn't known yet, the row says so.

**Fully locked is not the same as unruggable.** Locks stop *theft*. Nothing can stop holders from all selling, and that is how most coins die, with every lock in place.

The card also says when **other coins use the same name** (on 25 December 2026 one had 12 namesakes: KEKIUS), when dextools is showing you a nearly empty side pool, and when the X link is only somebody's post.

## ⏳ Why young coins score so low

We looked up every coin with $15k+ market cap and 100+ holders again about 20 hours after first seeing it (24–25 December 2026):

| Age when seen | Coins | Lost 80%+ | Lost half or more | Higher |
|---|---|---|---|---|
| Under 3 hours | 206 | **95%** | 98% | **0%** |
| 3–12 hours | 8 | 25% | 50% | 12% |
| 12–24 hours | 15 | 7% | 13% | 53% |
| 1–7 days | 55 | 0% | 13% | 36% |

Under 3 hours, nothing we tried told the survivors apart: not holders, market cap, socials, how fast it graduated or the dev's record. So whatever a coin looks like, it is held to **15%** under 3 hours and **35%** under 12, and can't be a pick, a 💎 or an alert. It is followed, and moves up if it survives.

**Can an early dump be seen coming?** No. We recorded 1,600 new launches every 10 seconds on 25 December 2026. Of the 85 that reached $7k, 53 halved while we watched, and in 37 of those 53 (70%) the first price that showed a drop was already down by half or more: usually 77% down, within 10 seconds. Signs we tested, as the chance of halving within 2 minutes in two halves of the coins:

| Sign | First half | Second half |
|---|---|---|
| Any moment | 8% | 13% |
| Top 10 wallets sold 2%+ of supply | 22% | 9% |
| Dev sold 0.5%+ of supply | 20% | 0% |
| Holders falling | 6% | 24% |
| More sold than bought | 9% | 15% |
| Price already down 10%+ in 30 seconds | 21% | 18% |

Only the last points the same way clearly in both, and it is a drop that has already started. With 26 dumps this is a small test, but no sign was good enough to call a warning. The protection is not holding coins this young.

One day of data, and the middle rows are few coins. "Higher" means higher at one moment a day later, not a profit you could have taken.

## 🌱 Why Picks shows coins 12 hours to 3 days old first

Earlier is not better in the first hours, and later is often too late. Hourly prices of 90 coins that were still alive after 4+ days:

| Age | Already past its highest price | Rose 5×+ after this |
|---|---|---|
| 12 hours | 27% | 41% |
| 1 day | 38% | 33% |
| 3 days | 50% | 26% |
| 5 days | 62% | 20% |
| 7 days | 66% | 16% |

**Those are survivors only, so they are not your odds.** Every coin with $15k+ and 100+ holders seen on 24 December 2026, dead ones included, about 22 hours later:

| Age when seen | Coins | Higher | Doubled | Halved |
|---|---|---|---|---|
| Under 1 hour | 221 | 0 | 0 | 99% |
| 12 hours – 3 days | 39 | 14 | 1 (3.3×) | 7 |
| 3 – 7 days | 28 | 9 | 1 | 4 |

**A second day changed the picture.** Both days together, each coin looked up 7 to 30 hours later, dead ones included:

| Age when seen | Checks | Higher | Doubled | Halved |
|---|---|---|---|---|
| 12 hours – 3 days | 74 | 17 | 1 | 15 |
| **3 – 7 days, under $250k** | 50 | **26** | **5** | **4** |

So small coins of 3 to 7 days did *better* than the younger ones, and have their own section, not a fold. Then comes **⏳ next in line** (1 to 12 hours old, passing everything but age). "$1M would be 13×" is arithmetic, not a forecast.

**Earlier is cheaper, so why not buy at launch?** We followed 1,663 launches from their first seconds on 25 December 2026 and looked again about 8 hours later:

| Bought | Coins | $100 spread over all of them became | Higher |
|---|---|---|---|
| About 15 seconds old | 1,518 | **$0.70** | 3 |
| 1 minute old, 15+ holders | 92 | $4 | 2 |
| 5 minutes old, 30+ holders, $5k+ | 39 | $11 | 0 |

A coin nobody else holds any more is counted as $0. None of the signs we tried (X link, website, holders, dev's record, fair spread) picked out the survivors. And waiting costs little: 117 coins that did live cost about the same at 12 hours as after their first hour, and 47% of them had their cheapest hour of the first three days *after* 12 hours.

**A past crash didn't predict a bad result.** Of 41 coins already 65%+ below their high, 16 were higher later: about as many as the rest. They are kept apart because the early gains are gone, not because they do worse.

## 💰 Millionaire Gems

Where do big overnight rises come from? Hourly prices of 186 coins ($15k–$250k), and how often they reached 5× within the next 24 hours:

| 24h volume ÷ market cap | Reached 5× | Halved |
|---|---|---|
| Under 0.1 | 0.09% | 0% |
| 0.1–0.5 | 0.66% | 1% |
| 0.5–1.5 | 1.35% | 2% |
| Over 1.5 | **3.64%** | **10%** |

Younger was better too (12–24 hours: 6.5%, 1–3 weeks: 0.5%), and so was smaller ($15–60k: about 1.6%, $120–250k: 0.3%). Those three things are the rules of this tab. **But that table holds only coins that were still alive.**

**The real odds, dead coins included:** of 50 coins that fit the rules on 24–25 December 2026, 6 doubled at some point in the next day, **none reached 5×**, 10 had lost half or more, and $100 in each became $91 on average.

**Can $100 become $1M overnight?** Practically no. A sale is paid from the pool, and the pool grows only with the square root of the price. From a $10k pool, $100 needs a rise of roughly 50,000×. The tab shows what 10× and 100× would really pay. It also marks its own list 8 and 24 hours later, so you can see whether it works.

## 👥 Recycled names

Rugs often reuse a name. Coins 12+ hours old, about 20 hours apart:

| Name | Coins | Halved |
|---|---|---|
| **Shared with another recent coin** | 39 | **7 (18%)** |
| Used by no other coin in the sample | 268 | 8 (3%) |
| Looks like junk (digits, no vowels, very short) | 31 | 1 (3%) |
| Looks normal | 276 | 14 (5%) |

A namesake counts if it is under 7 days old and has 100+ holders. So recycled names go to the end of their section in Picks, carry a 👥 tag, and are kept off the overnight list. How a name *looks* made no difference, so it isn't judged. It's one day of data with few recycled names, so it doesn't change a score.

## 🌙 The overnight list

At the bottom of Picks: coins 7+ days old with $40k+ in the pool, 1,000+ holders, every lock confirmed, and not already falling. From the same test, about 20 hours apart:

| Coins | Number | Halved | Down 20%+ | Average |
|---|---|---|---|---|
| **7+ days old, pool $40k+** | 72 | **0** | 6% | **0.99×** |
| 7+ days old, smaller pool | 151 | 7 | 22% | 0.95× |
| 12 hours to 7 days old | 67 | 8 | 45% | 0.96× |

**They held. They did not make money on average.** One day of data, and the $40k line was chosen from it.

**😌 Calm first.** We then took hourly prices of 270 coins 7+ days old ($100k–5M cap), "bought" every one at 22:00 UTC on 49 nights and looked 24 hours later. Calm = up 7% or less that day, and 10% or less of its market cap traded.

| Fell 20% or more | 24 older nights | 25 newer nights |
|---|---|---|
| **Calm** | 6% of 520 | 4% of 1,064 |
| Busy | 17% of 320 | 15% of 893 |

**Nothing we tried found coins that grow overnight.** We looked at recent moves over 6 hours to 7 days, volume, swings, distance from the high, size and age. The best sign on the older nights (far below its high: +5.4%) made +0.4% on the newer ones, less than the fees. Only coins still alive at the end could be tested, so real results are somewhat worse.

**📓 The list marks itself.** Each coin it shows is looked up 8 and 24 hours later, and the result is shown above the list, dead coins included.

The extension can't sell for you while you sleep: set a stop-loss where you trade, knowing that in a fast crash it can fill far lower.

## How it works

1. **Watch everything.** New launches from every launchpad are read every 5 seconds and re-measured on a schedule. Dead ones are dropped. Young coins that took off while Chrome was closed are caught up on.
2. **Launch score 🌱** (what a coin has *shown* so far, held down until it is 12 hours old): community 25, fair launch 30, real momentum 30, conviction 15 (is it still gaining holders since first seen?).
3. **Full check** on the best few: who holds it, can the supply be printed or your wallet frozen, is there a hidden sell tax, can liquidity be pulled, is there a way out, the dev's record.
4. **King Grade 👑** (0–100%) after the full check. 80%+ needs a clean audit, every lock confirmed *and* real demand. 💎 marks those. Under 3 days old it can never be higher than the launch score, so a coin has one number everywhere.
5. **Staying Power 🏔** for coins 3+ days old: survival, community, distribution, liquidity, real demand, price resilience.
6. **Follow and warn.** Alerts for graduation, 2×/5×/10×, dev or whale build-up, dumping, and holders leaving.

**Always rejected:** live mint or freeze authority, wallet-seizing or sell-blocking token tricks, liquidity that can be pulled, a dev-opened pool under a day old with no proof its liquidity is locked, dev holding over 5%, one wallet over 8%, top 10 wallets over 38%, volume that is only bots, pump.fun Mayhem mode, coins already dead or dumping.

## Is it accurate?

- The data is checked against live services and against each other: see [DATA_SOURCES.md](DATA_SOURCES.md).
- The launch score was tested on real launches recorded on 24 December 2026: see **Backtest** below.
- The dashboard keeps its own **report card**: what every pick did after 1, 7 and 30 days, losers included. **If that number stays below 1×, the picks aren't working. Believe it over any score.**

### Holders, market cap and top 10, checked against the blockchain

12 live coins, 26 December 2026, every token account counted:

- **Holders:** within 1% on all 12. RugCheck's total was 3 to 5 times too high (it counts empty accounts), so it is no longer used.
- **Market cap:** equal to price × real supply on all 12.
- **Top 10 wallets:** the same on 10 of 12. One was 1 point off, one differed by 12 points and we couldn't settle why.
- **Liquidity** is shown for both sides of all pools. Jupiter counts one side for some coins and two for others.

### pump.fun and PumpSwap, checked against the blockchain

131 real coins, 24 December 2026, compared with their on-chain accounts:

- **Bonding curve:** progress is right to about 0.2 points (typical), including the many new curves priced in USDC, ZEC, WBTC or stock tokens instead of SOL.
- **Graduated:** 46 of 46 were recognised, and all 46 PumpSwap pools had their liquidity burned.
- **Mayhem mode:** 31 of 31 recognised.

### Do the alerts work?

Tested on 24 December 2026 on 189 coins with minute-by-minute prices and 278 launches with holder and buyer counts. Each alert was compared with ordinary moments: for price rules, moments of the same age and with the same recent swings. The pass mark was set before looking: at least 30 cases on 15 coins, and a difference bigger than chance (95%).

| Alert | What the test showed | Result |
|---|---|---|
| Pool empty | 31 of 31 coins stayed dead | **Kept** |
| Up 60%+ in 10 minutes (new launches) | 27% halved within 15 minutes, against 18% normally (110 cases) | **Kept** as "don't chase it" |
| Fast drop / heavy selling | New launches: 11% then halved against 9% normally (95 cases): chance. Older coins: more often went up | **Removed**, plain text |
| Down 50% from its high | 12% then halved, 12% normally (52 cases) | **Removed** |
| Dip holding | The price shape: no difference in 281 cases. The full rule: 26 cases, lower 10 minutes later in 62% | **Removed** |
| Entry / still growing | No real difference after 30 minutes (43 cases). A small lead at 10 minutes disappears once coins that vanished are counted | **Removed**, plain text |
| Crashing (25%+ in about a minute) | Not a forecast: it tells you within seconds what has already happened. See "fast drop" above | Kept as a fact, with alarm |
| Dev sold | 40% then halved, and so did 40% of coins whose dev still held (42 cases) | Kept as a fact, not an exit warning |
| Money leaving the pool, holders leaving | Too few cases to judge | Kept as facts |
| Your stop, trailing profit, target | Your own lines, not forecasts | Kept, labelled as your limits |

**About the stop at −35%:** an hour after it was hit, new launches were lower in 36% of cases, against 56% normally. Falling that far was more often followed by a small recovery than by a further fall. Treat it as "look at this coin", not "sell".

**What this can't tell you:** one day, mostly the first hours of a coin's life, nothing about holding for weeks. Older coins in the test are ones that survived.

### Backtest

This test used the launch score *before* the age limit. It still decides which young coins are listed first, but living for 30 minutes is a low bar: the same coins were checked a day later, and of those scoring 55%+ at minute 3, 89% had lost 80% or more. That is why the age limit exists.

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
