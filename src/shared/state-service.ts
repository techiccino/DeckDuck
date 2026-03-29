import { DEFAULT_ACCENT } from "./constants";
import { createEmptyGroup } from "./defaults";
import { importBookmarkFolderToCards } from "./bookmarks";
import { createBackupPayload } from "./export";
import { fetchManagedConfig, shouldRefreshManagedConfig, validateManagedConfigDocumentFromExtension } from "./managed-config";
import { OneDriveSyncProvider, getOneDriveRedirectUrl } from "./onedrive-sync";
import { createPersonalSyncSnapshot, hashPersonalSyncSnapshot } from "./personal-sync";
import { getResolvedOneDriveConfig } from "./sync-config";
import { coerceAppState, loadAppState, resetAppState, saveAppState, subscribeToState } from "./storage";
import type {
  AppState,
  CardInput,
  CardRecord,
  DuplicateMatch,
  GroupInput,
  GroupRecord,
  ManagedValidationResult,
  PaletteItem,
  PersonalState,
  Preferences,
  SyncPlaceholderState
} from "./types";
import {
  buildCommandPaletteItems,
  filterPaletteItems,
  searchCards
} from "./search";
import { listSearchEngineDefinitions } from "./search-engines";
import {
  compactUrlLabel,
  createId,
  dedupeRecents,
  getEffectiveManagedPayload,
  getEffectiveManagedSettings,
  moveItem,
  normalizeHexColor,
  normalizeMediaUrl,
  normalizeUrl,
  nowIso,
  orderCards,
  orderGroups,
  reindexRecords,
  shouldShowManagedContent
} from "./utils";

function getManagedOrigin(state: AppState): string | undefined {
  return getEffectiveManagedPayload(state)?.sourceOrigin;
}

function normalizePersonalCollections(state: AppState): void {
  if (!state.personal.groups.length) {
    state.personal.groups = [createEmptyGroup()];
  }

  state.personal.groups = reindexRecords(state.personal.groups);

  const validGroupIds = new Set(state.personal.groups.map((group) => group.id));
  const groupedCards = new Map<string, CardRecord[]>();

  for (const group of state.personal.groups) {
    groupedCards.set(group.id, []);
  }

  for (const card of state.personal.cards) {
    if (!validGroupIds.has(card.groupId)) {
      continue;
    }

    const bucket = groupedCards.get(card.groupId);
    bucket?.push(card);
  }

  state.personal.cards = state.personal.groups.flatMap((group) =>
    reindexRecords(orderCards(groupedCards.get(group.id) || [], "manual"))
  );

  if (!state.personal.preferences.lastActiveGroupId || !validGroupIds.has(state.personal.preferences.lastActiveGroupId)) {
    state.personal.preferences.lastActiveGroupId = state.personal.groups[0]?.id;
  }

  const validCardIds = new Set([
    ...state.personal.cards.map((card) => card.id),
    ...(getEffectiveManagedPayload(state)?.cards || []).map((card) => card.id)
  ]);
  state.recent.cardIds = dedupeRecents(state.recent.cardIds.filter((cardId) => validCardIds.has(cardId)));
}

function reindexManagedPayload(payload?: AppState["managed"]["payload"]): void {
  if (!payload) {
    return;
  }

  payload.groups = reindexRecords(payload.groups);

  const validGroupIds = new Set(payload.groups.map((group) => group.id));
  const groupedCards = new Map<string, CardRecord[]>();

  for (const group of payload.groups) {
    groupedCards.set(group.id, []);
  }

  for (const card of payload.cards) {
    if (!validGroupIds.has(card.groupId)) {
      continue;
    }

    groupedCards.get(card.groupId)?.push(card);
  }

  payload.cards = payload.groups.flatMap((group) =>
    reindexRecords(orderCards(groupedCards.get(group.id) || [], "manual"))
  );
}

function reindexManagedCollections(state: AppState): void {
  reindexManagedPayload(state.managed.payload);
  reindexManagedPayload(state.managed.policy.payload);
}

function finalizeState(state: AppState): void {
  normalizePersonalCollections(state);
  reindexManagedCollections(state);
}

function clearSyncConflict(sync: SyncPlaceholderState): void {
  sync.conflict = undefined;
}

function clearOneDriveSession(sync: SyncPlaceholderState): void {
  sync.onedrive.refreshToken = undefined;
  sync.onedrive.accountId = undefined;
  sync.onedrive.accountLabel = undefined;
  sync.onedrive.accountEmail = undefined;
  sync.onedrive.remoteFileId = undefined;
  sync.onedrive.remoteFileName = undefined;
  sync.onedrive.remoteFileWebUrl = undefined;
  sync.onedrive.remoteETag = undefined;
  sync.lastSyncedAt = undefined;
  sync.lastSyncDirection = undefined;
  sync.lastSyncedHash = undefined;
  sync.lastRemoteHash = undefined;
  sync.lastError = undefined;
  clearSyncConflict(sync);
}

function resolveSyncStatus(sync: SyncPlaceholderState): SyncPlaceholderState["status"] {
  if (!sync.enabled || sync.provider === "none") {
    return "disabled";
  }

  if (sync.provider === "onedrive") {
    if (!getResolvedOneDriveConfig(sync).clientId) {
      return "not-configured";
    }

    if (!sync.onedrive.refreshToken) {
      return "signed-out";
    }

    return "ready";
  }

  return sync.status;
}

function applyRemotePersonalSnapshot(draft: AppState, snapshot: ReturnType<typeof createPersonalSyncSnapshot>, sourceLabel: string): void {
  const usageByCardId = new Map(
    draft.personal.cards.map((card) => [
      card.id,
      {
        usageCount: card.usageCount,
        lastUsedAt: card.lastUsedAt
      }
    ])
  );
  const previousRecentCardIds = [...draft.recent.cardIds];

  draft.personal.groups = structuredClone(snapshot.personal.groups);
  draft.personal.cards = structuredClone(snapshot.personal.cards).map((card) => {
    const usage = usageByCardId.get(card.id);

    return usage
      ? {
          ...card,
          usageCount: usage.usageCount,
          lastUsedAt: usage.lastUsedAt
        }
      : card;
  });
  draft.personal.preferences = {
    ...draft.personal.preferences,
    ...structuredClone(snapshot.personal.preferences),
    workspaceMode: draft.personal.preferences.workspaceMode,
    lastActiveGroupId: draft.personal.preferences.lastActiveGroupId,
    dismissedBannerIds: draft.personal.preferences.dismissedBannerIds
  };
  draft.personal.onboarding = structuredClone(snapshot.personal.onboarding);
  draft.recent.cardIds = dedupeRecents(
    previousRecentCardIds.filter((cardId) => draft.personal.cards.some((card) => card.id === cardId))
  );
  draft.personal.metadata.lastImportedAt = nowIso();
  draft.personal.metadata.lastImportedFrom = sourceLabel;
}

export function getAllGroups(state: AppState): GroupRecord[] {
  const managedGroups = shouldShowManagedContent(state) ? getEffectiveManagedPayload(state)?.groups || [] : [];
  return orderGroups([
    ...state.personal.groups,
    ...managedGroups
  ]);
}

export function getAllCards(state: AppState): CardRecord[] {
  const managedCards = shouldShowManagedContent(state) ? getEffectiveManagedPayload(state)?.cards || [] : [];
  return [
    ...state.personal.cards,
    ...managedCards
  ];
}

export function getGroupById(state: AppState, groupId?: string): GroupRecord | undefined {
  if (!groupId) {
    return undefined;
  }

  return getAllGroups(state).find((group) => group.id === groupId);
}

export function getCardById(state: AppState, cardId: string): CardRecord | undefined {
  return getAllCards(state).find((card) => card.id === cardId);
}

export function getCardsForGroup(state: AppState, groupId: string): CardRecord[] {
  return orderCards(
    getAllCards(state).filter((card) => card.groupId === groupId),
    state.personal.preferences.smartSort
  );
}

export function getRecentCards(state: AppState): CardRecord[] {
  return state.recent.cardIds
    .map((cardId) => getCardById(state, cardId))
    .filter(Boolean) as CardRecord[];
}

export function findDuplicateMatches(state: AppState, url: string, excludeCardId?: string): DuplicateMatch[] {
  const normalizedUrl = normalizeUrl(url);
  const groups = new Map(getAllGroups(state).map((group) => [group.id, group]));

  return getAllCards(state)
    .filter((card) => card.url === normalizedUrl && card.id !== excludeCardId)
    .map((card) => ({
      cardId: card.id,
      title: card.title,
      url: card.url,
      groupName: groups.get(card.groupId)?.name
    }));
}

export class DeckDuckDataService {
  private state: AppState | null = null;
  private listeners = new Set<(state: AppState) => void>();
  private unsubscribeStorage?: () => void;
  private operationChain: Promise<void> = Promise.resolve();

  async init(): Promise<AppState> {
    this.state = await loadAppState();
    this.unsubscribeStorage = subscribeToState((nextState) => {
      this.state = nextState;
      this.emit();
    });
    return this.getState();
  }

  dispose(): void {
    this.unsubscribeStorage?.();
    this.unsubscribeStorage = undefined;
  }

  getState(): AppState {
    if (!this.state) {
      throw new Error("DeckDuckDataService has not been initialized.");
    }

    return this.state;
  }

  subscribe(listener: (state: AppState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    const state = this.getState();
    for (const listener of this.listeners) {
      listener(state);
    }
  }

  private async commit<T>(mutator: (draft: AppState) => T | Promise<T>): Promise<T> {
    let result!: T;

    this.operationChain = this.operationChain.then(async () => {
      const draft = structuredClone(this.getState());
      result = await mutator(draft);
      finalizeState(draft);
      await saveAppState(draft);
      this.state = draft;
      this.emit();
    });

    await this.operationChain;
    return result;
  }

  async resetToDefaults(): Promise<AppState> {
    this.state = await resetAppState();
    this.emit();
    return this.getState();
  }

  async setPreferences(patch: Partial<Preferences>): Promise<Preferences> {
    return this.commit((draft) => {
      draft.personal.preferences = {
        ...draft.personal.preferences,
        ...patch,
        workspaceMode:
          patch.workspaceMode === "company" || patch.workspaceMode === "individual"
            ? patch.workspaceMode
            : draft.personal.preferences.workspaceMode,
        accentColor:
          typeof patch.accentColor === "string"
            ? normalizeHexColor(patch.accentColor, DEFAULT_ACCENT)
            : draft.personal.preferences.accentColor,
        wallpaper: {
          ...draft.personal.preferences.wallpaper,
          ...(patch.wallpaper || {})
        }
      };

      return draft.personal.preferences;
    });
  }

  async completeOnboarding(): Promise<void> {
    await this.commit((draft) => {
      draft.personal.onboarding.completed = true;
      draft.personal.onboarding.completedAt = nowIso();
    });
  }

  async resetOnboarding(): Promise<void> {
    await this.commit((draft) => {
      draft.personal.onboarding.completed = false;
      draft.personal.onboarding.completedAt = undefined;
    });
  }

  async setCompanyModeLock(passcodeHash: string, hint?: string): Promise<void> {
    await this.commit((draft) => {
      draft.personal.security.companyModeLock = {
        enabled: true,
        passcodeHash,
        hint: hint?.trim() || undefined
      };
    });
  }

  async clearCompanyModeLock(): Promise<void> {
    await this.commit((draft) => {
      draft.personal.security.companyModeLock = {
        enabled: false
      };
    });
  }

  async dismissBanner(bannerId: string): Promise<void> {
    await this.commit((draft) => {
      if (!draft.personal.preferences.dismissedBannerIds.includes(bannerId)) {
        draft.personal.preferences.dismissedBannerIds.push(bannerId);
      }
    });
  }

  async createGroup(input: GroupInput): Promise<string> {
    return this.commit((draft) => {
      const stamp = nowIso();
      const group: GroupRecord = {
        id: createId("group"),
        name: input.name.trim(),
        accentColor: input.accentColor,
        pinned: input.pinned,
        order: draft.personal.groups.length,
        createdAt: stamp,
        updatedAt: stamp,
        source: "personal"
      };

      draft.personal.groups.push(group);
      draft.personal.preferences.lastActiveGroupId = group.id;
      return group.id;
    });
  }

  async updateGroup(groupId: string, patch: Partial<GroupInput>): Promise<void> {
    await this.commit((draft) => {
      const group = draft.personal.groups.find((candidate) => candidate.id === groupId);

      if (!group) {
        throw new Error("Group not found.");
      }

      if (patch.name) {
        group.name = patch.name.trim();
      }

      if (patch.accentColor) {
        group.accentColor = patch.accentColor;
      }

      if (typeof patch.pinned === "boolean") {
        group.pinned = patch.pinned;
      }

      group.updatedAt = nowIso();
    });
  }

  async deleteGroup(groupId: string): Promise<string> {
    return this.commit((draft) => {
      const groupIndex = draft.personal.groups.findIndex((candidate) => candidate.id === groupId);

      if (groupIndex < 0) {
        throw new Error("Group not found.");
      }

      draft.personal.groups.splice(groupIndex, 1);

      const fallbackGroup = draft.personal.groups[0] || createEmptyGroup();

      if (!draft.personal.groups.length) {
        draft.personal.groups.push(fallbackGroup);
      }

      for (const card of draft.personal.cards) {
        if (card.groupId === groupId) {
          card.groupId = fallbackGroup.id;
          card.updatedAt = nowIso();
        }
      }

      draft.personal.preferences.lastActiveGroupId = fallbackGroup.id;
      return fallbackGroup.id;
    });
  }

  async reorderGroups(orderedGroupIds: string[]): Promise<void> {
    await this.commit((draft) => {
      const order = new Map(orderedGroupIds.map((id, index) => [id, index]));
      draft.personal.groups.sort((left, right) => {
        const leftOrder = order.has(left.id) ? order.get(left.id)! : Number.MAX_SAFE_INTEGER;
        const rightOrder = order.has(right.id) ? order.get(right.id)! : Number.MAX_SAFE_INTEGER;
        return leftOrder - rightOrder;
      });
    });
  }

  async createCard(input: CardInput): Promise<string> {
    return this.commit((draft) => {
      const targetGroup = draft.personal.groups.find((group) => group.id === input.groupId);

      if (!targetGroup) {
        throw new Error("Choose a personal group before creating a bookmark.");
      }

      const stamp = nowIso();
      const managedOrigin = getManagedOrigin(draft);
      const card: CardRecord = {
        id: createId("card"),
        groupId: input.groupId,
        title: input.title.trim(),
        url: normalizeUrl(input.url),
        note: input.note?.trim() || undefined,
        tag: input.tag?.trim() || undefined,
        accentColor: input.accentColor || undefined,
        thumbnailMode: input.thumbnailUrl ? input.thumbnailMode : "none",
        thumbnailUrl: input.thumbnailUrl ? normalizeMediaUrl(input.thumbnailUrl, managedOrigin) : undefined,
        pinned: input.pinned,
        order: draft.personal.cards.filter((card) => card.groupId === input.groupId).length,
        createdAt: stamp,
        updatedAt: stamp,
        usageCount: 0,
        source: "personal",
        openMode: input.openMode
      };

      draft.personal.cards.push(card);
      draft.personal.preferences.lastActiveGroupId = input.groupId;
      return card.id;
    });
  }

  async updateCard(cardId: string, input: CardInput): Promise<void> {
    await this.commit((draft) => {
      const card = draft.personal.cards.find((candidate) => candidate.id === cardId);

      if (!card) {
        throw new Error("Bookmark not found.");
      }

      if (!draft.personal.groups.some((group) => group.id === input.groupId)) {
        throw new Error("Choose a personal group before saving.");
      }

      const managedOrigin = getManagedOrigin(draft);

      card.groupId = input.groupId;
      card.title = input.title.trim();
      card.url = normalizeUrl(input.url);
      card.note = input.note?.trim() || undefined;
      card.tag = input.tag?.trim() || undefined;
      card.accentColor = input.accentColor || undefined;
      card.thumbnailMode = input.thumbnailUrl ? input.thumbnailMode : "none";
      card.thumbnailUrl = input.thumbnailUrl ? normalizeMediaUrl(input.thumbnailUrl, managedOrigin) : undefined;
      card.pinned = input.pinned;
      card.openMode = input.openMode;
      card.updatedAt = nowIso();
      draft.personal.preferences.lastActiveGroupId = input.groupId;
    });
  }

  async duplicateCard(cardId: string): Promise<string> {
    return this.commit((draft) => {
      const sourceCard = getCardById(draft, cardId);

      if (!sourceCard) {
        throw new Error("Bookmark not found.");
      }

      const fallbackGroupId =
        draft.personal.groups.find((group) => group.id === sourceCard.groupId)?.id ||
        draft.personal.preferences.lastActiveGroupId ||
        draft.personal.groups[0]?.id;

      if (!fallbackGroupId) {
        throw new Error("No personal group is available for the duplicate.");
      }

      const stamp = nowIso();
      const duplicate: CardRecord = {
        ...sourceCard,
        id: createId("card"),
        groupId: fallbackGroupId,
        title: `${sourceCard.title} Copy`,
        source: "personal",
        locked: false,
        order: draft.personal.cards.filter((card) => card.groupId === fallbackGroupId).length,
        createdAt: stamp,
        updatedAt: stamp
      };

      draft.personal.cards.push(duplicate);
      draft.personal.preferences.lastActiveGroupId = fallbackGroupId;
      return duplicate.id;
    });
  }

  async deleteCard(cardId: string): Promise<void> {
    await this.commit((draft) => {
      draft.personal.cards = draft.personal.cards.filter((candidate) => candidate.id !== cardId);
      draft.recent.cardIds = draft.recent.cardIds.filter((candidate) => candidate !== cardId);
    });
  }

  async restoreCard(snapshot: CardRecord): Promise<void> {
    await this.commit((draft) => {
      if (draft.personal.cards.some((candidate) => candidate.id === snapshot.id)) {
        return;
      }

      const fallbackGroupId =
        draft.personal.groups.find((group) => group.id === snapshot.groupId)?.id ||
        draft.personal.preferences.lastActiveGroupId ||
        draft.personal.groups[0]?.id;

      if (!fallbackGroupId) {
        throw new Error("No personal group is available for the restored bookmark.");
      }

      draft.personal.cards.push({
        ...snapshot,
        groupId: fallbackGroupId,
        source: "personal",
        locked: false,
        updatedAt: nowIso()
      });
      draft.personal.preferences.lastActiveGroupId = fallbackGroupId;
    });
  }

  async moveCard(cardId: string, targetGroupId: string, targetIndex?: number): Promise<void> {
    await this.commit((draft) => {
      const card = draft.personal.cards.find((candidate) => candidate.id === cardId);

      if (!card) {
        throw new Error("Only personal bookmarks can be moved.");
      }

      if (!draft.personal.groups.some((group) => group.id === targetGroupId)) {
        throw new Error("Choose a personal group before moving.");
      }

      card.groupId = targetGroupId;
      card.updatedAt = nowIso();

      const targetCards = draft.personal.cards
        .filter((candidate) => candidate.groupId === targetGroupId && candidate.id !== cardId)
        .sort((left, right) => left.order - right.order);
      const insertAt = typeof targetIndex === "number" ? Math.max(0, Math.min(targetCards.length, targetIndex)) : targetCards.length;
      targetCards.splice(insertAt, 0, card);

      const nextCards = draft.personal.cards.filter((candidate) => candidate.groupId !== targetGroupId && candidate.id !== cardId);
      draft.personal.cards = [...nextCards, ...targetCards];
      draft.personal.preferences.lastActiveGroupId = targetGroupId;
    });
  }

  async reorderCards(groupId: string, orderedCardIds: string[]): Promise<void> {
    await this.commit((draft) => {
      const groupCards = draft.personal.cards.filter((card) => card.groupId === groupId);
      const order = new Map(orderedCardIds.map((id, index) => [id, index]));
      groupCards.sort((left, right) => {
        const leftOrder = order.has(left.id) ? order.get(left.id)! : Number.MAX_SAFE_INTEGER;
        const rightOrder = order.has(right.id) ? order.get(right.id)! : Number.MAX_SAFE_INTEGER;
        return leftOrder - rightOrder;
      });

      const remaining = draft.personal.cards.filter((card) => card.groupId !== groupId);
      draft.personal.cards = [...remaining, ...groupCards];
    });
  }

  async setLastActiveGroup(groupId: string): Promise<void> {
    await this.commit((draft) => {
      draft.personal.preferences.lastActiveGroupId = groupId;
    });
  }

  async markCardUsed(cardId: string): Promise<void> {
    await this.commit((draft) => {
      const stamp = nowIso();
      const personalCard = draft.personal.cards.find((candidate) => candidate.id === cardId);
      const managedPayload = getEffectiveManagedPayload(draft);
      const managedCard = managedPayload?.cards.find((candidate) => candidate.id === cardId);
      const card = personalCard || managedCard;

      if (card) {
        card.usageCount += 1;
        card.lastUsedAt = stamp;
        card.updatedAt = stamp;
      }

      draft.recent.cardIds = dedupeRecents([cardId, ...draft.recent.cardIds]);
    });
  }

  async importBrowserBookmarks(folderId: string, targetGroupId?: string, newGroupName?: string): Promise<string> {
    let groupId = targetGroupId;

    if (!groupId) {
      groupId = await this.createGroup({
        name: newGroupName?.trim() || "Imported Bookmarks",
        accentColor: "#2b6cb0",
        pinned: false
      });
    }

    const importedCards = await importBookmarkFolderToCards(folderId, groupId);

    await this.commit((draft) => {
      const startingIndex = draft.personal.cards.filter((card) => card.groupId === groupId).length;

      importedCards.forEach((card, index) => {
        draft.personal.cards.push({
          ...card,
          order: startingIndex + index
        });
      });

      draft.personal.preferences.lastActiveGroupId = groupId;
    });

    return groupId;
  }

  async importBackup(personalState: PersonalState, label = "backup.json"): Promise<void> {
    await this.commit((draft) => {
      const next = coerceAppState({
        personal: personalState,
        managed: draft.managed,
        recent: draft.recent,
        sync: draft.sync,
        workspace: draft.workspace
      });

      next.personal.metadata.lastImportedAt = nowIso();
      next.personal.metadata.lastImportedFrom = label;

      draft.personal = next.personal;
      draft.recent = next.recent;
    });
  }

  async markExported(filename = "deckduck-backup.json"): Promise<void> {
    await this.commit((draft) => {
      draft.personal.metadata.lastExportedAt = nowIso();
    });
  }

  getPersonalSyncRedirectUrl(provider: "onedrive"): string {
    if (provider === "onedrive") {
      return getOneDriveRedirectUrl();
    }

    throw new Error("Unsupported sync provider.");
  }

  async getCurrentPersonalSyncHash(): Promise<string> {
    return hashPersonalSyncSnapshot(createPersonalSyncSnapshot(this.getState()));
  }

  async updatePersonalSyncSettings(patch: {
    provider?: SyncPlaceholderState["provider"];
    enabled?: boolean;
    onedrive?: Partial<SyncPlaceholderState["onedrive"]>;
  }): Promise<void> {
    await this.commit((draft) => {
      if (patch.provider) {
        draft.sync.provider = patch.provider;
      }

      if (typeof patch.enabled === "boolean") {
        draft.sync.enabled = patch.enabled;
      }

      if (patch.onedrive) {
        draft.sync.onedrive = {
          ...draft.sync.onedrive,
          ...patch.onedrive,
          clientId:
            typeof patch.onedrive.clientId === "string"
              ? patch.onedrive.clientId.trim()
              : draft.sync.onedrive.clientId,
          tenant:
            typeof patch.onedrive.tenant === "string" && patch.onedrive.tenant.trim()
              ? patch.onedrive.tenant.trim()
              : draft.sync.onedrive.tenant
        };
      }

      if (draft.sync.provider !== "onedrive") {
        clearOneDriveSession(draft.sync);
      }

      clearSyncConflict(draft.sync);
      draft.sync.lastError = undefined;
      draft.sync.status = resolveSyncStatus(draft.sync);
    });
  }

  private createSyncProvider(sync = this.getState().sync) {
    if (!sync.enabled || sync.provider === "none") {
      throw new Error("Personal sync is turned off.");
    }

    if (sync.provider === "onedrive") {
      return new OneDriveSyncProvider(sync);
    }

    throw new Error("This sync provider is not implemented yet.");
  }

  async connectOneDrive(): Promise<void> {
    await this.commit((draft) => {
      draft.sync.enabled = true;
      draft.sync.provider = "onedrive";
      draft.sync.status = getResolvedOneDriveConfig(draft.sync).clientId ? "connecting" : "not-configured";
      draft.sync.lastError = undefined;
      clearSyncConflict(draft.sync);
    });

    try {
      const provider = this.createSyncProvider();
      const result = await provider.connectInteractive();

      await this.commit((draft) => {
        draft.sync.enabled = true;
        draft.sync.provider = "onedrive";
        draft.sync.onedrive.refreshToken = result.refreshToken;
        draft.sync.onedrive.accountId = result.accountId;
        draft.sync.onedrive.accountLabel = result.accountLabel;
        draft.sync.onedrive.accountEmail = result.accountEmail;
        draft.sync.lastError = undefined;
        clearSyncConflict(draft.sync);
        draft.sync.status = "ready";
      });
    } catch (error) {
      await this.commit((draft) => {
        draft.sync.lastError = error instanceof Error ? error.message : "OneDrive sign-in failed.";
        draft.sync.status = resolveSyncStatus(draft.sync) === "signed-out" ? "error" : resolveSyncStatus(draft.sync);
      });
      throw error;
    }
  }

  async signOutPersonalSync(): Promise<void> {
    const sync = this.getState().sync;

    if (sync.provider === "onedrive") {
      await new OneDriveSyncProvider(sync).disconnect();
    }

    await this.commit((draft) => {
      clearOneDriveSession(draft.sync);
      draft.sync.enabled = draft.sync.provider !== "none";
      draft.sync.status = resolveSyncStatus(draft.sync);
    });
  }

  private async applySyncSuccess(result: {
    direction: "push" | "pull" | "sync";
    localHash: string;
    remoteHash: string;
    fileId?: string;
    fileName?: string;
    webUrl?: string;
    eTag?: string;
    updatedAt?: string;
    nextRefreshToken?: string;
  }): Promise<void> {
    await this.commit((draft) => {
      draft.sync.lastError = undefined;
      draft.sync.lastSyncedAt = result.updatedAt || nowIso();
      draft.sync.lastSyncDirection = result.direction;
      draft.sync.lastSyncedHash = result.localHash;
      draft.sync.lastRemoteHash = result.remoteHash;
      draft.sync.status = "ready";
      clearSyncConflict(draft.sync);

      if (result.nextRefreshToken) {
        draft.sync.onedrive.refreshToken = result.nextRefreshToken;
      }

      if (result.fileId) {
        draft.sync.onedrive.remoteFileId = result.fileId;
      }

      if (result.fileName) {
        draft.sync.onedrive.remoteFileName = result.fileName;
      }

      if (result.webUrl) {
        draft.sync.onedrive.remoteFileWebUrl = result.webUrl;
      }

      if (result.eTag) {
        draft.sync.onedrive.remoteETag = result.eTag;
      }
    });
  }

  async syncNow(): Promise<{ outcome: "synced" | "noop" | "conflict"; direction?: "push" | "pull"; message: string }> {
    await this.commit((draft) => {
      draft.sync.status = "syncing";
      draft.sync.lastError = undefined;
    });

    const localSnapshot = createPersonalSyncSnapshot(this.getState());
    const localHash = await hashPersonalSyncSnapshot(localSnapshot);

    try {
      const provider = this.createSyncProvider();
      const remote = await provider.fetchRemoteSnapshot();
      const lastSyncedHash = this.getState().sync.lastSyncedHash;

      if (!remote) {
        const pushed = await provider.pushSnapshot(localSnapshot);
        await this.applySyncSuccess({
          direction: "push",
          localHash,
          remoteHash: localHash,
          fileId: pushed.fileId,
          fileName: pushed.fileName,
          webUrl: pushed.webUrl,
          eTag: pushed.eTag,
          updatedAt: pushed.updatedAt,
          nextRefreshToken: pushed.nextRefreshToken
        });
        return {
          outcome: "synced",
          direction: "push",
          message: "Local DeckDuck data was uploaded to OneDrive."
        };
      }

      const currentRemoteHash = remote.hash;

      if (!lastSyncedHash) {
        if (currentRemoteHash === localHash) {
          await this.applySyncSuccess({
            direction: "sync",
            localHash,
            remoteHash: currentRemoteHash,
            fileId: remote.fileId,
            fileName: remote.fileName,
            webUrl: remote.webUrl,
            eTag: remote.eTag,
            updatedAt: remote.updatedAt,
            nextRefreshToken: remote.nextRefreshToken
          });
          return {
            outcome: "noop",
            message: "OneDrive already matches the current local DeckDuck data."
          };
        }

        await this.commit((draft) => {
          draft.sync.status = "conflict";
          draft.sync.lastError = undefined;
          draft.sync.conflict = {
            detectedAt: nowIso(),
            localHash,
            remoteHash: currentRemoteHash,
            remoteUpdatedAt: remote.updatedAt,
            remoteFileId: remote.fileId
          };
          draft.sync.onedrive.remoteFileId = remote.fileId;
          draft.sync.onedrive.remoteFileName = remote.fileName;
          draft.sync.onedrive.remoteFileWebUrl = remote.webUrl;
          draft.sync.onedrive.remoteETag = remote.eTag;

          if (remote.nextRefreshToken) {
            draft.sync.onedrive.refreshToken = remote.nextRefreshToken;
          }
        });
        return {
          outcome: "conflict",
          message: "Local and OneDrive data differ. Choose whether to keep local, use cloud, or save a backup first."
        };
      }

      const localChanged = lastSyncedHash !== localHash;
      const remoteChanged = lastSyncedHash !== currentRemoteHash;

      if (localChanged && remoteChanged) {
        await this.commit((draft) => {
          draft.sync.status = "conflict";
          draft.sync.lastError = undefined;
          draft.sync.conflict = {
            detectedAt: nowIso(),
            localHash,
            remoteHash: currentRemoteHash,
            remoteUpdatedAt: remote.updatedAt,
            remoteFileId: remote.fileId
          };
          draft.sync.onedrive.remoteFileId = remote.fileId;
          draft.sync.onedrive.remoteFileName = remote.fileName;
          draft.sync.onedrive.remoteFileWebUrl = remote.webUrl;
          draft.sync.onedrive.remoteETag = remote.eTag;

          if (remote.nextRefreshToken) {
            draft.sync.onedrive.refreshToken = remote.nextRefreshToken;
          }
        });
        return {
          outcome: "conflict",
          message: "Both local and OneDrive changed since the last sync."
        };
      }

      if (localChanged) {
        const pushed = await provider.pushSnapshot(localSnapshot);
        await this.applySyncSuccess({
          direction: "push",
          localHash,
          remoteHash: localHash,
          fileId: pushed.fileId,
          fileName: pushed.fileName,
          webUrl: pushed.webUrl,
          eTag: pushed.eTag,
          updatedAt: pushed.updatedAt,
          nextRefreshToken: pushed.nextRefreshToken
        });
        return {
          outcome: "synced",
          direction: "push",
          message: "Local changes were uploaded to OneDrive."
        };
      }

      if (remoteChanged) {
        await this.commit((draft) => {
          applyRemotePersonalSnapshot(draft, remote.snapshot, "OneDrive sync");
        });

        await this.applySyncSuccess({
          direction: "pull",
          localHash: currentRemoteHash,
          remoteHash: currentRemoteHash,
          fileId: remote.fileId,
          fileName: remote.fileName,
          webUrl: remote.webUrl,
          eTag: remote.eTag,
          updatedAt: remote.updatedAt,
          nextRefreshToken: remote.nextRefreshToken
        });
        return {
          outcome: "synced",
          direction: "pull",
          message: "OneDrive changes were pulled into this browser."
        };
      }

      await this.applySyncSuccess({
        direction: "sync",
        localHash,
        remoteHash: currentRemoteHash,
        fileId: remote.fileId,
        fileName: remote.fileName,
        webUrl: remote.webUrl,
        eTag: remote.eTag,
        updatedAt: remote.updatedAt,
        nextRefreshToken: remote.nextRefreshToken
      });
      return {
        outcome: "noop",
        message: "Local and OneDrive data are already in sync."
      };
    } catch (error) {
      await this.commit((draft) => {
        draft.sync.status = "error";
        draft.sync.lastError = error instanceof Error ? error.message : "OneDrive sync failed.";
      });
      throw error;
    }
  }

  async pushLocalSnapshotToCloud(): Promise<void> {
    await this.commit((draft) => {
      draft.sync.status = "syncing";
      draft.sync.lastError = undefined;
    });

    try {
      const snapshot = createPersonalSyncSnapshot(this.getState());
      const localHash = await hashPersonalSyncSnapshot(snapshot);
      const provider = this.createSyncProvider();
      const pushed = await provider.pushSnapshot(snapshot);
      await this.applySyncSuccess({
        direction: "push",
        localHash,
        remoteHash: localHash,
        fileId: pushed.fileId,
        fileName: pushed.fileName,
        webUrl: pushed.webUrl,
        eTag: pushed.eTag,
        updatedAt: pushed.updatedAt,
        nextRefreshToken: pushed.nextRefreshToken
      });
    } catch (error) {
      await this.commit((draft) => {
        draft.sync.status = "error";
        draft.sync.lastError = error instanceof Error ? error.message : "Push to OneDrive failed.";
      });
      throw error;
    }
  }

  async pullCloudSnapshot(): Promise<void> {
    await this.commit((draft) => {
      draft.sync.status = "syncing";
      draft.sync.lastError = undefined;
    });

    try {
      const provider = this.createSyncProvider();
      const remote = await provider.fetchRemoteSnapshot();

      if (!remote) {
        throw new Error("No OneDrive DeckDuck snapshot was found yet.");
      }

      await this.commit((draft) => {
        applyRemotePersonalSnapshot(draft, remote.snapshot, "OneDrive sync");
      });

      await this.applySyncSuccess({
        direction: "pull",
        localHash: remote.hash,
        remoteHash: remote.hash,
        fileId: remote.fileId,
        fileName: remote.fileName,
        webUrl: remote.webUrl,
        eTag: remote.eTag,
        updatedAt: remote.updatedAt,
        nextRefreshToken: remote.nextRefreshToken
      });
    } catch (error) {
      await this.commit((draft) => {
        draft.sync.status = "error";
        draft.sync.lastError = error instanceof Error ? error.message : "Pull from OneDrive failed.";
      });
      throw error;
    }
  }

  async buildLocalSyncBackup(): Promise<{ filename: string; json: string }> {
    const payload = createBackupPayload(this.getState());
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    return {
      filename: `deckduck-sync-backup-${stamp}.json`,
      json: JSON.stringify(payload, null, 2)
    };
  }

  async updateManagedSettings(
    patch: Partial<AppState["managed"]["settings"]>,
    options?: { clearPayloadWhenDisabled?: boolean }
  ): Promise<void> {
    await this.commit((draft) => {
      draft.managed.settings = {
        ...draft.managed.settings,
        ...patch
      };

      if (!draft.managed.settings.enabled && options?.clearPayloadWhenDisabled !== false) {
        draft.managed.payload = undefined;
        draft.managed.settings.status = "idle";
        draft.managed.settings.lastError = undefined;
      }
    });
  }

  async refreshManagedConfig(force = false): Promise<ManagedValidationResult | null> {
    const state = this.getState();
    const effectiveSettings = getEffectiveManagedSettings(state);
    const effectivePayload = getEffectiveManagedPayload(state);

    if (!effectiveSettings.enabled || !effectiveSettings.endpointUrl) {
      return null;
    }

    if (!force && !shouldRefreshManagedConfig(effectiveSettings, effectivePayload)) {
      return null;
    }

    if (state.managed.policy.source === "policy-endpoint") {
      await this.commit((draft) => {
        draft.managed.policy.status = "loading";
        draft.managed.policy.lastError = undefined;
      });
    } else {
      await this.updateManagedSettings({
        status: "loading",
        lastError: undefined
      }, {
        clearPayloadWhenDisabled: false
      });
    }

    try {
      const result = await fetchManagedConfig(
        effectiveSettings.endpointUrl,
        effectiveSettings.allowedOrigins,
        {
          trustedByPolicy: state.managed.policy.source === "policy-endpoint"
        }
      );

      await this.commit((draft) => {
        if (draft.managed.policy.source === "policy-endpoint") {
          draft.managed.policy.payload = result.payload;
          draft.managed.policy.status = "ready";
          draft.managed.policy.lastFetchedAt = result.payload.fetchedAt;
          draft.managed.policy.lastError = undefined;
          return;
        }

        draft.managed.payload = result.payload;
        draft.managed.settings.status = "ready";
        draft.managed.settings.lastFetchedAt = result.payload.fetchedAt;
        draft.managed.settings.lastError = undefined;
      });

      return result;
    } catch (error) {
      await this.commit((draft) => {
        if (draft.managed.policy.source === "policy-endpoint") {
          draft.managed.policy.status = "error";
          draft.managed.policy.lastError = error instanceof Error ? error.message : "Managed config failed to load.";
          if (draft.managed.policy.payload?.endpointUrl !== draft.managed.policy.endpointUrl) {
            draft.managed.policy.payload = undefined;
          }
          return;
        }

        draft.managed.settings.status = "error";
        draft.managed.settings.lastError = error instanceof Error ? error.message : "Managed config failed to load.";
        if (draft.managed.payload?.endpointUrl !== draft.managed.settings.endpointUrl) {
          draft.managed.payload = undefined;
        }
      });

      throw error;
    }
  }

  async loadBundledManagedSample(samplePath = "samples/company-policy.json"): Promise<ManagedValidationResult> {
    const response = await fetch(chrome.runtime.getURL(samplePath), {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`Bundled company sample failed to load with ${response.status}.`);
    }

    const json = await response.json() as { config?: unknown };
    const result = validateManagedConfigDocumentFromExtension(json.config ?? json, samplePath);

    await this.commit((draft) => {
      draft.managed.payload = result.payload;
      draft.managed.settings.enabled = true;
      draft.managed.settings.status = "ready";
      draft.managed.settings.lastFetchedAt = result.payload.fetchedAt;
      draft.managed.settings.lastError = undefined;
    });

    return result;
  }

  async restoreGroup(snapshot: {
    group: GroupRecord;
    cards: CardRecord[];
    insertIndex: number;
    previousActiveGroupId?: string;
  }): Promise<void> {
    await this.commit((draft) => {
      if (draft.personal.groups.some((candidate) => candidate.id === snapshot.group.id)) {
        return;
      }

      const insertAt = Math.max(0, Math.min(snapshot.insertIndex, draft.personal.groups.length));
      draft.personal.groups.splice(insertAt, 0, {
        ...snapshot.group,
        source: "personal",
        locked: false,
        updatedAt: nowIso()
      });

      for (const card of snapshot.cards) {
        if (draft.personal.cards.some((candidate) => candidate.id === card.id)) {
          continue;
        }

        draft.personal.cards.push({
          ...card,
          groupId: snapshot.group.id,
          source: "personal",
          locked: false,
          updatedAt: nowIso()
        });
      }

      draft.personal.preferences.lastActiveGroupId =
        snapshot.previousActiveGroupId && draft.personal.groups.some((group) => group.id === snapshot.previousActiveGroupId)
          ? snapshot.previousActiveGroupId
          : snapshot.group.id;
    });
  }

  search(query: string): ReturnType<typeof searchCards> {
    const state = this.getState();
    return searchCards(state, query, getAllGroups(state), getAllCards(state));
  }

  private buildQuickAddPaletteAction(query: string): PaletteItem | undefined {
    try {
      const normalizedUrl = normalizeUrl(query);
      const duplicate = findDuplicateMatches(this.getState(), normalizedUrl)[0];

      return {
        id: `action-quick-add-${normalizedUrl}`,
        type: "action",
        title: `Add bookmark from ${compactUrlLabel(normalizedUrl)}`,
        subtitle: duplicate
          ? `A matching link already exists in ${duplicate.groupName || "your deck"}`
          : "Open the bookmark editor with this URL prefilled",
        priority: 126,
        actionId: "quick-add-url",
        actionValue: normalizedUrl
      };
    } catch {
      return undefined;
    }
  }

  private buildOpenUrlPaletteAction(query: string): PaletteItem | undefined {
    try {
      const normalizedUrl = normalizeUrl(query);

      return {
        id: `action-open-url-${normalizedUrl}`,
        type: "action",
        title: `Open ${compactUrlLabel(normalizedUrl)}`,
        subtitle: "Launch this exact URL in a new tab",
        priority: 132,
        actionId: "open-url",
        actionValue: normalizedUrl
      };
    } catch {
      return undefined;
    }
  }

  private buildWebSearchPaletteActions(query: string): PaletteItem[] {
    const prefs = this.getState().personal.preferences;

    return listSearchEngineDefinitions(prefs.enabledSearchEngines).map((engine, index) => ({
      id: `action-search-web-${engine.id}-${query.toLowerCase()}`,
      type: "action",
      title: `Search ${engine.title}`,
      subtitle:
        engine.id === prefs.defaultSearchEngine
          ? `Default web search for "${query}"`
          : `Search the web with ${engine.title}`,
      priority: engine.id === prefs.defaultSearchEngine ? 120 : 96 - index,
      keywords: [engine.title, engine.host, "search", "web", query],
      actionId: "search-web",
      actionValue: engine.id
    }));
  }

  getPaletteItems(query: string): PaletteItem[] {
    const state = this.getState();
    const items = buildCommandPaletteItems(
      state,
      getAllGroups(state),
      getAllCards(state),
      state.personal.preferences.lastActiveGroupId
    );
    const normalizedQuery = query.trim();

    if (!normalizedQuery) {
      const bookmarkItems = items.filter((item) => item.type === "bookmark").slice(0, 8);
      const groupItems = items.filter((item) => item.type === "group");
      const actionItems = items.filter((item) => item.type === "action");
      return [...bookmarkItems, ...groupItems, ...actionItems];
    }

    const filteredItems = filterPaletteItems(items, normalizedQuery).slice(0, 24);
    const quickAddAction = this.buildQuickAddPaletteAction(normalizedQuery);
    const openUrlAction = this.buildOpenUrlPaletteAction(normalizedQuery);
    const webSearchActions = this.buildWebSearchPaletteActions(normalizedQuery);
    const promotedItems = [openUrlAction, quickAddAction, ...webSearchActions].filter(Boolean) as PaletteItem[];
    const seenIds = new Set<string>();

    return [...promotedItems, ...filteredItems].filter((item) => {
      if (seenIds.has(item.id)) {
        return false;
      }

      seenIds.add(item.id);
      return true;
    });
  }

  getDuplicates(url: string, excludeCardId?: string): DuplicateMatch[] {
    return findDuplicateMatches(this.getState(), url, excludeCardId);
  }
}
