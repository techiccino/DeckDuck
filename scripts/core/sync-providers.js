export const plannedSyncProviders = [
  {
    id: "onedrive",
    title: "OneDrive Sync",
    status: "planned",
    notes: "Would attach a sync adapter to the personal storage model and resolve bookmark and image conflicts."
  },
  {
    id: "google-drive",
    title: "Google Drive Sync",
    status: "planned",
    notes: "Would reuse the same sync bridge contract with a Drive-backed file or app-data strategy."
  },
  {
    id: "enterprise-roaming",
    title: "Enterprise Roaming Profile",
    status: "planned",
    notes: "Reserved for future corporate profile-aware sync providers and policy enforcement."
  }
];

export function describeSyncProviders() {
  return structuredClone(plannedSyncProviders);
}

export function createSyncBridge() {
  throw new Error("Sync providers are not implemented in this MVP.");
}
