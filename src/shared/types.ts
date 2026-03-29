export type ThemeMode = "light" | "dark" | "system";
export type WorkspaceMode = "individual" | "company";
export type CardSize = "compact" | "normal" | "large";
export type CardShape = "off" | "compact" | "balanced" | "rich";
export type LayoutDensity = "comfortable" | "cozy" | "compact";
export type CardRowLimit = "auto" | "4" | "5" | "6";
export type RecentStripStyle = "full" | "slim" | "hidden";
export type WallpaperMode = "none" | "upload" | "managed";
export type WallpaperFit = "cover" | "contain" | "fill";
export type SortMode = "manual" | "recent";
export type RecordSource = "personal" | "managed";
export type CardThumbnailMode = "none" | "upload" | "url" | "managed";
export type AnnouncementTone = "info" | "success" | "warning";
export type ManagedStatus = "idle" | "loading" | "ready" | "error";
export type ManagedPolicySource = "none" | "policy-config" | "policy-endpoint";
export type SyncProviderId = "none" | "onedrive" | "google-drive" | "enterprise-roaming";
export type SyncStatus = "disabled" | "not-configured" | "signed-out" | "connecting" | "ready" | "syncing" | "conflict" | "error";
export type SyncDirection = "push" | "pull" | "sync";
export type SearchEngineId = "google" | "bing" | "duckduckgo" | "brave";

export interface WallpaperSettings {
  mode: WallpaperMode;
  imageUrl?: string;
  fit: WallpaperFit;
  blur: number;
  dimness: number;
  overlayOpacity: number;
}

export interface Preferences {
  themeMode: ThemeMode;
  workspaceMode: WorkspaceMode;
  accentColor: string;
  defaultSearchEngine: SearchEngineId;
  enabledSearchEngines: SearchEngineId[];
  cardSize: CardSize;
  cardShape: CardShape;
  density: LayoutDensity;
  maxCardsPerRow: CardRowLimit;
  showNotes: boolean;
  showUrls: boolean;
  commandPaletteTips: boolean;
  focusMode: boolean;
  recentSectionEnabled: boolean;
  recentStripStyle: RecentStripStyle;
  smartSort: SortMode;
  wallpaper: WallpaperSettings;
  lastActiveGroupId?: string;
  dismissedBannerIds: string[];
}

export interface GroupRecord {
  id: string;
  name: string;
  accentColor: string;
  pinned: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
  source: RecordSource;
  locked?: boolean;
}

export interface CardRecord {
  id: string;
  groupId: string;
  title: string;
  url: string;
  note?: string;
  tag?: string;
  accentColor?: string;
  thumbnailMode: CardThumbnailMode;
  thumbnailUrl?: string;
  pinned: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
  usageCount: number;
  lastUsedAt?: string;
  source: RecordSource;
  locked?: boolean;
  openMode: "current" | "new";
}

export interface AnnouncementBanner {
  id: string;
  text: string;
  tone: AnnouncementTone;
  dismissible: boolean;
  ctaLabel?: string;
  ctaUrl?: string;
  expiresAt?: string;
}

export interface ManagedWallpaper {
  imageUrl: string;
  fit?: WallpaperFit;
  blur?: number;
  dimness?: number;
  overlayOpacity?: number;
}

export interface ManagedThemeOverrides {
  accentColor?: string;
  cardSize?: CardSize;
  cardShape?: CardShape;
  density?: LayoutDensity;
}

export interface ManagedBranding {
  companyName?: string;
  shortName?: string;
  logoUrl?: string;
}

export interface ManagedConfigSettings {
  enabled: boolean;
  endpointUrl: string;
  allowedOrigins: string[];
  status: ManagedStatus;
  lastFetchedAt?: string;
  lastError?: string;
}

export interface ManagedConfigPayload {
  endpointUrl: string;
  sourceOrigin: string;
  fetchedAt: string;
  banner?: AnnouncementBanner;
  branding?: ManagedBranding;
  themeOverrides?: ManagedThemeOverrides;
  wallpaper?: ManagedWallpaper;
  groups: GroupRecord[];
  cards: CardRecord[];
}

export interface ManagedPolicyDocument {
  forceCompanyMode?: boolean;
  endpointUrl?: string;
  allowedOrigins?: string[];
  config?: ManagedConfigDocument;
}

export interface ManagedPolicyState {
  source: ManagedPolicySource;
  forceCompanyMode: boolean;
  endpointUrl: string;
  allowedOrigins: string[];
  status: ManagedStatus;
  lastFetchedAt?: string;
  lastError?: string;
  payload?: ManagedConfigPayload;
}

export interface ManagedState {
  settings: ManagedConfigSettings;
  payload?: ManagedConfigPayload;
  policy: ManagedPolicyState;
}

export interface OnboardingState {
  completed: boolean;
  completedAt?: string;
}

export interface CompanyModeLockState {
  enabled: boolean;
  passcodeHash?: string;
  hint?: string;
}

export interface PersonalSecurityState {
  companyModeLock: CompanyModeLockState;
}

export interface DataTransferMetadata {
  lastExportedAt?: string;
  lastImportedAt?: string;
  lastImportedFrom?: string;
}

export interface PersonalState {
  groups: GroupRecord[];
  cards: CardRecord[];
  preferences: Preferences;
  onboarding: OnboardingState;
  security: PersonalSecurityState;
  metadata: DataTransferMetadata;
}

export interface RecentState {
  cardIds: string[];
}

export interface OneDriveSyncState {
  clientId: string;
  tenant: string;
  refreshToken?: string;
  accountId?: string;
  accountLabel?: string;
  accountEmail?: string;
  remoteFileId?: string;
  remoteFileName?: string;
  remoteFileWebUrl?: string;
  remoteETag?: string;
}

export interface SyncConflictState {
  detectedAt: string;
  localHash: string;
  remoteHash: string;
  remoteUpdatedAt?: string;
  remoteFileId?: string;
}

export interface SyncPlaceholderState {
  provider: SyncProviderId;
  enabled: boolean;
  status: SyncStatus;
  lastError?: string;
  lastSyncedAt?: string;
  lastSyncDirection?: SyncDirection;
  lastSyncedHash?: string;
  lastRemoteHash?: string;
  onedrive: OneDriveSyncState;
  conflict?: SyncConflictState;
}

export interface WorkspacePlaceholderState {
  personalWorkspaceId: string;
  managedWorkspaceId?: string;
  teamSpacesEnabled: boolean;
}

export interface AppState {
  schemaVersion: number;
  personal: PersonalState;
  managed: ManagedState;
  recent: RecentState;
  sync: SyncPlaceholderState;
  workspace: WorkspacePlaceholderState;
}

export interface BackupFile {
  exportedAt: string;
  schemaVersion: number;
  app: "DeckDuck";
  personal: PersonalState;
}

export interface SyncablePreferences extends Omit<Preferences, "workspaceMode" | "lastActiveGroupId" | "dismissedBannerIds"> {}

export interface PersonalSyncSnapshot {
  exportedAt: string;
  schemaVersion: number;
  app: "DeckDuck";
  kind: "personal-sync";
  personal: {
    groups: GroupRecord[];
    cards: CardRecord[];
    preferences: SyncablePreferences;
    onboarding: OnboardingState;
  };
}

export interface BrowserBookmarkFolder {
  id: string;
  title: string;
  itemCount: number;
  path: string;
}

export interface SearchResult {
  card: CardRecord;
  group?: GroupRecord;
  score: number;
  reason: string;
}

export interface PaletteItem {
  id: string;
  type: "bookmark" | "group" | "action";
  title: string;
  subtitle?: string;
  keywords?: string[];
  defaultVisible?: boolean;
  priority?: number;
  cardId?: string;
  groupId?: string;
  actionId?: string;
  actionValue?: string;
}

export interface CardInput {
  title: string;
  url: string;
  note?: string;
  tag?: string;
  accentColor?: string;
  thumbnailUrl?: string;
  thumbnailMode: CardThumbnailMode;
  pinned: boolean;
  groupId: string;
  openMode: "current" | "new";
}

export interface GroupInput {
  name: string;
  accentColor: string;
  pinned: boolean;
}

export interface ManagedConfigGroupInput {
  id?: string;
  name: string;
  accentColor?: string;
  pinned?: boolean;
  locked?: boolean;
  cards?: ManagedConfigCardInput[];
}

export interface ManagedConfigCardInput {
  id?: string;
  title: string;
  url: string;
  note?: string;
  tag?: string;
  accentColor?: string;
  thumbnailUrl?: string;
  pinned?: boolean;
  locked?: boolean;
  openMode?: "current" | "new";
}

export interface ManagedConfigDocument {
  version: number;
  banner?: AnnouncementBanner;
  branding?: ManagedBranding;
  themeOverrides?: ManagedThemeOverrides;
  wallpaper?: ManagedWallpaper;
  groups?: ManagedConfigGroupInput[];
}

export interface DuplicateMatch {
  cardId: string;
  title: string;
  url: string;
  groupName?: string;
}

export interface ManagedValidationResult {
  payload: ManagedConfigPayload;
  warnings: string[];
}

export interface SyncProviderDefinition {
  id: Exclude<SyncProviderId, "none">;
  label: string;
  description: string;
}
