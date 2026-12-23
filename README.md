# Poker Trainer

A static web app for memorizing Texas Hold'em starting hands (6 players, before the flop).

You get two cards and a situation at the table, then choose fold, check, call or raise.

## How it picks hands

- 169 hands × 5 situations: first to act, all folded to the middle or small blind, all folded to the dealer, someone called, someone raised.
- Every hand has the weight `1 / (1 + e^(correct − incorrect))`: mistakes come back often, known hands fade out.
- While unseen hands remain, they are mixed with the ones answered wrong.

The chart is a simplified beginner strategy, not a solver output.

A Monte Carlo simulation compares it with four published charts: [simulation/RESULTS.md](simulation/RESULTS.md).

## Progress

Profiles are created by nickname and stored in the browser's Local Storage. A copyable code moves a profile to another device.

## Development

```bash
npm start   # http://localhost:8080
npm test
```

No build step or dependencies. Hosted on GitHub Pages from the `master` branch.

Fonts: [Fira Sans](https://github.com/mozilla/Fira), SIL Open Font License 1.1.
