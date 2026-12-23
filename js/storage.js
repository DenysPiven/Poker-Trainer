import { HAND_BY_NAME, SITUATIONS } from "./chart.js";

const STORAGE_KEY = "pokerTrainer";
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
  const situations = SITUATIONS.filter((situation) => raw.situations?.includes?.(situation));
  return { name, stats: cleanStats(raw.stats), situations: situations.length ? situations : [...SITUATIONS] };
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
    language: raw?.language === "en" ? "en" : "uk",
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

export function openProfile(state, rawName) {
  const name = rawName.trim().slice(0, MAX_NAME_LENGTH);
  if (!name) return null;
  let profile = state.profiles.find((item) => item.name.toLowerCase() === name.toLowerCase());
  if (!profile) {
    profile = { name, stats: {}, situations: [...SITUATIONS] };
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
