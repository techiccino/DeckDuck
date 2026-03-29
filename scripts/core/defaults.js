export const STORAGE_KEY = "deckduck.state";
export const SCHEMA_VERSION = 1;

export const CARD_SIZE_MAP = {
  compact: "18rem",
  normal: "21rem",
  large: "24rem"
};

export const DENSITY_GAP_MAP = {
  compact: "0.9rem",
  comfortable: "1.2rem",
  airy: "1.5rem"
};

export const WALLPAPER_PRESETS = [
  {
    id: "solstice",
    label: "Solstice Brass",
    value: "radial-gradient(circle at 18% 18%, rgba(240, 192, 124, 0.32), transparent 30%), radial-gradient(circle at 84% 10%, rgba(61, 138, 140, 0.24), transparent 28%), linear-gradient(135deg, #101720 0%, #132231 38%, #1d3140 100%)"
  },
  {
    id: "linen",
    label: "Linen Studio",
    value: "radial-gradient(circle at 18% 18%, rgba(219, 184, 154, 0.38), transparent 36%), radial-gradient(circle at 86% 12%, rgba(87, 129, 154, 0.2), transparent 30%), linear-gradient(130deg, #f3ece2 0%, #eadfcd 44%, #d8d3c5 100%)"
  },
  {
    id: "midnight",
    label: "Midnight Teal",
    value: "radial-gradient(circle at 15% 12%, rgba(72, 165, 162, 0.28), transparent 26%), radial-gradient(circle at 84% 14%, rgba(217, 149, 74, 0.18), transparent 24%), linear-gradient(135deg, #081018 0%, #0f1d25 45%, #17303a 100%)"
  },
  {
    id: "paper",
    label: "Paper Grain",
    value: "radial-gradient(circle at 20% 15%, rgba(215, 158, 104, 0.24), transparent 28%), linear-gradient(135deg, #fff8f0 0%, #f4ead8 48%, #efe0ca 100%)"
  }
];

export const THEME_OPTIONS = ["system", "light", "dark"];
export const CARD_SIZE_OPTIONS = ["compact", "normal", "large"];
export const DENSITY_OPTIONS = ["compact", "comfortable", "airy"];
export const SORT_OPTIONS = ["manual", "recent", "alphabetical"];

function isoNow() {
  return new Date().toISOString();
}

function createGroup(id, title, order, options = {}) {
  const timestamp = isoNow();
  return {
    id,
    title,
    order,
    pinned: Boolean(options.pinned),
    source: "personal",
    locked: false,
    workspaceId: "workspace-personal",
    createdAt: timestamp,
    updatedAt: timestamp
  };
}

function createCard(id, groupId, title, url, order, options = {}) {
  const timestamp = isoNow();
  return {
    id,
    groupId,
    title,
    url,
    note: options.note ?? "",
    tags: Array.isArray(options.tags) ? options.tags : [],
    accent: options.accent ?? "#d9954a",
    order,
    pinned: Boolean(options.pinned),
    openInNewTab: Boolean(options.openInNewTab),
    thumbnail: options.thumbnail ?? {
      mode: "none",
      value: ""
    },
    source: "personal",
    locked: false,
    createdAt: timestamp,
    updatedAt: timestamp,
    lastOpenedAt: null
  };
}

function seedGroups() {
  return [
    createGroup("grp_favorites", "Favorites", 0, { pinned: true }),
    createGroup("grp_workflows", "Workflows", 1),
    createGroup("grp_reference", "Reference", 2)
  ];
}

function seedCards() {
  return [
    createCard("card_portal", "grp_favorites", "Company Portal", "https://www.example.com/", 0, {
      note: "Starter example. Replace with your own workplace links.",
      accent: "#d9954a",
      pinned: true
    }),
    createCard("card_calendar", "grp_favorites", "Calendar", "https://calendar.google.com/", 1, {
      note: "Quick access for shared schedules.",
      accent: "#3d8a8c"
    }),
    createCard("card_mail", "grp_favorites", "Inbox", "https://mail.google.com/", 2, {
      note: "Launch in a new tab by default.",
      accent: "#7a8f6a",
      openInNewTab: true
    }),
    createCard("card_jira", "grp_workflows", "Jira", "https://jira.atlassian.com/", 0, {
      note: "Project tracking, tickets, and sprint boards.",
      accent: "#5276b6"
    }),
    createCard("card_docs", "grp_workflows", "Docs", "https://developer.mozilla.org/", 1, {
      note: "Reference-rich documentation hub.",
      accent: "#9d7048"
    }),
    createCard("card_github", "grp_workflows", "GitHub", "https://github.com/", 2, {
      note: "Repos, pull requests, and automation.",
      accent: "#6b7380"
    }),
    createCard("card_status", "grp_reference", "Status Page", "https://www.githubstatus.com/", 0, {
      note: "Useful example for an operational dashboard.",
      accent: "#b4665e"
    }),
    createCard("card_handbook", "grp_reference", "Handbook", "https://www.wikipedia.org/", 1, {
      note: "Swap this with an internal handbook or wiki.",
      accent: "#7a8f6a"
    })
  ];
}

export function createDefaultState() {
  const timestamp = isoNow();

  return {
    schemaVersion: SCHEMA_VERSION,
    createdAt: timestamp,
    updatedAt: timestamp,
    onboardingCompleted: false,
    activeWorkspaceId: "workspace-personal",
    workspaces: [
      {
        id: "workspace-personal",
        title: "My Workspace",
        kind: "personal",
        locked: true
      },
      {
        id: "workspace-team-placeholder",
        title: "Team Workspace",
        kind: "planned",
        locked: true,
        placeholder: true
      }
    ],
    groups: seedGroups(),
    cards: seedCards(),
    preferences: {
      themeMode: "system",
      cardSize: "normal",
      showNotes: true,
      showUrls: true,
      density: "comfortable",
      focusMode: false,
      sortMode: "manual",
      showPaletteTips: true,
      recentSectionEnabled: true,
      wallpaper: {
        kind: "gradient",
        preset: "solstice",
        imageDataUrl: "",
        fit: "cover",
        blur: 14,
        overlay: 0.38,
        dimness: 0.18
      },
      managed: {
        enabled: false,
        endpoint: "",
        permissionOrigin: "",
        refreshOnStartup: true,
        cacheTtlMinutes: 30,
        timeoutMs: 8000
      }
    },
    recent: [],
    meta: {
      exportCount: 0,
      lastImportAt: null,
      lastBackupAt: null,
      dismissedAnnouncements: []
    },
    managed: {
      cache: {
        status: "idle",
        groups: [],
        cards: [],
        announcement: null,
        presentation: null,
        fetchedAt: null,
        error: null
      }
    }
  };
}

export function normalizeState(input) {
  const state = input && typeof input === "object" ? input : {};
  const defaults = createDefaultState();

  return {
    ...defaults,
    ...state,
    schemaVersion: SCHEMA_VERSION,
    workspaces: Array.isArray(state.workspaces) && state.workspaces.length ? state.workspaces : defaults.workspaces,
    groups: Array.isArray(state.groups) && state.groups.length ? state.groups : defaults.groups,
    cards: Array.isArray(state.cards) ? state.cards : defaults.cards,
    preferences: {
      ...defaults.preferences,
      ...(state.preferences ?? {}),
      wallpaper: {
        ...defaults.preferences.wallpaper,
        ...(state.preferences?.wallpaper ?? {})
      },
      managed: {
        ...defaults.preferences.managed,
        ...(state.preferences?.managed ?? {})
      }
    },
    recent: Array.isArray(state.recent) ? state.recent : defaults.recent,
    meta: {
      ...defaults.meta,
      ...(state.meta ?? {}),
      dismissedAnnouncements: Array.isArray(state.meta?.dismissedAnnouncements)
        ? state.meta.dismissedAnnouncements
        : defaults.meta.dismissedAnnouncements
    },
    managed: {
      cache: {
        ...defaults.managed.cache,
        ...(state.managed?.cache ?? {}),
        groups: Array.isArray(state.managed?.cache?.groups) ? state.managed.cache.groups : defaults.managed.cache.groups,
        cards: Array.isArray(state.managed?.cache?.cards) ? state.managed.cache.cards : defaults.managed.cache.cards
      }
    }
  };
}
