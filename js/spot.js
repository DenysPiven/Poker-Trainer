// Clockwise order around the table, starting from the dealer.
export const SEATS = ["BTN", "SB", "BB", "UTG", "MP", "CO"];
const ACTING_ORDER = ["UTG", "MP", "CO", "BTN", "SB", "BB"];
const SUITS = ["♠", "♥", "♦", "♣"];
const BLINDS = { SB: 1, BB: 2 };
const RAISE_TO = 6;
const CALL_CHANCE = 0.5;

const pick = (list) => list[Math.floor(Math.random() * list.length)];

const HERO_SEATS = {
  early: ["UTG"],
  middle: ["MP", "CO", "SB"],
  dealer: ["BTN"],
  called: ["MP", "CO", "BTN", "SB"],
  raised: ["MP", "CO", "BTN", "SB", "BB"],
  bigBlind: ["BB"],
};

const BIG_BLIND_CHANCE = 0.25;

/** After calls only, the player sometimes sits on the big blind, where checking is free. */
export function pickSeating(situation) {
  return situation === "called" && Math.random() < BIG_BLIND_CHANCE ? "bigBlind" : situation;
}

/** Builds a table around the hero; the returned seats start at the hero and go clockwise. */
export function dealSpot(situation) {
  const hero = pick(HERO_SEATS[situation]);
  const before = ACTING_ORDER.slice(0, ACTING_ORDER.indexOf(hero));
  const raiser = situation === "raised" ? pick(before) : null;
  const callers = new Set();
  if (situation === "called" || situation === "bigBlind") {
    callers.add(pick(before));
    for (const seat of before) if (Math.random() < CALL_CHANCE) callers.add(seat);
  }
  const heroIndex = SEATS.indexOf(hero);

  const seats = SEATS.map((_, offset) => {
    const seat = SEATS[(heroIndex + offset) % SEATS.length];
    const blind = BLINDS[seat] ?? 0;
    if (seat === hero) return { seat, move: "hero", bet: blind };
    if (seat === raiser) return { seat, move: "raise", bet: RAISE_TO };
    if (callers.has(seat)) return { seat, move: "call", bet: BLINDS.BB };
    if (before.includes(seat)) return { seat, move: "fold", bet: blind };
    return { seat, move: "wait", bet: blind };
  });

  const toCall = Math.max(...seats.map(({ bet }) => bet)) - seats[0].bet;
  return { seats, toCall };
}

export function dealCards({ high, low, kind }) {
  const first = pick(SUITS);
  const second = kind === "suited" ? first : pick(SUITS.filter((suit) => suit !== first));
  const cards = [{ rank: high, suit: first }, { rank: low, suit: second }];
  return Math.random() < 0.5 ? cards : cards.reverse();
}
