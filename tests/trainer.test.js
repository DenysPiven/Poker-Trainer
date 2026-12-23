import assert from "node:assert/strict";
import test from "node:test";
import {
  availableActions, eventsBefore, HAND_BY_NAME, HANDS, neighborHand, SEATS, SITUATIONS, situationFor, solve,
} from "../js/chart.js";
import { dealCards, dealSpot } from "../js/spot.js";
import { clearPending, exportProfile, importProfile, loadPending, savePending } from "../js/storage.js";
import { buildItems, pickItem, weight } from "../js/trainer.js";

const action = (name, situation) => solve(HAND_BY_NAME.get(name), situation).action;

test("chart has 169 unique hands covering all 1326 combinations", () => {
  assert.equal(HAND_BY_NAME.size, 169);
  const combos = { pair: 6, suited: 4, offsuit: 12 };
  assert.equal(HANDS.reduce((sum, { kind }) => sum + combos[kind], 0), 1326);
  assert.ok(HANDS.every(({ tier }) => "PGYF".includes(tier)));
});

test("answers follow the chart", () => {
  assert.equal(action("99", "called"), "raise");
  assert.equal(action("22", "called"), "call");
  assert.equal(action("KJo", "called"), "call");
  assert.equal(action("A6o", "called"), "fold");
  assert.equal(action("AQo", "raised"), "call");
  assert.equal(action("AJs", "raised"), "fold");
  assert.equal(action("AA", "early"), "raise");
  assert.equal(action("KJo", "early"), "fold");
  assert.equal(action("KJo", "middle"), "raise");
  assert.equal(action("A6o", "middle"), "fold");
  assert.equal(action("A6o", "dealer"), "raise");
  assert.equal(action("72o", "dealer"), "fold");
  assert.equal(action("72o", "bigBlind"), "check");
  assert.equal(action("AKo", "raised"), "raise");
  assert.equal(action("22", "raised"), "call");
  assert.equal(action("KQs", "raised"), "fold");
});

test("the right answer is always available and matches the table", () => {
  for (const situation of [...SITUATIONS, "bigBlind"]) {
    for (const hand of HANDS) {
      assert.ok(availableActions(situation).includes(solve(hand, situation).action));
      const { seats, toCall } = dealSpot(situation);
      assert.equal(seats.length, 6);
      assert.equal(toCall === 0, situation === "bigBlind");
      const [a, b] = dealCards(hand);
      assert.equal(a.suit === b.suit, hand.kind === "suited");
    }
  }
});

test("mistakes return soon and known hands fade", () => {
  assert.ok(weight([0, 2]) > weight() && weight() > weight([3, 0]));
  const items = buildItems(["early"]);
  const stats = { "AA:early": [0, 1], "KK:early": [1, 0] };
  const counts = {};
  for (let i = 0; i < 4000; i++) {
    const { key } = pickItem(items, stats);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  assert.ok(counts["AA:early"] > 800);
  assert.equal(counts["KK:early"], undefined);
  assert.notEqual(pickItem(items, stats, ["AA:early"]).key, "AA:early");
});

test("profile survives a transfer", () => {
  const source = { name: "Гравець", stats: { "AA:early": [3, 1], "bad:key": [1, 1] }, situations: ["early"], known: [...SITUATIONS] };
  const state = { profiles: [], current: null };
  const restored = importProfile(state, exportProfile(source));
  assert.equal(restored.name, "Гравець");
  assert.deepEqual(restored.stats, { "AA:early": [3, 1] });
  assert.deepEqual(restored.situations, ["early"]);
  assert.equal(importProfile(state, "garbage"), null);
  const older = { name: "Old", stats: {}, situations: ["early"] };
  assert.deepEqual(importProfile(state, exportProfile(older)).situations, ["early", "called"]);
});

test("arrows move through the chart and stop at its edges", () => {
  const move = (name, dx, dy) => neighborHand(HAND_BY_NAME.get(name), dx, dy).name;
  assert.equal(neighborHand(null, 1, 0).name, "AA");
  assert.equal(move("AA", 1, 0), "AKs");
  assert.equal(move("AA", 0, 1), "AKo");
  assert.equal(move("AA", -1, 0), "AA");
  assert.equal(move("A2s", 1, 0), "A2s");
  assert.equal(move("22", 0, 1), "22");
});

test("the tier rules have no exceptions", () => {
  const expected = {
    P: ["raise", "raise", "raise", "raise"],
    G: ["fold", "raise", "raise", "check"],
    Y: ["fold", "fold", "raise", "check"],
    F: ["fold", "fold", "fold", "check"],
  };
  for (const hand of HANDS) {
    const actions = ["early", "middle", "dealer", "bigBlind"].map((situation) => solve(hand, situation).action);
    assert.deepEqual(actions, expected[hand.tier], hand.name);
  }
  assert.ok(["99", "88", "77", "AJo", "KQo"].every((name) => HAND_BY_NAME.get(name).tier === "P"));
});

test("an unanswered deal survives a reload and belongs to its profile", () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: (key) => store.delete(key),
  };
  const profile = { name: "Ann", situations: [...SITUATIONS] };
  const hand = HAND_BY_NAME.get("KJo");
  const deal = { hand, situation: "raised", cards: dealCards(hand), ...dealSpot("raised") };
  savePending(profile, deal);
  assert.deepEqual(loadPending(profile), deal);
  assert.equal(loadPending({ ...profile, name: "Bob" }), null);
  assert.equal(loadPending({ ...profile, situations: ["early"] }), null);
  savePending(profile, { ...deal, situation: "bigBlind" });
  assert.equal(loadPending(profile).situation, "bigBlind");
  assert.equal(loadPending({ ...profile, situations: ["raised"] }), null);
  clearPending();
  assert.equal(loadPending(profile), null);
  delete globalThis.localStorage;
});

test("the big blind raises the same hands as the called situation and checks the rest", () => {
  for (const { name } of HANDS) {
    assert.equal(action(name, "bigBlind"), action(name, "called") === "raise" ? "raise" : "check");
  }
});

test("every seat and event leads to a chart, and every dealt spot has a name", () => {
  const charts = new Set(SEATS.flatMap((seat) => eventsBefore(seat).map((event) => situationFor(seat, event))));
  assert.deepEqual([...charts].sort(), [...SITUATIONS, "bigBlind"].sort());
  const names = { UTG: "first", MP: "middle", CO: "middle", BTN: "dealer", SB: "smallBlind", BB: "bigBlind" };
  for (const situation of charts) {
    for (let i = 0; i < 200; i++) {
      const seat = names[dealSpot(situation).seats[0].seat];
      assert.ok(eventsBefore(seat).some((event) => situationFor(seat, event) === situation), `${seat} ${situation}`);
    }
  }
});
