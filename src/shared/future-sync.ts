import { FUTURE_SYNC_PROVIDERS } from "./constants";
import type { AppState, SyncProviderDefinition } from "./types";

export interface SyncProvider {
  id: SyncProviderDefinition["id"];
  connect(): Promise<void>;
  pull(): Promise<Partial<AppState>>;
  push(state: AppState): Promise<void>;
}

export function getFutureSyncProviderDefinitions(): SyncProviderDefinition[] {
  return FUTURE_SYNC_PROVIDERS;
}
