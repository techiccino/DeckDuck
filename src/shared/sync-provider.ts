import type { PersonalSyncSnapshot, SyncProviderId } from "./types";

export interface SyncRemoteSnapshot {
  snapshot: PersonalSyncSnapshot;
  hash: string;
  fileId: string;
  fileName: string;
  webUrl?: string;
  eTag?: string;
  updatedAt?: string;
  nextRefreshToken?: string;
}

export interface SyncPushResult {
  fileId: string;
  fileName: string;
  webUrl?: string;
  eTag?: string;
  updatedAt?: string;
  nextRefreshToken?: string;
}

export interface SyncConnectResult {
  accountId: string;
  accountLabel: string;
  accountEmail?: string;
  refreshToken: string;
}

export interface SyncProvider {
  readonly id: Exclude<SyncProviderId, "none">;
  getRedirectUrl(): string;
  connectInteractive(): Promise<SyncConnectResult>;
  fetchRemoteSnapshot(): Promise<SyncRemoteSnapshot | null>;
  pushSnapshot(snapshot: PersonalSyncSnapshot): Promise<SyncPushResult>;
  disconnect(): Promise<void>;
}
