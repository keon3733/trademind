/**
 * The Trading Doctor's knowledge base: for each of the 15 tracked behaviors — what it is, why people do it,
 * why it costs money, what to do about it, and the research behind it.
 *
 * This is educational content, not financial advice. Statements about "why traders lose" are summarised from
 * the sources below; verify them yourself before quoting them publicly. Nothing here predicts any individual's results.
 */

export interface Source { id: string; title: string; url: string; note: string }

export const SOURCES: Record<string, Source> = {
  chague: {
    id: 'chague', title: 'Chague, De-Losso & Giovannetti — "Day Trading for a Living?"',
    url: 'https://papers.ssrn.com/sol3/papers.cfm?abstract_id=3423101',
    note: 'Followed Brazilian futures day traders: of those who persisted more than 300 days, 97% lost money and only about 1% earned more than the minimum wage.',
  },
  barber_odean: {
    id: 'barber_odean', title: 'Barber & Odean — "Trading Is Hazardous to Your Wealth" (Journal of Finance, 2000)',
    url: 'https://doi.org/10.1111/0022-1082.00226',
    note: 'The most active retail traders earned markedly lower net returns than the least active; trading costs and over-confidence are the main drivers.',
  },
  odean98: {
    id: 'odean98', title: 'Odean — "Are Investors Reluctant to Realize Their Losses?" (Journal of Finance, 1998)',
    url: 'https://doi.org/10.1111/0022-1082.00072',
    note: 'Documents the disposition effect: investors sell winners too soon and hold losers too long.',
  },
  shefrin: {
    id: 'shefrin', title: 'Shefrin & Statman — "The Disposition to Sell Winners Too Early and Ride Losers Too Long" (1985)',
    url: 'https://doi.org/10.1111/j.1540-6261.1985.tb05002.x',
    note: 'Original description of the disposition effect and its link to loss aversion.',
  },
  kuo_lin: {
    id: 'kuo_lin', title: 'Kuo & Lin — "Overconfident Individual Day Traders: Evidence from the Taiwan Futures Market" (2013)',
    url: 'https://doi.org/10.1016/j.jbankfin.2013.04.036',
    note: 'Journal of Banking & Finance, 2013. Individual Taiwan futures day traders lost money on average; fewer than 20% made a net profit, consistent with over-confidence.',
  },
  esma: {
    id: 'esma', title: 'ESMA / FCA summary of retail CFD measures (74–89% of retail accounts typically lose money)',
    url: 'https://cms.law/en/int/regulatory-news/esma-fca-measures-on-the-provision-of-contracts-for-differences-and-binary-options-to-retail-investors-in-the-eu',
    note: 'ESMA found that 74–89% of retail CFD accounts typically lose money. Brokers in Europe must publish their own figure — check your broker\'s current number.',
  },
  fca: {
    id: 'fca', title: 'UK FCA — permanent restrictions on retail CFDs',
    url: 'https://www.fca.org.uk/news/press-releases/fca-confirms-permanent-restrictions-sale-cfds-and-cfd-options-retail-consumers',
    note: 'The FCA\'s 12-month review found 76% of retail CFD customers lost money (reported at the time of its first proposals); the FCA later cited about 80%.',
  },
  kelly_risk: {
    id: 'kelly_risk', title: 'Position sizing convention: risk about 1–2% of the account per trade (a rule of thumb, no single source)',
    url: '',
    note: 'A widely used trading convention, not a law or a guarantee. Smaller fixed risk makes long losing streaks survivable.',
  },
  guenther: {
    id: 'guenther', title: 'Guenther & Lordan — "When the disposition effect proves to be rational" (Frontiers in Psychology, 2023)',
    url: 'https://doi.org/10.3389/fpsyg.2023.1091922',
    note: 'Professional traders showed the disposition effect in mean-reverting commodities, where it can be rational — which is why TradeMind phrases findings as possibilities.',
  },
};

export type BehaviorKey =
  | 'overtrading' | 'revenge' | 'oversize' | 'fomo' | 'stop_moved' | 'win_streak_overtrading' | 'strategy_hopping'
  | 'outside_session' | 'repeated_violations' | 'cut_winners' | 'held_losers' | 'correlated_exposure'
  | 'missing_journal' | 'averaging_down' | 'inverted_rr';

export interface Behavior {
  key: BehaviorKey;
  label: string;
  group: 'Impulse' | 'Risk' | 'Process' | 'Edge';
  /** One-sentence plain-language description. */
  what: string;
  /** Why people do it. */
  why: string;
  /** Why it costs money. */
  cost: string;
  prescriptions: [string, string, string];
  /** What to record so the Doctor can see it better next time. */
  track: string;
  /** Question asked in the intake questionnaire ("How often do you …"). */
  ask: string;
  /** Detection needs more than the trade file (the trader must say it). */
  selfReportOnly?: boolean;
  /** Rules that detect from a handful of events vs. one aggregate finding — tunes the likelihood curve. */
  aggregate?: boolean;
  sources: string[];
}

export const BEHAVIORS: Behavior[] = [
  {
    key: 'overtrading', label: 'Overtrading', group: 'Impulse',
    what: 'Taking more trades than your plan allows, often on days that are already going badly.',
    why: 'Action feels like progress, boredom and screen time create "setups", and every trade carries a small chance of a win — which is what keeps the habit going.',
    cost: 'Each trade pays spread and commission, and later trades in a long day are usually lower quality. In large retail datasets, the most active traders earn the least after costs.',
    prescriptions: [
      'Set a hard maximum number of trades per day and stop when you hit it — write it in your plan, then in TradeMind\'s settings.',
      'Define the 1–2 setups you trade. If a chart does not match the written criteria, it is not a trade.',
      'Track "trades per day vs. result" for four weeks; most people find their best days have fewer trades.',
    ],
    track: 'Number of trades per day and the setup name for every trade.',
    ask: 'take more trades in a day than you planned',
    sources: ['barber_odean', 'chague'],
  },
  {
    key: 'revenge', label: 'Revenge trading', group: 'Impulse',
    what: 'Jumping back in soon after a loss — often bigger — to win it back.',
    why: 'Losses hurt roughly twice as much as equivalent gains feel good, and the urge to "get even" is strongest in the minutes right after a loss. Research on professional traders finds that morning losses push people to take more risk in the afternoon.',
    cost: 'You trade with a stressed mind and no setup, usually at larger size. One loss becomes three, and a normal drawdown becomes a damaging one.',
    prescriptions: [
      'Cooling-off rule: after any loss, step away for a fixed time (15–30 minutes) before the next trade. Use TradeMind\'s session lock.',
      'Before a re-entry, answer in writing: "Is this a setup from my plan, or am I trying to get back to even?"',
      'After two losses in a row, stop for the session. The day is not a bill you must pay back today.',
    ],
    track: 'Time between a loss and the next entry, and the emotion you felt (self-reported).',
    ask: 'jump back into the market quickly after a loss to win the money back',
    sources: ['barber_odean', 'shefrin'],
  },
  {
    key: 'oversize', label: 'Oversizing after a loss', group: 'Risk',
    what: 'Increasing position size right after a loss to recover faster.',
    why: 'It feels logical: "If I double my size I get back to even with one win." It is the same urge as revenge trading, expressed in lot size.',
    cost: 'Bigger size on your worst-mood trade means the next loss is larger, and large drawdowns need disproportionately large gains to recover (a 50% loss needs a 100% gain).',
    prescriptions: [
      'Decide size before the session from a fixed % of your account. Never change it mid-session because of a result.',
      'If you want to size up, do it only after a defined streak of plan-following trades, not after a loss.',
      'Drop to half size after two consecutive losses until you have two plan-following trades.',
    ],
    track: 'Planned risk ($ or %) on every trade and the size of the trade before it.',
    ask: 'increase your position size after a losing trade',
    sources: ['kelly_risk', 'barber_odean'],
  },
  {
    key: 'fomo', label: 'FOMO / chasing entries', group: 'Impulse',
    what: 'Entering late because the market is moving and you are afraid of missing it.',
    why: 'Watching a move without being in it is uncomfortable; entering late feels like relief. Social media and winning screenshots make it stronger.',
    cost: 'You buy near the end of the move, so the stop has to be far or the risk-reward is poor, and the entry is often followed by a pullback.',
    prescriptions: [
      'Define your entry zone in advance. If price is past it, the trade is skipped — there is always another setup.',
      'Add "Chased?" to your checklist and answer honestly before every entry.',
      'Keep a "missed trades" note: most people find missed trades were far less certain than they looked afterwards.',
    ],
    track: 'Tag trades as FOMO when you notice it. This behavior cannot be reliably inferred from a trade file.',
    ask: 'enter a trade late because you were afraid of missing a move',
    selfReportOnly: true,
    sources: ['barber_odean'],
  },
  {
    key: 'stop_moved', label: 'Stop-loss widened or removed', group: 'Risk',
    what: 'Moving the stop further away, or deleting it, once the trade goes against you.',
    why: 'A stop turns a paper loss into a real one, and people dislike realising losses. "Give it room" is the usual reasoning.',
    cost: 'It converts a small, planned loss into an unplanned large one — the single most common route to a blown account.',
    prescriptions: [
      'Place the stop when you enter and only ever move it in the direction that reduces risk.',
      'If you cannot accept the stop distance, reduce the size — do not move the stop.',
      'Record every stop change in the trade note with the reason. If the reason is "hope", that is the finding.',
    ],
    track: 'Initial stop and final stop for every trade.',
    ask: 'move your stop-loss further away or remove it after a trade turns against you',
    sources: ['odean98', 'kelly_risk'],
  },
  {
    key: 'win_streak_overtrading', label: 'Overtrading after wins', group: 'Impulse',
    what: 'Taking more trades or more size after a winning streak.',
    why: 'Wins create over-confidence; recent success feels like proof of skill and makes the next trade feel safer than it is.',
    cost: 'Over-confident traders trade more and earn less. A streak of wins is often followed by one oversized loss that wipes it out.',
    prescriptions: [
      'Keep the same size and the same trade limit on good days. Write "no change after wins" into your plan.',
      'Consider a "profit lock": after reaching a daily target, stop or reduce to half size.',
      'Review winners with the same strictness as losers — did they follow the plan, or did you get lucky?',
    ],
    track: 'Whether each trade followed your plan (yes / no), regardless of outcome.',
    ask: 'trade more or bigger after a run of winning trades',
    sources: ['kuo_lin', 'barber_odean'],
  },
  {
    key: 'strategy_hopping', label: 'Strategy hopping', group: 'Process',
    what: 'Switching strategies or setups frequently, before any one has enough trades to judge.',
    why: 'A losing streak is read as "this strategy is broken" when it may just be normal variance. A 50% win-rate system produces a 7-trade losing streak in about 100 trades.',
    cost: 'You never gather a sample large enough to know whether anything works, and you pay the learning cost of every new method.',
    prescriptions: [
      'Commit to one setup for a fixed sample (for example 50 trades) before judging it.',
      'Separate "testing" from "trading": test new ideas on a demo account or at minimum size.',
      'Judge a strategy by expectancy over the sample, not by the last five trades.',
    ],
    track: 'Strategy and setup name on every trade.',
    ask: 'switch strategies after a few losses',
    sources: ['chague'],
  },
  {
    key: 'outside_session', label: 'Trading outside planned sessions', group: 'Process',
    what: 'Taking trades at times your plan says you should not trade.',
    why: 'Fatigue, boredom, or the wish to make up for the day. Late-night trades are often impulse trades.',
    cost: 'Liquidity, spreads, and your own concentration are worse outside your best window — and the plan was written for a reason.',
    prescriptions: [
      'Set the session times you trade in your plan and close the platform outside them.',
      'Compare your results by session in the Performance page and drop the weakest one.',
      'If you are tempted to trade off-hours, write down why before the trade, not after.',
    ],
    track: 'Session for each trade (TradeMind fills this from the open time).',
    ask: 'trade outside the sessions you meant to trade in',
    sources: [],
  },
  {
    key: 'repeated_violations', label: 'Repeated rule violations', group: 'Process',
    what: 'Marking several trades as breaking your own plan.',
    why: 'Plans written in calm conditions are hard to follow in stressful ones. A plan that is too long or too strict is usually broken first.',
    cost: 'Every violation is a trade with no tested edge. The result is not your strategy\'s result — it is a different, untested strategy.',
    prescriptions: [
      'Cut the plan to 3–5 rules you can follow every time, and track only those.',
      'Use the pre-trade checkpoint before each entry; do not skip it on "obvious" trades.',
      'Review the violation list weekly: the most frequent one is your next project.',
    ],
    track: 'Answer "Did you follow your plan?" on every trade.',
    ask: 'break your own trading rules',
    aggregate: true,
    sources: ['barber_odean'],
  },
  {
    key: 'cut_winners', label: 'Cutting winners early', group: 'Edge',
    what: 'Closing winning trades well before the target, while letting losers run.',
    why: 'The disposition effect: people lock in gains quickly because they fear giving them back.',
    cost: 'It shrinks the average win and, together with held losers, produces the small-wins/big-losses pattern that makes a good win rate unprofitable. Note: in some markets holding is rational, so this is a possibility, not a verdict.',
    prescriptions: [
      'Pre-define your target or trailing rule before entry and write it in the trade.',
      'Take partial profit at a fixed level and manage the rest by a rule, not by feel.',
      'Compare what you took with what price did afterwards (the "left on the table" check) for 20 trades before changing anything.',
    ],
    track: 'Planned target and the actual exit for every trade.',
    ask: 'close winning trades early, before your target',
    aggregate: true,
    sources: ['shefrin', 'odean98', 'guenther'],
  },
  {
    key: 'held_losers', label: 'Holding losers beyond plan', group: 'Risk',
    what: 'Letting losses grow larger than the risk you planned.',
    why: 'Hope, and unwillingness to accept being wrong ("it will come back").',
    cost: 'A few oversized losses cancel many small wins — the average loss becomes larger than the average win.',
    prescriptions: [
      'Use a hard stop on every trade; exit at the planned invalidation level.',
      'Measure results in R (multiples of planned risk). A loss over −1.25R is a process error to review.',
      'Reduce size until the stop distance feels acceptable.',
    ],
    track: 'Planned risk amount, so every result can be expressed in R.',
    ask: 'let a losing trade run past the loss you planned',
    aggregate: true,
    sources: ['odean98', 'shefrin'],
  },
  {
    key: 'correlated_exposure', label: 'Correlated exposure', group: 'Risk',
    what: 'Holding several trades that are really the same bet (for example, long EURUSD, long GBPUSD and short USDJPY — all short USD).',
    why: 'Each trade looks different on the chart, so the combined risk is not obvious.',
    cost: 'One USD move hits every position at once, so your real risk is a multiple of what you planned.',
    prescriptions: [
      'Count positions by currency, not by pair: three trades short USD is one trade at three times the size.',
      'Cap the number of simultaneous positions per currency in your plan.',
      'If you want several, reduce each so the total risk matches one planned trade.',
    ],
    track: 'Open positions at the time of each entry (TradeMind calculates this).',
    ask: 'hold several open trades that are really the same bet on one currency',
    sources: ['kelly_risk'],
  },
  {
    key: 'missing_journal', label: 'Incomplete journaling', group: 'Process',
    what: 'Missing strategy, plan check, or notes on a large share of trades.',
    why: 'Journaling feels like admin, and skipping is easiest after a loss — exactly when it is most useful.',
    cost: 'Without notes there is no way to find patterns, so the same mistakes repeat. It also makes this Doctor less accurate.',
    prescriptions: [
      'Spend two minutes right after each close: setup, plan followed (yes/no), one sentence of notes.',
      'Use the trade notebook to write the thesis before entry — a short note beats a long one never written.',
      'Do a ten-minute weekly review of your three worst and three best trades.',
    ],
    track: 'Strategy, plan-followed, and notes on every trade.',
    ask: 'skip writing down your trades',
    aggregate: true,
    sources: [],
  },
  {
    key: 'averaging_down', label: 'Averaging down into losers', group: 'Risk',
    what: 'Adding to a position that is already losing, at a worse price than your first entry.',
    why: 'It lowers the average price, so the position "only needs a smaller bounce" — which feels like a smart fix and is really a refusal to take the loss.',
    cost: 'You are increasing exposure to the trade that is currently proving you wrong. If the move continues, the loss grows faster than planned.',
    prescriptions: [
      'Treat the stop as the end of the trade. A new idea gets a new entry with its own stop, after the old trade is closed.',
      'Add only to winners, and only if your plan defines it and the total risk stays within your limit.',
      'Write the maximum total size for any position into your plan, including adds.',
    ],
    track: 'Link adds to the original position (use Position ID in the import) and the planned total risk.',
    ask: 'add to a losing trade instead of taking the loss',
    sources: ['kelly_risk', 'odean98'],
  },
  {
    key: 'inverted_rr', label: 'Small wins, big losses', group: 'Edge',
    what: 'A decent win rate, but your average loss is much larger than your average win.',
    why: 'The result of cutting winners early and holding losers — each feels reasonable alone, together they invert the maths.',
    cost: 'If you win 70% of trades with a $20 average win and a $60 average loss, you lose money (0.7×20 − 0.3×60 = −$4 per trade). A high win rate hides it.',
    prescriptions: [
      'Compute your break-even win rate: average loss ÷ (average win + average loss). Compare it to your actual win rate.',
      'Aim for winners of at least ~1.5× the planned risk (a rule of thumb), or accept you must win much more often.',
      'Fix the two causes separately: hard stop (to cap losses) and a written exit rule (to let winners reach target).',
    ],
    track: 'Planned risk and planned target on every trade, to see reward-to-risk before you enter.',
    ask: 'win most of your trades but still lose money overall',
    aggregate: true,
    sources: ['shefrin', 'chague'],
  },
];

export const BEHAVIOR_BY_KEY: Record<string, Behavior> = Object.fromEntries(BEHAVIORS.map((b) => [b.key, b]));

/** The "why traders lose" headline facts shown on the Doctor page. */
export const WHY_PEOPLE_LOSE: { title: string; body: string; sources: string[] }[] = [
  { title: 'Most retail accounts lose', body: 'Regulators require brokers to publish how many retail CFD/forex accounts lose money; the published figures are typically between about 70% and 89%.', sources: ['esma', 'fca'] },
  { title: 'Persistence does not fix it', body: 'In a study of Brazilian day traders who kept going for 300+ days, 97% still lost money, and there was no sign of learning over time.', sources: ['chague'] },
  { title: 'Costs plus activity', body: 'Spreads and commissions are paid on every trade, so more trades means a higher hurdle. The most active traders do worst after costs.', sources: ['barber_odean'] },
  { title: 'Psychology pushes the same direction', body: 'Loss aversion makes people cut winners and hold losers (the disposition effect), and recent losses push people to take more risk to get even.', sources: ['shefrin', 'odean98'] },
  { title: 'Risk management decides survival', body: 'Over-leverage, no stops, oversizing, averaging down, and ignoring correlation turn normal losing streaks into account-ending ones.', sources: ['kelly_risk'] },
];
