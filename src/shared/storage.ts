import {
  DEFAULT_ACCENT,
  SCHEMA_VERSION,
  STORAGE_KEY
} from "./constants";
import { createDefaultPreferences, createDefaultState, createEmptyGroup } from "./defaults";
import {
  normalizeManagedOriginAllowlist,
  validateManagedConfigDocumentFromExtension,
  validateManagedEndpoint
} from "./managed-config";
import { coerceSearchEngineIds, isSearchEngineId } from "./search-engines";
import type {
  AppState,
  CardRecord,
  GroupRecord,
  ManagedPolicyDocument,
  ManagedPolicyState,
  ManagedConfigPayload,
  ManagedConfigSettings,
  PersonalSecurityState,
  Preferences
} from "./types";
import { dedupeRecents, normalizeHexColor, nowIso, normalizeMediaUrl, normalizeUrl, reindexRecords } from "./utils";

function normalizePreferences(rawValue: unknown): Preferences {
  const defaults = createDefaultPreferences();
  const raw = typeof rawValue === "object" && rawValue ? rawValue : {};
  const rawPreferences = raw as Partial<Preferences>;

  return {
    ...defaults,
    ...rawPreferences,
    workspaceMode:
      rawPreferences.workspaceMode === "company" || rawPreferences.workspaceMode === "individual"
        ? rawPreferences.workspaceMode
        : defaults.workspaceMode,
    defaultSearchEngine:
      typeof rawPreferences.defaultSearchEngine === "string" && isSearchEngineId(rawPreferences.defaultSearchEngine)
        ? rawPreferences.defaultSearchEngine
        : defaults.defaultSearchEngine,
    enabledSearchEngines: (() => {
      const enabled = coerceSearchEngineIds(rawPreferences.enabledSearchEngines);
      if (enabled.length) {
        return enabled;
      }

      if (Array.isArray(rawPreferences.enabledSearchEngines)) {
        return [];
      }

      return defaults.enabledSearchEngines;
    })(),
    cardShape:
      rawPreferences.cardShape === "off" ||
      rawPreferences.cardShape === "compact" ||
      rawPreferences.cardShape === "balanced" ||
      rawPreferences.cardShape === "rich"
        ? rawPreferences.cardShape
        : defaults.cardShape,
    recentStripStyle:
      rawPreferences.recentStripStyle === "full" ||
      rawPreferences.recentStripStyle === "slim" ||
      rawPreferences.recentStripStyle === "hidden"
        ? rawPreferences.recentStripStyle
        : rawPreferences.recentSectionEnabled === false
          ? "hidden"
          : defaults.recentStripStyle,
    maxCardsPerRow:
      rawPreferences.maxCardsPerRow === "4" ||
      rawPreferences.maxCardsPerRow === "5" ||
      rawPreferences.maxCardsPerRow === "6" ||
      rawPreferences.maxCardsPerRow === "auto"
        ? rawPreferences.maxCardsPerRow
        : defaults.maxCardsPerRow,
    accentColor:
      typeof rawPreferences.accentColor === "string" && rawPreferences.accentColor.trim()
        ? normalizeHexColor(rawPreferences.accentColor)
        : defaults.accentColor,
    wallpaper: {
      ...defaults.wallpaper,
      ...(rawPreferences.wallpaper || {})
    },
    dismissedBannerIds: Array.isArray(rawPreferences.dismissedBannerIds)
      ? rawPreferences.dismissedBannerIds.filter(Boolean)
      : []
  };
}

function normalizeGroup(rawGroup: unknown, source: "personal" | "managed", index: number): GroupRecord | null {
  if (!rawGroup || typeof rawGroup !== "object") {
    return null;
  }

  const group = rawGroup as Partial<GroupRecord>;
  const stamp = nowIso();

  return {
    id: typeof group.id === "string" && group.id ? group.id : `group-${index}`,
    name: typeof group.name === "string" && group.name.trim() ? group.name.trim() : `Group ${index + 1}`,
    accentColor: typeof group.accentColor === "string" && group.accentColor ? group.accentColor : DEFAULT_ACCENT,
    pinned: Boolean(group.pinned),
    order: typeof group.order === "number" ? group.order : index,
    createdAt: typeof group.createdAt === "string" ? group.createdAt : stamp,
    updatedAt: typeof group.updatedAt === "string" ? group.updatedAt : stamp,
    source,
    locked: source === "managed" ? Boolean(group.locked) : false
  };
}

function normalizeCard(rawCard: unknown, source: "personal" | "managed", index: number): CardRecord | null {
  if (!rawCard || typeof rawCard !== "object") {
    return null;
  }

  const card = rawCard as Partial<CardRecord>;
  const stamp = nowIso();

  try {
    return {
      id: typeof card.id === "string" && card.id ? card.id : `card-${index}`,
      groupId: typeof card.groupId === "string" ? card.groupId : "",
      title: typeof card.title === "string" && card.title.trim() ? card.title.trim() : "Untitled",
      url: typeof card.url === "string" ? normalizeUrl(card.url) : "https://example.com",
      note: typeof card.note === "string" ? card.note.trim() : undefined,
      tag: typeof card.tag === "string" ? card.tag.trim() : undefined,
      accentColor: typeof card.accentColor === "string" ? card.accentColor : undefined,
      thumbnailMode:
        card.thumbnailMode === "upload" || card.thumbnailMode === "url" || card.thumbnailMode === "managed"
          ? card.thumbnailMode
          : "none",
      thumbnailUrl:
        typeof card.thumbnailUrl === "string" && card.thumbnailUrl
          ? normalizeMediaUrl(card.thumbnailUrl)
          : undefined,
      pinned: Boolean(card.pinned),
      order: typeof card.order === "number" ? card.order : index,
      createdAt: typeof card.createdAt === "string" ? card.createdAt : stamp,
      updatedAt: typeof card.updatedAt === "string" ? card.updatedAt : stamp,
      usageCount: typeof card.usageCount === "number" ? card.usageCount : 0,
      lastUsedAt: typeof card.lastUsedAt === "string" ? card.lastUsedAt : undefined,
      source,
      locked: source === "managed" ? Boolean(card.locked) : false,
      openMode: card.openMode === "new" ? "new" : "current"
    };
  } catch {
    return null;
  }
}

function normalizeManagedSettings(rawValue: unknown): ManagedConfigSettings {
  const raw = typeof rawValue === "object" && rawValue ? rawValue : {};
  const rawAllowedOrigins = (raw as Partial<ManagedConfigSettings>).allowedOrigins;
  let allowedOrigins: string[] = [];

  if (Array.isArray(rawAllowedOrigins)) {
    try {
      allowedOrigins = normalizeManagedOriginAllowlist(
        rawAllowedOrigins.filter((value): value is string => typeof value === "string")
      );
    } catch {
      allowedOrigins = [];
    }
  }

  return {
    enabled: Boolean((raw as Partial<ManagedConfigSettings>).enabled),
    endpointUrl: typeof (raw as Partial<ManagedConfigSettings>).endpointUrl === "string"
      ? (raw as Partial<ManagedConfigSettings>).endpointUrl!.trim()
      : "",
    allowedOrigins,
    status:
      (raw as Partial<ManagedConfigSettings>).status === "loading" ||
      (raw as Partial<ManagedConfigSettings>).status === "ready" ||
      (raw as Partial<ManagedConfigSettings>).status === "error"
        ? (raw as Partial<ManagedConfigSettings>).status!
        : "idle",
    lastFetchedAt:
      typeof (raw as Partial<ManagedConfigSettings>).lastFetchedAt === "string"
        ? (raw as Partial<ManagedConfigSettings>).lastFetchedAt
        : undefined,
    lastError:
      typeof (raw as Partial<ManagedConfigSettings>).lastError === "string"
        ? (raw as Partial<ManagedConfigSettings>).lastError
        : undefined
  };
}

function createEmptyManagedPolicyState(): ManagedPolicyState {
  return {
    source: "none",
    forceCompanyMode: false,
    endpointUrl: "",
    allowedOrigins: [],
    status: "idle"
  };
}

function normalizeManagedPayload(rawValue: unknown): ManagedConfigPayload | undefined {
  if (!rawValue || typeof rawValue !== "object") {
    return undefined;
  }

  const raw = rawValue as Partial<ManagedConfigPayload>;

  if (!raw.endpointUrl || !raw.sourceOrigin || !raw.fetchedAt) {
    return undefined;
  }

  const groups = Array.isArray(raw.groups)
    ? raw.groups.map((group, index) => normalizeGroup(group, "managed", index)).filter(Boolean) as GroupRecord[]
    : [];

  const cards = Array.isArray(raw.cards)
    ? raw.cards.map((card, index) => normalizeCard(card, "managed", index)).filter(Boolean) as CardRecord[]
    : [];

  return {
    endpointUrl: raw.endpointUrl,
    sourceOrigin: raw.sourceOrigin,
    fetchedAt: raw.fetchedAt,
    banner:
      raw.banner && typeof raw.banner === "object"
        ? {
            id: typeof raw.banner.id === "string" ? raw.banner.id : "banner",
            text: typeof raw.banner.text === "string" ? raw.banner.text : "",
            tone:
              raw.banner.tone === "success" || raw.banner.tone === "warning" || raw.banner.tone === "info"
                ? raw.banner.tone
                : "info",
            dismissible: Boolean(raw.banner.dismissible),
            ctaLabel: typeof raw.banner.ctaLabel === "string" ? raw.banner.ctaLabel : undefined,
            ctaUrl: typeof raw.banner.ctaUrl === "string" ? raw.banner.ctaUrl : undefined,
            expiresAt: typeof raw.banner.expiresAt === "string" ? raw.banner.expiresAt : undefined
          }
        : undefined,
    branding:
      raw.branding && typeof raw.branding === "object"
        ? {
            companyName: typeof raw.branding.companyName === "string" ? raw.branding.companyName.trim() || undefined : undefined,
            shortName: typeof raw.branding.shortName === "string" ? raw.branding.shortName.trim() || undefined : undefined,
            logoUrl: typeof raw.branding.logoUrl === "string" ? raw.branding.logoUrl : undefined
          }
        : undefined,
    themeOverrides: raw.themeOverrides,
    wallpaper: raw.wallpaper,
    groups: reindexRecords(groups),
    cards: cards.filter((card) => groups.some((group) => group.id === card.groupId))
  };
}

function normalizePersonalSecurity(rawValue: unknown): PersonalSecurityState {
  const raw = typeof rawValue === "object" && rawValue ? rawValue : {};
  const companyModeLock = (raw as Partial<PersonalSecurityState>).companyModeLock;

  return {
    companyModeLock:
      companyModeLock && typeof companyModeLock === "object"
        ? {
            enabled: Boolean(companyModeLock.enabled),
            passcodeHash:
              typeof companyModeLock.passcodeHash === "string" && companyModeLock.passcodeHash.trim()
                ? companyModeLock.passcodeHash
                : undefined,
            hint:
              typeof companyModeLock.hint === "string" && companyModeLock.hint.trim()
                ? companyModeLock.hint.trim()
                : undefined
          }
        : {
            enabled: false
          }
  };
}

async function loadManagedPolicyState(): Promise<ManagedPolicyState> {
  const empty = createEmptyManagedPolicyState();

  try {
    const raw = await chrome.storage.managed.get(null) as Partial<ManagedPolicyDocument>;
    const forceCompanyMode =
      typeof raw.forceCompanyMode === "boolean"
        ? raw.forceCompanyMode
        : Boolean(raw.endpointUrl || raw.config);
    const endpointUrl = typeof raw.endpointUrl === "string" ? raw.endpointUrl.trim() : "";
    let allowedOrigins: string[] = [];

    if (Array.isArray(raw.allowedOrigins)) {
      try {
        allowedOrigins = normalizeManagedOriginAllowlist(raw.allowedOrigins.filter((value): value is string => typeof value === "string"));
      } catch (error) {
        return {
          ...empty,
          forceCompanyMode,
          endpointUrl,
          status: "error",
          lastError: error instanceof Error ? error.message : "Policy-managed approved origins were invalid."
        };
      }
    }

    if (raw.config && typeof raw.config === "object") {
      try {
        const result = validateManagedConfigDocumentFromExtension(raw.config, "policy-company-config.json");
        return {
          source: "policy-config",
          forceCompanyMode,
          endpointUrl,
          allowedOrigins,
          status: "ready",
          lastFetchedAt: result.payload.fetchedAt,
          payload: result.payload
        };
      } catch (error) {
        return {
          source: "policy-config",
          forceCompanyMode,
          endpointUrl,
          allowedOrigins,
          status: "error",
          lastError: error instanceof Error ? error.message : "Policy-managed company config failed validation."
        };
      }
    }

    if (endpointUrl) {
      try {
        validateManagedEndpoint(endpointUrl, allowedOrigins, { trustedByPolicy: true });
        return {
          source: "policy-endpoint",
          forceCompanyMode,
          endpointUrl,
          allowedOrigins,
          status: "idle"
        };
      } catch (error) {
        return {
          source: "policy-endpoint",
          forceCompanyMode,
          endpointUrl,
          allowedOrigins,
          status: "error",
          lastError: error instanceof Error ? error.message : "Policy-managed endpoint URL is invalid."
        };
      }
    }

    return {
      ...empty,
      forceCompanyMode
    };
  } catch {
    return empty;
  }
}

function applyManagedPolicy(state: AppState, policy: ManagedPolicyState): AppState {
  return {
    ...state,
    managed: {
      ...state.managed,
      policy
    }
  };
}

export function coerceAppState(rawValue: unknown): AppState {
  const defaults = createDefaultState();
  const raw = typeof rawValue === "object" && rawValue ? rawValue : {};
  const personal = (raw as Partial<AppState>).personal || defaults.personal;
  const managed = (raw as Partial<AppState>).managed || defaults.managed;
  const groups = Array.isArray(personal.groups)
    ? personal.groups.map((group, index) => normalizeGroup(group, "personal", index)).filter(Boolean) as GroupRecord[]
    : defaults.personal.groups;
  const cards = Array.isArray(personal.cards)
    ? personal.cards.map((card, index) => normalizeCard(card, "personal", index)).filter(Boolean) as CardRecord[]
    : defaults.personal.cards;
  const safeGroups = groups.length > 0 ? reindexRecords(groups) : [createEmptyGroup()];
  const safeCards = cards.filter((card) => safeGroups.some((group) => group.id === card.groupId));

  return {
    schemaVersion: SCHEMA_VERSION,
    personal: {
      groups: safeGroups,
      cards: safeCards,
      preferences: normalizePreferences(personal.preferences),
      onboarding:
        personal.onboarding && typeof personal.onboarding === "object"
          ? {
              completed: Boolean(personal.onboarding.completed),
              completedAt:
                typeof personal.onboarding.completedAt === "string"
                  ? personal.onboarding.completedAt
                  : undefined
            }
          : defaults.personal.onboarding,
      security: normalizePersonalSecurity(personal.security),
      metadata:
        personal.metadata && typeof personal.metadata === "object"
          ? {
              lastExportedAt:
                typeof personal.metadata.lastExportedAt === "string"
                  ? personal.metadata.lastExportedAt
                  : undefined,
              lastImportedAt:
                typeof personal.metadata.lastImportedAt === "string"
                  ? personal.metadata.lastImportedAt
                  : undefined,
              lastImportedFrom:
                typeof personal.metadata.lastImportedFrom === "string"
                  ? personal.metadata.lastImportedFrom
                  : undefined
            }
          : {}
    },
    managed: {
      settings: normalizeManagedSettings(managed.settings),
      payload: normalizeManagedPayload(managed.payload),
      policy: createEmptyManagedPolicyState()
    },
    recent: {
      cardIds: Array.isArray((raw as Partial<AppState>).recent?.cardIds)
        ? dedupeRecents((raw as Partial<AppState>).recent!.cardIds)
        : []
    },
    sync:
      (raw as Partial<AppState>).sync && typeof (raw as Partial<AppState>).sync === "object"
        ? {
            provider:
              (raw as Partial<AppState>).sync!.provider === "onedrive" ||
              (raw as Partial<AppState>).sync!.provider === "google-drive" ||
              (raw as Partial<AppState>).sync!.provider === "enterprise-roaming"
                ? (raw as Partial<AppState>).sync!.provider
                : "none",
            enabled: Boolean((raw as Partial<AppState>).sync!.enabled),
            status:
              (raw as Partial<AppState>).sync!.status === "not-configured" ||
              (raw as Partial<AppState>).sync!.status === "signed-out" ||
              (raw as Partial<AppState>).sync!.status === "connecting" ||
              (raw as Partial<AppState>).sync!.status === "ready" ||
              (raw as Partial<AppState>).sync!.status === "syncing" ||
              (raw as Partial<AppState>).sync!.status === "conflict" ||
              (raw as Partial<AppState>).sync!.status === "error"
                ? (raw as Partial<AppState>).sync!.status
                : "disabled",
            lastError:
              typeof (raw as Partial<AppState>).sync!.lastError === "string"
                ? (raw as Partial<AppState>).sync!.lastError
                : undefined,
            lastSyncedAt:
              typeof (raw as Partial<AppState>).sync!.lastSyncedAt === "string"
                ? (raw as Partial<AppState>).sync!.lastSyncedAt
                : undefined,
            lastSyncDirection:
              (raw as Partial<AppState>).sync!.lastSyncDirection === "push" ||
              (raw as Partial<AppState>).sync!.lastSyncDirection === "pull" ||
              (raw as Partial<AppState>).sync!.lastSyncDirection === "sync"
                ? (raw as Partial<AppState>).sync!.lastSyncDirection
                : undefined,
            lastSyncedHash:
              typeof (raw as Partial<AppState>).sync!.lastSyncedHash === "string"
                ? (raw as Partial<AppState>).sync!.lastSyncedHash
                : undefined,
            lastRemoteHash:
              typeof (raw as Partial<AppState>).sync!.lastRemoteHash === "string"
                ? (raw as Partial<AppState>).sync!.lastRemoteHash
                : undefined,
            onedrive:
              (raw as Partial<AppState>).sync!.onedrive && typeof (raw as Partial<AppState>).sync!.onedrive === "object"
                ? {
                    clientId:
                      typeof (raw as Partial<AppState>).sync!.onedrive!.clientId === "string"
                        ? (raw as Partial<AppState>).sync!.onedrive!.clientId.trim()
                        : "",
                    tenant:
                      typeof (raw as Partial<AppState>).sync!.onedrive!.tenant === "string" &&
                      (raw as Partial<AppState>).sync!.onedrive!.tenant.trim()
                        ? (raw as Partial<AppState>).sync!.onedrive!.tenant.trim()
                        : "common",
                    refreshToken:
                      typeof (raw as Partial<AppState>).sync!.onedrive!.refreshToken === "string"
                        ? (raw as Partial<AppState>).sync!.onedrive!.refreshToken
                        : undefined,
                    accountId:
                      typeof (raw as Partial<AppState>).sync!.onedrive!.accountId === "string"
                        ? (raw as Partial<AppState>).sync!.onedrive!.accountId
                        : undefined,
                    accountLabel:
                      typeof (raw as Partial<AppState>).sync!.onedrive!.accountLabel === "string"
                        ? (raw as Partial<AppState>).sync!.onedrive!.accountLabel
                        : undefined,
                    accountEmail:
                      typeof (raw as Partial<AppState>).sync!.onedrive!.accountEmail === "string"
                        ? (raw as Partial<AppState>).sync!.onedrive!.accountEmail
                        : undefined,
                    remoteFileId:
                      typeof (raw as Partial<AppState>).sync!.onedrive!.remoteFileId === "string"
                        ? (raw as Partial<AppState>).sync!.onedrive!.remoteFileId
                        : undefined,
                    remoteFileName:
                      typeof (raw as Partial<AppState>).sync!.onedrive!.remoteFileName === "string"
                        ? (raw as Partial<AppState>).sync!.onedrive!.remoteFileName
                        : undefined,
                    remoteFileWebUrl:
                      typeof (raw as Partial<AppState>).sync!.onedrive!.remoteFileWebUrl === "string"
                        ? (raw as Partial<AppState>).sync!.onedrive!.remoteFileWebUrl
                        : undefined,
                    remoteETag:
                      typeof (raw as Partial<AppState>).sync!.onedrive!.remoteETag === "string"
                        ? (raw as Partial<AppState>).sync!.onedrive!.remoteETag
                        : undefined
                  }
                : defaults.sync.onedrive,
            conflict:
              (raw as Partial<AppState>).sync!.conflict && typeof (raw as Partial<AppState>).sync!.conflict === "object"
                ? {
                    detectedAt:
                      typeof (raw as Partial<AppState>).sync!.conflict!.detectedAt === "string"
                        ? (raw as Partial<AppState>).sync!.conflict!.detectedAt
                        : "",
                    localHash:
                      typeof (raw as Partial<AppState>).sync!.conflict!.localHash === "string"
                        ? (raw as Partial<AppState>).sync!.conflict!.localHash
                        : "",
                    remoteHash:
                      typeof (raw as Partial<AppState>).sync!.conflict!.remoteHash === "string"
                        ? (raw as Partial<AppState>).sync!.conflict!.remoteHash
                        : "",
                    remoteUpdatedAt:
                      typeof (raw as Partial<AppState>).sync!.conflict!.remoteUpdatedAt === "string"
                        ? (raw as Partial<AppState>).sync!.conflict!.remoteUpdatedAt
                        : undefined,
                    remoteFileId:
                      typeof (raw as Partial<AppState>).sync!.conflict!.remoteFileId === "string"
                        ? (raw as Partial<AppState>).sync!.conflict!.remoteFileId
                        : undefined
                  }
                : undefined
          }
        : defaults.sync,
    workspace:
      (raw as Partial<AppState>).workspace && typeof (raw as Partial<AppState>).workspace === "object"
        ? {
            personalWorkspaceId:
              typeof (raw as Partial<AppState>).workspace!.personalWorkspaceId === "string"
                ? (raw as Partial<AppState>).workspace!.personalWorkspaceId
                : "personal-default",
            managedWorkspaceId:
              typeof (raw as Partial<AppState>).workspace!.managedWorkspaceId === "string"
                ? (raw as Partial<AppState>).workspace!.managedWorkspaceId
                : undefined,
            teamSpacesEnabled: Boolean((raw as Partial<AppState>).workspace!.teamSpacesEnabled)
          }
        : defaults.workspace
  };
}

async function loadLocalAppState(): Promise<AppState> {
  const result = await chrome.storage.local.get(STORAGE_KEY);

  if (!result[STORAGE_KEY]) {
    const fresh = createDefaultState();
    await saveAppState(fresh);
    return coerceAppState(fresh);
  }

  const coerced = coerceAppState(result[STORAGE_KEY]);
  await saveAppState(coerced);
  return coerced;
}

export async function loadAppState(): Promise<AppState> {
  const [localState, policyState] = await Promise.all([
    loadLocalAppState(),
    loadManagedPolicyState()
  ]);

  return applyManagedPolicy(localState, policyState);
}

export async function saveAppState(state: AppState): Promise<void> {
  const { policy, ...managed } = state.managed;

  await chrome.storage.local.set({
    [STORAGE_KEY]: {
      ...state,
      managed,
      schemaVersion: SCHEMA_VERSION
    }
  });
}

export async function resetAppState(): Promise<AppState> {
  const fresh = createDefaultState();
  await saveAppState(fresh);
  return applyManagedPolicy(fresh, await loadManagedPolicyState());
}

export function subscribeToState(listener: (state: AppState) => void): () => void {
  const onChanged = async (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => {
    if (areaName === "local" && changes[STORAGE_KEY]) {
      const policyState = await loadManagedPolicyState();
      listener(applyManagedPolicy(coerceAppState(changes[STORAGE_KEY].newValue), policyState));
      return;
    }

    if (areaName === "managed") {
      const [localState, policyState] = await Promise.all([
        loadLocalAppState(),
        loadManagedPolicyState()
      ]);
      listener(applyManagedPolicy(localState, policyState));
    }
  };

  chrome.storage.onChanged.addListener(onChanged);
  return () => chrome.storage.onChanged.removeListener(onChanged);
}
