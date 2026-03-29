import { SCHEMA_VERSION } from "./constants";
import { coerceAppState } from "./storage";
import type { AppState, BackupFile, PersonalState } from "./types";
import { nowIso } from "./utils";

export function createBackupPayload(state: AppState): BackupFile {
  return {
    exportedAt: nowIso(),
    schemaVersion: SCHEMA_VERSION,
    app: "DeckDuck",
    personal: structuredClone(state.personal)
  };
}

export async function downloadJson(filename: string, json: string): Promise<void> {
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  try {
    if (chrome.downloads?.download) {
      await new Promise<void>((resolve, reject) => {
        chrome.downloads.download(
          {
            url,
            filename,
            saveAs: true
          },
          (downloadId) => {
            const lastError = chrome.runtime.lastError?.message;

            if (lastError) {
              reject(new Error(lastError));
              return;
            }

            if (!downloadId) {
              reject(new Error("Backup export was cancelled."));
              return;
            }

            resolve();
          }
        );
      });

      return;
    }

    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

export function parseBackupJson(contents: string): PersonalState {
  const parsed = JSON.parse(contents) as Partial<BackupFile>;

  if (parsed.app !== "DeckDuck" || !parsed.personal) {
    throw new Error("This file is not a DeckDuck backup.");
  }

  return coerceAppState({
    personal: parsed.personal
  }).personal;
}
