import {
  availableActions, HANDS, isFramed, learnedAs, neighborHand, SITUATIONS, solve, strength,
} from "./chart.js";
import { dealCards, dealSpot, pickSeating } from "./spot.js";
import {
  clearPending, exportProfile, importProfile, loadPending, loadState, MAX_NAME_LENGTH, openProfile, savePending, saveState,
} from "./storage.js";
import { t } from "./strings.js";
import { buildItems, isLearned, itemKey, pickItem } from "./trainer.js";

const ACTIONS = ["fold", "check", "call", "raise"];
const VIEWS = ["train", "table", "profile"];
const CORRECT_DELAY = 1100;
const ARROWS = { ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowRight: [1, 0] };

const root = document.getElementById("app");
const state = loadState();
let profile = state.profiles.find(({ name }) => name === state.current) ?? null;
let view = "train";
let tableMode = "actions";
let tableTab = "all";
let selectedHand = null;
let task = profile && restoreTask();
let streak = 0;
let recent = [];
let nextTimer = 0;

/** Small element builder: strings become text nodes, so user input is never parsed as HTML. */
function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("on")) element.addEventListener(key.slice(2), value);
    else if (key in element && key !== "list") element[key] = value;
    else element.setAttribute(key, value);
  }
  element.append(...children.flat().filter((child) => child !== null));
  return element;
}

function save() {
  if (!saveState(state)) showToast(t("saveFailed"));
}

function showToast(text) {
  document.querySelector(".toast")?.remove();
  const toast = h("div", { className: "toast", role: "status" }, text);
  document.body.append(toast);
  setTimeout(() => toast.remove(), 3200);
}

function progress() {
  const items = buildItems(profile.situations);
  return { done: items.filter(({ key }) => isLearned(profile.stats[key])).length, total: items.length };
}

/* Training */

/** The seat and what happened before it, for example "Middle · Someone called". */
function placeName() {
  const seat = t(`seats.${task.seats[0].seat}`);
  return task.situation === "early" ? seat : `${seat} · ${t(`events.${task.situation}`)}`;
}

function restoreTask() {
  const pending = loadPending(profile);
  return pending && {
    ...pending,
    key: itemKey(pending.hand.name, learnedAs(pending.situation)),
    solution: solve(pending.hand, pending.situation),
    answer: null,
  };
}

function nextTask() {
  clearTimeout(nextTimer);
  const item = pickItem(buildItems(profile.situations), profile.stats, recent);
  recent = [...recent, item.key].slice(-8);
  const situation = pickSeating(item.situation);
  task = {
    ...item,
    situation,
    ...dealSpot(situation),
    cards: dealCards(item.hand),
    solution: solve(item.hand, situation),
    answer: null,
  };
  savePending(profile, task);
  render();
}

function answer(action) {
  if (task.answer || !availableActions(task.situation).includes(action)) return;
  task.answer = action;
  clearPending();
  const correct = action === task.solution.action;
  const [right, wrong] = profile.stats[task.key] ?? [0, 0];
  profile.stats[task.key] = correct ? [right + 1, wrong] : [right, wrong + 1];
  streak = correct ? streak + 1 : 0;
  save();
  render();
  if (correct) nextTimer = setTimeout(nextTask, CORRECT_DELAY);
}

function renderCard({ rank, suit }) {
  const red = suit === "♥" || suit === "♦";
  return h("div", { className: `card${red ? " red" : ""}` },
    h("b", {}, rank === "T" ? "10" : rank), h("span", {}, `${suit}\uFE0E`));
}

function renderSeat({ seat, move, bet }, index) {
  const label = move === "hero" || move === "wait" ? "" : t(move);
  const blind = seat === "SB" || seat === "BB";
  return h("div", { className: `seat seat-${index} ${move}${blind ? ` ${seat.toLowerCase()}` : ""}` },
    h("div", { className: "avatar" },
      blind || move === "fold"
        ? h("span", {}, blind ? seat : "")
        : h("span", { className: "backs" }, h("i"), h("i")),
      seat === "BTN" ? h("i", { className: "dealer" }, "D") : null),
    h("div", { className: "move" }, label),
    bet ? h("div", { className: "bet" }, String(bet)) : null);
}

function renderMiniGrid({ hand, situation }) {
  return h("div", { className: "mini", "aria-hidden": "true" },
    HANDS.map((item) => h("i", { className: `on-${solve(item, situation).action}${item === hand ? " here" : ""}` })));
}

function renderFeedback() {
  const { action, reason } = task.solution;
  const correct = task.answer === action;
  return h("div", { className: `feedback ${correct ? "good" : "bad"}`, role: "status" },
    h("div", {},
      h("h2", {}, correct ? t("right") : [t("failed"), " ", h("span", { className: `text-${action}` }, t(action))]),
      h("p", {}, h("b", {}, `${placeName()}, ${task.hand.name}. `), t(`reasons.${reason}`))),
    correct ? null : renderMiniGrid(task));
}

function renderTrain() {
  if (!task) {
    nextTask();
    return null;
  }
  const { done, total } = progress();
  const available = availableActions(task.situation);
  const wrong = task.answer && task.answer !== task.solution.action;
  return h("section", { className: "train" },
    h("div", { className: "status" },
      h("span", {}, t("learned", { done, total })),
      h("span", {}, t("streak", { count: streak })),
      h("progress", { max: total, value: done })),
    h("div", { className: "stage" },
      h("div", { className: "felt" }),
      task.seats.map(renderSeat),
      h("div", { className: `hand${task.answer ? "" : " deal"}` }, task.cards.map(renderCard))),
    task.answer
      ? renderFeedback()
      : h("div", { className: "question" },
        h("h2", {}, placeName()),
        h("p", {}, task.toCall ? t("toCall", { amount: task.toCall }) : t("nothingToCall"))),
    wrong
      ? h("button", { className: "primary", id: "next", onclick: nextTask }, t("next"))
      : h("div", { className: "actions" }, ACTIONS.map((action) => h("button", {
        className: `act-${action}${task.answer && action === task.solution.action ? " correct" : ""}`,
        disabled: !available.includes(action) || (task.answer && action !== task.solution.action),
        onclick: () => (task.answer ? nextTask() : answer(action)),
      }, t(action)))));
}

/* Chart */

function renderHandDetails(hand) {
  return h("div", { className: "details" },
    h("h2", {}, hand.name),
    h("dl", {}, SITUATIONS.map((situation) => {
      const [right, wrong] = profile.stats[itemKey(hand.name, situation)] ?? [0, 0];
      return h("div", {},
        h("dt", {}, t(`tabs.${situation}`)),
        h("dd", { className: `text-${solve(hand, situation).action}` }, t(solve(hand, situation).action)),
        h("dd", { className: "score" }, `✓ ${right}  ✗ ${wrong}`));
    })));
}

function renderSegmented(label, options, selected, getText, onSelect) {
  return h("div", { className: "segmented", role: "group", "aria-label": label }, options.map((option) => h("button", {
    "aria-pressed": String(option === selected),
    onclick: () => { onSelect(option); render(); },
  }, getText(option))));
}

function renderRules(situation) {
  return h("div", { className: "rules" },
    h("ul", {}, ["raise", "call", "fold"]
      .filter((action) => HANDS.some((hand) => solve(hand, situation).action === action))
      .map((action) => h("li", {},
        h("b", { className: `on-${action}` }, t(action)),
        h("span", {}, t(`rules.${situation}.${action}`))))),
    situation === "called" ? h("p", {}, `${t("bigBlindRule")} ${t("raiseSize")}`) : null);
}

function renderLevels() {
  const row = (className, path) => h("li", {},
    h("i", { className }), h("div", {}, h("b", {}, t(`${path}.title`)), h("span", {}, t(`${path}.text`))));
  return h("ul", { className: "levels" },
    [0, 1, 2, 3, 4].map((level) => row(`level-${level}`, `levels.${level}`)), row("framed", "frame"));
}

function renderTable() {
  const learnedShare = (hand) =>
    SITUATIONS.filter((situation) => isLearned(profile.stats[itemKey(hand.name, situation)])).length / SITUATIONS.length;
  const showActions = tableMode === "actions";
  const combined = tableTab === "all";
  const cellClass = (hand) => {
    if (!showActions) return `level${hand.kind === "pair" ? " framed" : ""}`;
    if (combined) return `level-${strength(hand)}${isFramed(hand) ? " framed" : ""}`;
    return `on-${solve(hand, tableTab).action}${hand.kind === "pair" ? " framed" : ""}`;
  };
  return h("section", { className: "table-view" },
    renderSegmented(t("table"), ["actions", "progress"], tableMode, (mode) => t(`${mode}View`), (mode) => { tableMode = mode; }),
    showActions
      ? renderSegmented(t("chooseChart"), ["all", ...SITUATIONS], tableTab, (tab) => t(`tabs.${tab}`), (tab) => { tableTab = tab; })
      : null,
    showActions ? h("h2", { className: "caption" }, t(`captions.${tableTab}`)) : null,
    h("div", { className: "grid" }, HANDS.map((hand) => {
      const cell = h("button", {
        className: `${cellClass(hand)}${hand === selectedHand ? " selected" : ""}`,
        onclick: () => { selectedHand = hand; render(); },
      }, hand.name);
      if (!showActions) cell.style.setProperty("--level", `${learnedShare(hand) * 100}%`);
      return cell;
    })),
    selectedHand ? renderHandDetails(selectedHand) : null,
    showActions ? (combined ? renderLevels() : renderRules(tableTab)) : null,
    selectedHand ? null : h("p", { className: "note" }, t("tapHint")),
    h("p", { className: "note" }, t(showActions ? "legendNote" : "progressNote")));
}

/* Profile */

function toggleSituation(situation, checked) {
  const next = SITUATIONS.filter((item) => (item === situation ? checked : profile.situations.includes(item)));
  if (next.length) {
    profile.situations = next;
    task = null;
    save();
  }
  render();
}

function renderRestoreForm() {
  const input = h("textarea", { rows: 3, placeholder: t("pasteCode"), "aria-label": t("pasteCode"), required: true });
  return h("form", {
    onsubmit: (event) => {
      event.preventDefault();
      const restored = importProfile(state, input.value);
      if (!restored) {
        showToast(t("badCode"));
        return;
      }
      enter(restored);
      showToast(t("restored"));
    },
  }, input, h("button", { className: "secondary" }, t("restore")));
}

async function copyCode(event) {
  const holder = event.currentTarget.parentElement;
  const code = exportProfile(profile);
  try {
    await navigator.clipboard.writeText(code);
    showToast(t("copied"));
  } catch {
    showToast(t("copyFailed"));
    holder.append(h("textarea", { rows: 3, readOnly: true, value: code }));
  }
}

function renderProfile() {
  return h("section", { className: "profile" },
    h("h1", {}, profile.name),
    h("h2", {}, t("whatToTrain")),
    h("div", { className: "options" }, SITUATIONS.map((situation) => h("label", {},
      h("input", {
        type: "checkbox",
        checked: profile.situations.includes(situation),
        onchange: (event) => toggleSituation(situation, event.target.checked),
      }),
      t(`captions.${situation}`)))),
    h("h2", {}, t("transfer")),
    h("p", { className: "note" }, t("transferNote")),
    h("div", { className: "stack" }, h("button", { className: "secondary", onclick: copyCode }, t("copyCode"))),
    renderRestoreForm(),
    h("div", { className: "stack last" },
      h("button", { className: "secondary", onclick: leave }, t("switchProfile")),
      h("button", { className: "danger", onclick: resetProgress }, t("reset"))));
}

function resetProgress() {
  if (!confirm(t("resetConfirm", { name: profile.name }))) return;
  profile.stats = {};
  streak = 0;
  task = null;
  save();
  render();
}

function enter(nextProfile) {
  profile = nextProfile;
  state.current = profile.name;
  view = "train";
  task = null;
  streak = 0;
  recent = [];
  save();
  navigator.storage?.persist?.().catch(() => {});
  render();
}

function leave() {
  clearTimeout(nextTimer);
  profile = null;
  state.current = null;
  save();
  render();
}

function renderLogin() {
  const input = h("input", {
    id: "nickname", maxLength: MAX_NAME_LENGTH, required: true, autocomplete: "nickname", placeholder: t("nickname"),
    "aria-label": t("nickname"),
  });
  return h("section", { className: "login" },
    h("div", { className: "hand hero-hand" }, renderCard({ rank: "A", suit: "♠" }), renderCard({ rank: "K", suit: "♥" })),
    h("h1", {}, "Poker Trainer"),
    h("p", {}, t("tagline")),
    h("form", {
      onsubmit: (event) => {
        event.preventDefault();
        const opened = openProfile(state, input.value);
        if (opened) enter(opened);
      },
    }, input, h("button", { className: "primary" }, t("start"))),
    state.profiles.length
      ? h("div", { className: "saved" }, h("h2", {}, t("continueAs")),
        state.profiles.map((item) => h("button", { className: "secondary", onclick: () => enter(item) }, item.name)))
      : null,
    h("details", {}, h("summary", {}, t("haveCode")), renderRestoreForm()));
}

/* Shell */

function render() {
  if (!profile) {
    root.replaceChildren(renderLogin());
    return;
  }
  const content = { train: renderTrain, table: renderTable, profile: renderProfile }[view]();
  if (!content) return;
  root.replaceChildren(
    h("nav", {}, VIEWS.map((name) => h("button", {
      "aria-current": view === name ? "page" : "false",
      onclick: () => {
        clearTimeout(nextTimer);
        if (task?.answer) task = null;
        view = name;
        render();
        scrollTo(0, 0);
      },
    }, t(name)))),
    h("main", {}, content));
}

document.addEventListener("keydown", (event) => {
  if (!profile || view !== "table" || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const arrow = ARROWS[event.key];
  if (!arrow) return;
  event.preventDefault();
  selectedHand = neighborHand(selectedHand, ...arrow);
  render();
  const cell = document.querySelector(".grid .selected");
  cell.focus({ preventScroll: true });
  cell.scrollIntoView({ block: "nearest" });
});

document.addEventListener("keydown", (event) => {
  if (!profile || view !== "train" || !task || event.repeat) return;
  const action = ACTIONS[Number(event.key) - 1];
  if (action) answer(action);
  else if (event.key === "Enter" && task.answer) {
    event.preventDefault();
    nextTask();
  }
});

render();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(console.error);
