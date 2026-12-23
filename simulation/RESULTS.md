# Which opening chart earns the most?

Six computer players learn no-limit hold'em by playing themselves (Monte Carlo CFR, 8 million deals per run).
Then every starting hand is dealt 60,000 times per run in each spot, and the charts are scored on those values.

| Chart | First, learned | Dealer, learned | First, friends | Dealer, friends | Average |
|---|---|---|---|---|---|
| This trainer | 98% | 95% | 78% | 96% | 92% |
| [PokerSkill](https://www.pokerskill.com/charts/preflop/) | 86% | 92% | 86% | 96% | 90% |
| [CardPlayer, standard](https://www.cardplayer.com/online-poker/starting-hands-in-texas-holdem) | 93% | 97% | 73% | 82% | 86% |
| [PokerStrategy](https://www.pokerstrategy.com/strategy/bss/no-limit-6-max-preflop-ranges/) | 89% | 59% | 79% | 94% | 80% |
| This trainer, first version | 98% | 55% | 76% | 91% | 80% |
| [PokerNews, first seat only](https://www.pokernews.com/strategy/strategy-using-big-data-to-find-profitable-opening-ranges-16606.htm) | 91% | | 65% | | |

100% is a chart that raises exactly the hands that made a profit in the simulation.
"Learned" players found their own strategy; "friends" call a raise with any pair and about half of all hands.

## Limits

- The game is simplified: no limping, fixed bet sizes, only one caller, hands grouped by strength after the flop. Differences of a few percent mean nothing.
- Profit is measured against these particular players. Real opponents are different.
- Middle seats, the big blind without a raise and re-raise sizes were not compared with the sources.

Run it again with `python3 simulation/compare.py` (needs a C compiler and Node.js, takes several minutes).

# Details

## Opponents who learned the game

Learned raising frequency, first seat to small blind: 16%, 18%, 22%, 33%, 42%

### Acting first

| Chart | Hands raised | Profit, BB per 100 deals | Share of the best possible | Same decision as the simulation |
|---|---|---|---|---|
| This trainer, first version | 10% | 16.7 ± 0.3 | 98% | 95% |
| This trainer | 10% | 16.6 ± 0.3 | 98% | 95% |
| CardPlayer | 10% | 15.8 ± 0.3 | 93% | 92% |
| PokerNews | 7% | 15.5 ± 0.3 | 91% | 91% |
| PokerStrategy | 13% | 15.1 ± 0.4 | 89% | 92% |
| PokerSkill | 16% | 14.7 ± 0.4 | 86% | 91% |

Simulation itself would raise 14% of hands.

Raised here but losing: none

Folded here but winning: A8s +0.25, A9s +0.23, KJo +0.12

### Dealer

| Chart | Hands raised | Profit, BB per 100 deals | Share of the best possible | Same decision as the simulation |
|---|---|---|---|---|
| CardPlayer | 23% | 29.8 ± 0.5 | 97% | 91% |
| This trainer | 38% | 29.2 ± 0.5 | 95% | 92% |
| PokerSkill | 42% | 28.1 ± 0.5 | 92% | 87% |
| PokerStrategy | 62% | 18.1 ± 0.7 | 59% | 69% |
| This trainer, first version | 57% | 16.7 ± 0.7 | 55% | 75% |

Simulation itself would raise 32% of hands.

Raised here but losing: 76s -0.14, 87s -0.15, A3o -0.17, 65s -0.20, Q4s -0.20, 54s -0.39, A2o -0.46, Q5s -0.49, Q2s -0.50

Folded here but winning: T8s +0.19, J8s +0.18

### Dealer facing a raise (fold = 0)

| Hand | Call | Raise again |
|---|---|---|
| AA | +11.79 | +22.22 |
| KK | +7.73 | +13.70 |
| QQ | +5.15 | +7.67 |
| JJ | +3.31 | +3.65 |
| TT | +1.88 | +0.23 |
| 99 | +0.99 | -0.32 |
| 88 | +0.61 | -1.21 |
| 77 | +0.35 | -1.46 |
| 66 | +0.41 | -1.29 |
| 55 | +0.17 | -1.43 |
| 44 | +0.33 | -1.29 |
| 33 | +0.37 | -2.16 |
| 22 | +0.39 | -1.20 |
| AKs | +3.94 | +6.29 |
| AKo | +3.14 | +5.47 |
| AQs | +2.89 | +3.40 |
| AQo | +2.01 | +2.14 |
| AJs | +2.09 | +1.57 |
| AJo | +1.06 | +0.55 |
| KQs | +1.59 | +0.86 |
| KQo | +0.70 | +0.34 |
| A5s | +0.26 | -1.11 |

## Friends who call too much

Learned raising frequency, first seat to small blind: 26%, 30%, 33%, 48%, 56%

### Acting first

| Chart | Hands raised | Profit, BB per 100 deals | Share of the best possible | Same decision as the simulation |
|---|---|---|---|---|
| PokerSkill | 16% | 25.8 ± 0.4 | 86% | 90% |
| PokerStrategy | 13% | 23.8 ± 0.4 | 79% | 86% |
| This trainer | 10% | 23.4 ± 0.4 | 78% | 86% |
| This trainer, first version | 10% | 23.1 ± 0.4 | 76% | 85% |
| CardPlayer | 10% | 22.0 ± 0.4 | 73% | 85% |
| PokerNews | 7% | 19.6 ± 0.3 | 65% | 83% |

Simulation itself would raise 25% of hands.

Raised here but losing: none

Folded here but winning: A9s +1.17, ATo +0.95, KJo +0.91, A8s +0.85, KTo +0.58, K9s +0.57, A6s +0.54, QJo +0.53, J9s +0.51, A7s +0.48, 66 +0.48, A4s +0.47, A3s +0.45, A9o +0.44, Q9s +0.42, A5s +0.42, 55 +0.38, 44 +0.37, QTo +0.34, JTo +0.33, T9s +0.31, A2s +0.28, 33 +0.27, K8s +0.25, A8o +0.21, 22 +0.20, K7s +0.18

### Dealer

| Chart | Hands raised | Profit, BB per 100 deals | Share of the best possible | Same decision as the simulation |
|---|---|---|---|---|
| PokerSkill | 42% | 47.8 ± 0.6 | 96% | 91% |
| This trainer | 38% | 47.7 ± 0.6 | 96% | 89% |
| PokerStrategy | 62% | 46.7 ± 0.7 | 94% | 86% |
| This trainer, first version | 57% | 45.5 ± 0.7 | 91% | 85% |
| CardPlayer | 23% | 40.9 ± 0.5 | 82% | 74% |

Simulation itself would raise 49% of hands.

Raised here but losing: none

Folded here but winning: J8s +0.64, T8s +0.63, T7s +0.41, J7s +0.32, K8o +0.28, T6s +0.27, J6s +0.26, K7o +0.24, 97s +0.24, T8o +0.21, 86s +0.21, 96s +0.19, J4s +0.18, J8o +0.15, Q8o +0.13

Largest standard error: 0.148
