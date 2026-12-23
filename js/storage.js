import { HAND_BY_NAME, learnedAs, SITUATIONS } from "./chart.js";

const STORAGE_KEY = "pokerTrainer";
const PENDING_KEY = "pokerTrainer.pending";
export const MAX_NAME_LENGTH = 20;

const isCount = (value) => Number.isInteger(value) && value >= 0;

function cleanStats(raw) {
  return Object.fromEntries(
    Object.entries(raw ?? {}).filter(([key, stat]) => {
      const [hand, situation] = key.split(":");
      return HAND_BY_NAME.has(hand) && SITUATIONS.includes(situation)
        && Array.isArray(stat) && stat.length === 2 && stat.every(isCount);
    }),
  );
}

function cleanProfile(raw) {
  const name = String(raw?.name ?? "").trim().slice(0, MAX_NAME_LENGTH);
  if (!name) return null;
  // Situations added to the game after the profile was saved are switched on once.
  const known = Array.isArray(raw.known) ? raw.known : ["early", "middle", "dealer", "raised", "bigBlind"];
  const situations = SITUATIONS.filter((item) => raw.situations?.includes?.(item) || !known.includes(item));
  return {
    name,
    stats: cleanStats(raw.stats),
    situations: situations.length ? situations : [...SITUATIONS],
    known: [...SITUATIONS],
  };
}

export function loadState() {
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    // Unreadable data is treated as an empty state.
  }
  const profiles = (Array.isArray(raw?.profiles) ? raw.profiles : []).map(cleanProfile).filter(Boolean);
  return {
    current: profiles.some(({ name }) => name === raw?.current) ? raw.current : null,
    profiles,
  };
}

/** Returns false when the browser refuses to store data. */
export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** Remembers the unanswered deal, so reloading the page does not replace it. */
export function savePending(profile, { hand, situation, cards, seats, toCall }) {
  try {
    const pending = { profile: profile.name, hand: hand.name, situation, cards, seats, toCall };
    localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  } catch {
    // Without storage a reload simply deals a new hand.
  }
}

export function clearPending() {
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch {
    // Nothing was stored.
  }
}

/** Returns the unanswered deal of this profile, or null when there is none. */
export function loadPending(profile) {
  try {
    const { profile: owner, hand: name, situation, cards, seats, toCall } = JSON.parse(localStorage.getItem(PENDING_KEY));
    const hand = HAND_BY_NAME.get(name);
    const valid = owner === profile.name && hand && profile.situations.includes(learnedAs(situation))
      && cards?.length === 2 && seats?.length === 6 && isCount(toCall);
    return valid ? { hand, situation, cards, seats, toCall } : null;
  } catch {
    return null;
  }
}

export function openProfile(state, rawName) {
  const name = rawName.trim().slice(0, MAX_NAME_LENGTH);
  if (!name) return null;
  let profile = state.profiles.find((item) => item.name.toLowerCase() === name.toLowerCase());
  if (!profile) {
    profile = { name, stats: {}, situations: [...SITUATIONS], known: [...SITUATIONS] };
    state.profiles.push(profile);
  }
  state.current = profile.name;
  return profile;
}

export function exportProfile(profile) {
  const bytes = new TextEncoder().encode(JSON.stringify(profile));
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
}

/** Adds a transferred profile, keeping the more practised record of every hand. */
export function importProfile(state, code) {
  let incoming = null;
  try {
    const bytes = Uint8Array.from(atob(code.trim()), (char) => char.charCodeAt(0));
    incoming = cleanProfile(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
  if (!incoming) return null;
  const profile = openProfile(state, incoming.name);
  profile.situations = incoming.situations;
  for (const [key, stat] of Object.entries(incoming.stats)) {
    const own = profile.stats[key];
    if (!own || stat[0] + stat[1] > own[0] + own[1]) profile.stats[key] = stat;
  }
  return profile;
}
