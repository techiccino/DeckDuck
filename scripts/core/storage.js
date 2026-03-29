import { createDefaultState, normalizeState, STORAGE_KEY } from "./defaults.js";

let cachedState = null;

async function persist(state) {
  const normalized = normalizeState(state);
  normalized.updatedAt = new Date().toISOString();
  await chrome.storage.local.set({
    [STORAGE_KEY]: normalized
  });
  cachedState = normalized;
  return structuredClone(normalized);
}

export async function loadState() {
  if (cachedState) {
    return structuredClone(cachedState);
  }

  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const rawState = stored[STORAGE_KEY];
  const normalized = normalizeState(rawState);

  if (!rawState) {
    await persist(createDefaultState());
  } else {
    cachedState = normalized;
  }

  return structuredClone(cachedState ?? normalized);
}

export async function ensureState() {
  const state = await loadState();
  return structuredClone(state);
}

export async function saveState(nextState) {
  return persist(nextState);
}

export async function updateState(mutator) {
  const state = await loadState();
  const draft = structuredClone(state);
  const result = await mutator(draft);
  return persist(result ?? draft);
}

export async function resetState() {
  const nextState = createDefaultState();
  return persist(nextState);
}

export function subscribeState(listener) {
  const handler = (changes, areaName) => {
    if (areaName !== "local" || !changes[STORAGE_KEY]) {
      return;
    }

    cachedState = normalizeState(changes[STORAGE_KEY].newValue);
    listener(structuredClone(cachedState));
  };

  chrome.storage.onChanged.addListener(handler);

  return () => {
    chrome.storage.onChanged.removeListener(handler);
  };
}
