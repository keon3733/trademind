# Why most retail traders lose — and how TradeMind's Trading Doctor uses the research

This page backs the "Trading Doctor" with sources. It is **educational, not financial advice**. Nothing here predicts any individual's results. Check the sources yourself before quoting any number publicly.

## The headline facts

| Claim | Source |
|---|---|
| European regulators found that **74–89%** of retail CFD accounts typically lose money, and brokers must publish their own figure. | ESMA/FCA summary: https://cms.law/en/int/regulatory-news/esma-fca-measures-on-the-provision-of-contracts-for-differences-and-binary-options-to-retail-investors-in-the-eu |
| The UK FCA's 12-month review found **76%** of retail CFD customers lost money. It later cited about 80%. | https://www.fca.org.uk/news/press-releases/fca-confirms-permanent-restrictions-sale-cfds-and-cfd-options-retail-consumers |
| Of Brazilian futures day traders who persisted for **300+ days, 97% lost money**; only about 1% earned more than the minimum wage; no evidence of learning. | Chague, De-Losso & Giovannetti, "Day Trading for a Living?" — https://papers.ssrn.com/sol3/papers.cfm?abstract_id=3423101 |
| Individual Taiwan futures day traders lost money on average; fewer than 20% made a net profit, consistent with over-confidence. | Kuo & Lin (2013), *Journal of Banking & Finance* — https://doi.org/10.1016/j.jbankfin.2013.04.036 |
| The most active retail investors earned markedly lower net returns than the least active. | Barber & Odean (2000), "Trading Is Hazardous to Your Wealth" — https://doi.org/10.1111/0022-1082.00226 |
| Investors sell winners too soon and hold losers too long (the **disposition effect**). | Odean (1998) https://doi.org/10.1111/0022-1082.00072 · Shefrin & Statman (1985) https://doi.org/10.1111/j.1540-6261.1985.tb05002.x |
| The disposition effect can be *rational* in mean-reverting markets (e.g. commodities), so holding a loser is not always an error. | Guenther & Lordan (2023) — https://doi.org/10.3389/fpsyg.2023.1091922 |

Rules of thumb used in the Doctor that are **conventions, not research findings**: risking about 1–2% of the account per trade; a reward-to-risk of about 1.5 or more for trend/swing styles; a 50% win-rate system showing a ~7-trade losing streak in 100 trades; a 50% loss needing a 100% gain to recover.

## The 15 behaviors

| # | Behavior | Group | Detected from records? |
|---|---|---|---|
| 1 | Overtrading | Impulse | Yes |
| 2 | Revenge trading | Impulse | Yes (and self-report) |
| 3 | Oversizing after a loss | Risk | Yes |
| 4 | FOMO / chasing entries | Impulse | **Self-report only** |
| 5 | Stop-loss widened or removed | Risk | Yes (needs stop data) |
| 6 | Overtrading after wins | Impulse | Yes |
| 7 | Strategy hopping | Process | Yes |
| 8 | Trading outside planned sessions | Process | Yes |
| 9 | Repeated rule violations | Process | Yes (needs "followed plan" answers) |
| 10 | Cutting winners early | Edge | Yes (needs targets) |
| 11 | Holding losers beyond plan | Risk | Yes (needs planned risk) |
| 12 | Correlated exposure | Risk | Yes |
| 13 | Incomplete journaling | Process | Yes |
| 14 | **Averaging down into losers** (new) | Risk | Yes: an overlapping position on the same instrument and direction, added at a worse price |
| 15 | **Small wins, big losses** (new) | Edge | Yes: needs 15+ trades; average loss > 1.5× average win with a win rate above 40% |

## How the 0–100 score works

It is an **evidence-strength index**, not a statistical probability.

```
detected   = 100 × (1 − exp(−points / scale)) × min(1, trades / 20)
points     = sum of alert weights (low 1, medium 2, high 3); alerts older than 30 days count half
scale      = 5 for event-style rules, 1.5 for single aggregate findings
selfReport = Never 0 · Sometimes 35 · Often 65 · Always 85
score      = 100 × (1 − (1 − detected/100) × (1 − 0.6 × selfReport/100))
```

Bands: **70+ Likely · 40–69 Possible · 15–39 Mild signals · under 15 Not detected.**
A single "Always" answer with no records gives 51 ("Possible"), never "Likely": one self-report cannot make a diagnosis. Small samples are scaled down (under 20 trades). The overall **health score** is `100 − 0.6 × (average of the top five behavior scores) − vitals penalties`, shown only when there are at least 10 trades or some answers.

## What the Doctor will not do

- It gives no trade signals, no predictions and no advice on what to buy or sell.
- It does not infer emotions from profit and loss. Emotions come only from what the trader reports.
- It never says a trader *will* lose money. It says which behaviors the records and answers point to, how strongly, and what habits help.
