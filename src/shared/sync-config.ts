import type { SyncPlaceholderState } from "./types";

// DeckDuck's built-in public Microsoft application registration for OneDrive personal sync.
// Client IDs are public identifiers, not secrets.
export const BUILT_IN_ONEDRIVE_CLIENT_ID = "514780e8-c2e0-4a6f-81a3-918643154d5f";
export const BUILT_IN_ONEDRIVE_TENANT = "common";
export const EXPOSE_ADVANCED_ONEDRIVE_OVERRIDE = false;

export function hasBuiltInOneDriveClientId(): boolean {
  return Boolean(BUILT_IN_ONEDRIVE_CLIENT_ID.trim());
}

export function shouldExposeAdvancedOneDriveOverride(): boolean {
  return EXPOSE_ADVANCED_ONEDRIVE_OVERRIDE || !hasBuiltInOneDriveClientId();
}

export function getResolvedOneDriveConfig(sync: SyncPlaceholderState): {
  clientId: string;
  tenant: string;
  source: "built-in" | "custom" | "missing";
} {
  const customClientId = sync.onedrive.clientId.trim();
  const customTenant = sync.onedrive.tenant.trim();
  const customOverrideEnabled = shouldExposeAdvancedOneDriveOverride();

  if (customOverrideEnabled && customClientId) {
    return {
      clientId: customClientId,
      tenant: customTenant || BUILT_IN_ONEDRIVE_TENANT,
      source: "custom"
    };
  }

  if (hasBuiltInOneDriveClientId()) {
    return {
      clientId: BUILT_IN_ONEDRIVE_CLIENT_ID.trim(),
      tenant: BUILT_IN_ONEDRIVE_TENANT,
      source: "built-in"
    };
  }

  return {
    clientId: "",
    tenant: customTenant || BUILT_IN_ONEDRIVE_TENANT,
    source: "missing"
  };
}
