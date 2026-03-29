import { loadAppState } from "../shared/storage";

chrome.runtime.onInstalled.addListener(() => {
  void loadAppState();
});
