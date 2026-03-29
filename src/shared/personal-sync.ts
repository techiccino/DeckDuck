import type { AppState, PersonalSyncSnapshot, SyncablePreferences } from "./types";
import { SCHEMA_VERSION } from "./constants";
import { coerceAppState } from "./storage";
import { nowIso } from "./utils";

function toSyncablePreferences(state: AppState): SyncablePreferences {
  const {
    workspaceMode: _workspaceMode,
    lastActiveGroupId: _lastActiveGroupId,
    dismissedBannerIds: _dismissedBannerIds,
    ...rest
  } = state.personal.preferences;

  return structuredClone(rest);
}

function toSyncableCards(state: AppState): PersonalSyncSnapshot["personal"]["cards"] {
  return state.personal.cards.map((card) => ({
    ...structuredClone(card),
    usageCount: 0,
    lastUsedAt: undefined
  }));
}

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => stableValue(item));
  }

  if (value && typeof value === "object") {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((result, key) => {
        result[key] = stableValue((value as Record<string, unknown>)[key]);
        return result;
      }, {});
  }

  return value;
}

async function sha256Base64Url(contents: string): Promise<string> {
  const bytes = new TextEncoder().encode(contents);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const raw = Array.from(new Uint8Array(digest), (value) => String.fromCharCode(value)).join("");
  return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function createPersonalSyncSnapshot(state: AppState): PersonalSyncSnapshot {
  return {
    exportedAt: nowIso(),
    schemaVersion: SCHEMA_VERSION,
    app: "DeckDuck",
    kind: "personal-sync",
    personal: {
      groups: structuredClone(state.personal.groups),
      cards: toSyncableCards(state),
      preferences: toSyncablePreferences(state),
      onboarding: structuredClone(state.personal.onboarding)
    }
  };
}

export function serializePersonalSyncSnapshot(snapshot: PersonalSyncSnapshot): string {
  return JSON.stringify(snapshot, null, 2);
}

export async function hashPersonalSyncSnapshot(snapshot: PersonalSyncSnapshot): Promise<string> {
  return sha256Base64Url(
    JSON.stringify(
      stableValue({
        schemaVersion: snapshot.schemaVersion,
        app: snapshot.app,
        kind: snapshot.kind,
        personal: snapshot.personal
      })
    )
  );
}

export function parsePersonalSyncSnapshot(contents: string): PersonalSyncSnapshot {
  const parsed = JSON.parse(contents) as Partial<PersonalSyncSnapshot>;

  if (parsed.app !== "DeckDuck" || parsed.kind !== "personal-sync" || !parsed.personal) {
    throw new Error("This file is not a DeckDuck personal sync snapshot.");
  }

  const base = coerceAppState({
    personal: {
      groups: parsed.personal.groups,
      cards: parsed.personal.cards,
      preferences: {
        ...parsed.personal.preferences,
        workspaceMode: "individual",
        dismissedBannerIds: [],
        lastActiveGroupId: undefined
      },
      onboarding: parsed.personal.onboarding,
      security: {
        companyModeLock: {
          enabled: false
        }
      },
      metadata: {}
    }
  } as Partial<AppState>);

  return {
    exportedAt: typeof parsed.exportedAt === "string" ? parsed.exportedAt : nowIso(),
    schemaVersion: parsed.schemaVersion || SCHEMA_VERSION,
    app: "DeckDuck",
    kind: "personal-sync",
    personal: {
      groups: base.personal.groups,
      cards: base.personal.cards,
      preferences: toSyncablePreferences(base),
      onboarding: base.personal.onboarding
    }
  };
}
