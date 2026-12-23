// Clockwise order around the table, starting from the dealer.
export const SEATS = ["BTN", "SB", "BB", "UTG", "MP", "CO"];
const ACTING_ORDER = ["UTG", "MP", "CO", "BTN", "SB", "BB"];
const SUITS = ["♠", "♥", "♦", "♣"];
const BLINDS = { SB: 1, BB: 2 };
const RAISE_TO = 6;

const pick = (list) => list[Math.floor(Math.random() * list.length)];

const HERO_SEATS = {
  early: ["UTG"],
  middle: ["MP", "CO"],
  dealer: ["BTN"],
  raised: ["MP", "CO", "BTN", "SB", "BB"],
  bigBlind: ["BB"],
};

/** Builds a table around the hero; the returned seats start at the hero and go clockwise. */
export function dealSpot(situation) {
  const hero = pick(HERO_SEATS[situation]);
  const before = ACTING_ORDER.slice(0, ACTING_ORDER.indexOf(hero));
  const active = situation === "raised" || situation === "bigBlind" ? pick(before) : null;
  const activeMove = situation === "raised" ? "raise" : "call";
  const heroIndex = SEATS.indexOf(hero);

  const seats = SEATS.map((_, offset) => {
    const seat = SEATS[(heroIndex + offset) % SEATS.length];
    const blind = BLINDS[seat] ?? 0;
    if (seat === hero) return { seat, move: "hero", bet: blind };
    if (seat === active) {
      return { seat, move: activeMove, bet: activeMove === "raise" ? RAISE_TO : BLINDS.BB };
    }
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
