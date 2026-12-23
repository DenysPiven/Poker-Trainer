export const RANKS = "AKQJT98765432";

const GREEN_OFFSUIT = new Set(["AKo", "AQo", "AJo", "KQo"]);

/** P = raise from any seat, G = raise unless first, Y = raise only as the dealer, F = fold. Each tier is a short rule in words. */
function tierOf({ name, high, low, kind }) {
  const highIndex = RANKS.indexOf(high);
  const lowIndex = RANKS.indexOf(low);
  const atLeast = (rank) => lowIndex <= RANKS.indexOf(rank);
  const suited = kind === "suited";
  if (kind === "pair") return atLeast("7") ? "P" : "Y";
  if ((suited && atLeast("T")) || GREEN_OFFSUIT.has(name)) return "P";
  if (atLeast("T")) return "G";
  if (suited && (high === "A" || (lowIndex - highIndex === 1 && atLeast("4")))) return "G";
  if (high === "A" || atLeast("9") || (suited && "KQ".includes(high))) return "Y";
  return "F";
}

export const SITUATIONS = ["early", "middle", "dealer", "called", "raised"];

/** The big blind is not learned separately: it is "called" with a free check instead of a call or a fold. */
export const learnedAs = (situation) => (situation === "bigBlind" ? "called" : situation);

const RERAISE = new Set(["AA", "KK", "QQ", "AKs", "AKo"]);
const CALL_RAISE = new Set(["JJ", "TT", "AQs", "AQo"]);

export const HANDS = [...RANKS].flatMap((_, row) =>
  [...RANKS].map((_, col) => {
    const high = RANKS[Math.min(row, col)];
    const low = RANKS[Math.max(row, col)];
    const kind = row === col ? "pair" : row < col ? "suited" : "offsuit";
    const suffix = { pair: "", suited: "s", offsuit: "o" }[kind];
    const hand = { name: high + low + suffix, high, low, kind };
    return { ...hand, tier: tierOf(hand) };
  }),
);

export const HAND_BY_NAME = new Map(HANDS.map((hand) => [hand.name, hand]));

/** Returns the right action and the key of its explanation. */
export function solve(hand, situation) {
  const { name, tier, kind } = hand;
  if (situation === "raised") {
    if (RERAISE.has(name)) return { action: "raise", reason: "raisedReraise" };
    if (CALL_RAISE.has(name)) return { action: "call", reason: "raisedCall" };
    if (kind === "pair") return { action: "call", reason: "raisedPair" };
    return { action: "fold", reason: "raisedFold" };
  }
  if (situation === "called") {
    if (tier === "P") return { action: "raise", reason: "calledRaise" };
    if (kind === "pair") return { action: "call", reason: "calledPair" };
    return tier === "G" ? { action: "call", reason: "calledCall" } : { action: "fold", reason: "calledFold" };
  }
  if (situation === "bigBlind") {
    return tier === "P"
      ? { action: "raise", reason: "blindRaise" }
      : { action: "check", reason: "blindCheck" };
  }
  if (tier === "P") return { action: "raise", reason: "strong" };
  if (tier === "F") return { action: "fold", reason: "weak" };
  if (tier === "Y") {
    return situation === "dealer"
      ? { action: "raise", reason: "dealerRaise" }
      : { action: "fold", reason: "dealerFold" };
  }
  return situation === "early"
    ? { action: "fold", reason: "goodFold" }
    : { action: "raise", reason: "goodRaise" };
}

/** Check is only possible when there is nothing to pay; call only when there is. */
export function availableActions(situation) {
  return situation === "bigBlind" ? ["fold", "check", "raise"] : ["fold", "call", "raise"];
}

/** Returns the hand next to the given one in the 13 × 13 chart; stays put at the edges, starts from AA. */
export function neighborHand(hand, dx, dy) {
  if (!hand) return HANDS[0];
  const index = HANDS.indexOf(hand);
  const column = (index % 13) + dx;
  const row = Math.floor(index / 13) + dy;
  return column < 0 || column > 12 || row < 0 || row > 12 ? hand : HANDS[row * 13 + column];
}

export const SEATS = ["first", "middle", "dealer", "smallBlind", "bigBlind"];

/** What can happen before a seat acts. The first player acts before everyone; if all fold, the big blind has won. */
export function eventsBefore(seat) {
  if (seat === "first") return ["nobody"];
  return seat === "bigBlind" ? ["called", "raised"] : ["folded", "called", "raised"];
}

/** The chart for a seat and an event. The seat only matters while everyone folds, and for the free check. */
export function situationFor(seat, event) {
  if (seat === "first") return "early";
  if (event === "raised") return "raised";
  if (event === "called") return seat === "bigBlind" ? "bigBlind" : "called";
  return seat === "dealer" ? "dealer" : "middle";
}
