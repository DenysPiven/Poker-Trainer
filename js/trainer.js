import { HANDS } from "./chart.js";

const RECENT_LIMIT = 4;
const NEW_ITEM_PRESSURE = 2;
const TRIVIAL_NEW_WEIGHT = 0.3;

export const itemKey = (handName, situation) => `${handName}:${situation}`;

/** Sigmoid of (mistakes - correct answers): the better a hand is known, the rarer it appears. */
export function weight([correct, incorrect] = [0, 0]) {
  return 1 / (1 + Math.exp(correct - incorrect));
}

export const isLearned = (stat) => Boolean(stat) && stat[0] > stat[1];

export function buildItems(situations) {
  return situations.flatMap((situation) =>
    HANDS.map((hand) => ({ key: itemKey(hand.name, situation), hand, situation })),
  );
}

function weightedPick(items, getWeight, random) {
  let left = random() * items.reduce((sum, item) => sum + getWeight(item), 0);
  for (const item of items) {
    left -= getWeight(item);
    if (left <= 0) return item;
  }
  return items.at(-1);
}

/**
 * While unseen hands remain, mixes them with hands answered wrong, so mistakes
 * come back soon. Once everything was seen, picks from all hands by weight.
 */
export function pickItem(items, stats, recent = [], random = Math.random) {
  const lately = new Set(recent.slice(-RECENT_LIMIT));
  const pool = items.filter((item) => !lately.has(item.key));
  const byStats = (item) => weight(stats[item.key]);
  const unseen = pool.filter((item) => !stats[item.key]);
  if (!unseen.length) return weightedPick(pool, byStats, random);

  const weak = pool.filter((item) => stats[item.key] && !isLearned(stats[item.key]));
  const pressure = weak.reduce((sum, item) => sum + byStats(item), 0);
  if (random() < pressure / (pressure + NEW_ITEM_PRESSURE)) {
    return weightedPick(weak, byStats, random);
  }
  // Obvious folds are introduced later than hands that need a decision.
  return weightedPick(unseen, (item) => (item.hand.color === "F" ? TRIVIAL_NEW_WEIGHT : 1), random);
}
