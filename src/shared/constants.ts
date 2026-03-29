import type {
  CardRowLimit,
  CardShape,
  CardSize,
  LayoutDensity,
  RecentStripStyle,
  SortMode,
  SearchEngineId,
  SyncProviderDefinition,
  ThemeMode,
  WorkspaceMode,
  WallpaperFit
} from "./types";

export const STORAGE_KEY = "deckduck.appState";
export const SCHEMA_VERSION = 1;
export const MANAGED_REFRESH_MS = 1000 * 60 * 15;
export const MAX_RECENT_IDS = 10;
export const MAX_NOTES_LENGTH = 400;
export const MAX_TITLE_LENGTH = 90;
export const MAX_TAG_LENGTH = 36;
export const MAX_GROUP_NAME_LENGTH = 44;

export const DEFAULT_ACCENT = "#2f7cf6";

export const ACCENT_SWATCHES = [
  DEFAULT_ACCENT,
  "#0f9fa8",
  "#7c4dff",
  "#ec7a56",
  "#3f8f6b",
  "#c14d88",
  "#c08b2a",
  "#1d4ed8"
];

export const THEME_OPTIONS: ThemeMode[] = ["system", "light", "dark"];
export const WORKSPACE_MODE_OPTIONS: WorkspaceMode[] = ["individual", "company"];
export const CARD_SIZE_OPTIONS: CardSize[] = ["compact", "normal", "large"];
export const CARD_SHAPE_OPTIONS: CardShape[] = ["off", "compact", "balanced", "rich"];
export const DENSITY_OPTIONS: LayoutDensity[] = ["comfortable", "cozy", "compact"];
export const CARD_ROW_LIMIT_OPTIONS: CardRowLimit[] = ["auto", "4", "5", "6"];
export const RECENT_STRIP_STYLE_OPTIONS: RecentStripStyle[] = ["full", "slim", "hidden"];
export const WALLPAPER_FIT_OPTIONS: WallpaperFit[] = ["cover", "contain", "fill"];
export const SORT_MODE_OPTIONS: SortMode[] = ["manual", "recent"];
export const SEARCH_ENGINE_OPTIONS: SearchEngineId[] = ["google", "bing", "duckduckgo", "brave"];

export const SETTINGS_SECTIONS = [
  { id: "getting-started", title: "Getting started" },
  { id: "appearance", title: "Appearance" },
  { id: "layout", title: "Layout" },
  { id: "search", title: "Search" },
  { id: "groups", title: "Groups" },
  { id: "data", title: "Data" },
  { id: "sync", title: "Personal sync" },
  { id: "managed", title: "Company source" },
  { id: "security", title: "Security" }
] as const;

export const FUTURE_SYNC_PROVIDERS: SyncProviderDefinition[] = [
  {
    id: "onedrive",
    label: "OneDrive",
    description: "Future provider placeholder for Microsoft 365 cloud sync."
  },
  {
    id: "google-drive",
    label: "Google Drive",
    description: "Future provider placeholder for Google Workspace sync."
  },
  {
    id: "enterprise-roaming",
    label: "Enterprise roaming",
    description: "Future provider placeholder for admin-managed roaming profiles."
  }
];
