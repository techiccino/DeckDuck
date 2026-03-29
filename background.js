import { ensureState } from "./scripts/core/storage.js";

async function bootstrap(reason) {
  try {
    await ensureState(reason);
  } catch (error) {
    console.error("DeckDuck bootstrap failed", error);
  }
}

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  await bootstrap(reason);
});

chrome.runtime.onStartup.addListener(async () => {
  await bootstrap("startup");
});
