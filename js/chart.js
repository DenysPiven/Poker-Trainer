export const RANKS = "AKQJT98765432";

const GREEN_OFFSUIT = new Set(["AKo", "AQo", "AJo", "KQo"]);

/** P = green, G = blue, Y = yellow, F = gray. Every color is a short rule that can be memorized in words. */
function colorOf({ name, high, low, kind }) {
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

export const SITUATIONS = ["early", "middle", "dealer", "raised", "bigBlind"];

const RERAISE = new Set(["AA", "KK", "QQ", "AKs", "AKo"]);
const CALL_RAISE = new Set(["JJ", "TT", "AQs", "AQo"]);

export const HANDS = [...RANKS].flatMap((_, row) =>
  [...RANKS].map((_, col) => {
    const high = RANKS[Math.min(row, col)];
    const low = RANKS[Math.max(row, col)];
    const kind = row === col ? "pair" : row < col ? "suited" : "offsuit";
    const suffix = { pair: "", suited: "s", offsuit: "o" }[kind];
    const hand = { name: high + low + suffix, high, low, kind };
    return { ...hand, color: colorOf(hand) };
  }),
);

export const HAND_BY_NAME = new Map(HANDS.map((hand) => [hand.name, hand]));

/** Returns the right action and the key of its explanation. */
export function solve(hand, situation) {
  const { name, color, kind } = hand;
  if (situation === "raised") {
    if (RERAISE.has(name)) return { action: "raise", reason: "raisedReraise" };
    if (CALL_RAISE.has(name)) return { action: "call", reason: "raisedCall" };
    if (kind === "pair") return { action: "call", reason: "raisedPair" };
    return { action: "fold", reason: "raisedFold" };
  }
  if (situation === "bigBlind") {
    return color === "P"
      ? { action: "raise", reason: "blindRaise" }
      : { action: "check", reason: "blindCheck" };
  }
  if (color === "P") return { action: "raise", reason: "green" };
  if (color === "F") return { action: "fold", reason: "gray" };
  if (color === "Y") {
    return situation === "dealer"
      ? { action: "raise", reason: "yellowDealer" }
      : { action: "fold", reason: "yellowFold" };
  }
  return situation === "early"
    ? { action: "fold", reason: "blueFold" }
    : { action: "raise", reason: "blueRaise" };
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
