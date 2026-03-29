import {
  DEFAULT_ACCENT,
  SCHEMA_VERSION
} from "./constants";
import type {
  AppState,
  CardRecord,
  GroupRecord,
  PersonalSecurityState,
  Preferences,
  SyncPlaceholderState,
  WallpaperSettings
} from "./types";
import { createId, nowIso } from "./utils";

function createDefaultWallpaper(): WallpaperSettings {
  return {
    mode: "none",
    fit: "cover",
    blur: 8,
    dimness: 14,
    overlayOpacity: 0.18
  };
}

export function createDefaultPreferences(): Preferences {
  return {
    themeMode: "system",
    workspaceMode: "individual",
    accentColor: DEFAULT_ACCENT,
    defaultSearchEngine: "google",
    enabledSearchEngines: ["google", "bing", "duckduckgo"],
    cardSize: "normal",
    cardShape: "balanced",
    density: "cozy",
    maxCardsPerRow: "auto",
    showNotes: true,
    showUrls: true,
    commandPaletteTips: true,
    focusMode: false,
    recentSectionEnabled: true,
    recentStripStyle: "full",
    smartSort: "manual",
    wallpaper: createDefaultWallpaper(),
    lastActiveGroupId: "group-morning",
    dismissedBannerIds: []
  };
}

export function createEmptyGroup(name = "My Deck", order = 0): GroupRecord {
  const stamp = nowIso();

  return {
    id: createId("group"),
    name,
    accentColor: DEFAULT_ACCENT,
    pinned: true,
    order,
    createdAt: stamp,
    updatedAt: stamp,
    source: "personal"
  };
}

function createSeedGroups(stamp: string): GroupRecord[] {
  return [
    {
      id: "group-morning",
      name: "Morning Deck",
      accentColor: DEFAULT_ACCENT,
      pinned: true,
      order: 0,
      createdAt: stamp,
      updatedAt: stamp,
      source: "personal"
    },
    {
      id: "group-delivery",
      name: "Delivery",
      accentColor: "#0f9fa8",
      pinned: true,
      order: 1,
      createdAt: stamp,
      updatedAt: stamp,
      source: "personal"
    },
    {
      id: "group-reference",
      name: "Reference",
      accentColor: "#2b6cb0",
      pinned: false,
      order: 2,
      createdAt: stamp,
      updatedAt: stamp,
      source: "personal"
    },
    {
      id: "group-admin",
      name: "Admin",
      accentColor: "#c08b2a",
      pinned: false,
      order: 3,
      createdAt: stamp,
      updatedAt: stamp,
      source: "personal"
    }
  ];
}

function createSeedCards(stamp: string): CardRecord[] {
  return [
    {
      id: "card-portal",
      groupId: "group-morning",
      title: "Company Portal",
      url: "https://portal.example.com",
      note: "Start here for internal updates, handbooks, and announcements.",
      tag: "Daily",
      accentColor: DEFAULT_ACCENT,
      thumbnailMode: "url",
      thumbnailUrl: "images/thumb-portal.svg",
      pinned: true,
      order: 0,
      createdAt: stamp,
      updatedAt: stamp,
      usageCount: 0,
      source: "personal",
      openMode: "current"
    },
    {
      id: "card-calendar",
      groupId: "group-morning",
      title: "Calendar",
      url: "https://calendar.google.com",
      note: "Meetings, room bookings, and focus blocks.",
      tag: "Daily",
      accentColor: "#ec7a56",
      thumbnailMode: "url",
      thumbnailUrl: "images/thumb-calendar.svg",
      pinned: false,
      order: 1,
      createdAt: stamp,
      updatedAt: stamp,
      usageCount: 0,
      source: "personal",
      openMode: "current"
    },
    {
      id: "card-chat",
      groupId: "group-morning",
      title: "Team Chat",
      url: "https://slack.com",
      note: "Standups, approvals, and quick asks.",
      tag: "Daily",
      accentColor: "#7c4dff",
      thumbnailMode: "none",
      pinned: false,
      order: 2,
      createdAt: stamp,
      updatedAt: stamp,
      usageCount: 0,
      source: "personal",
      openMode: "new"
    },
    {
      id: "card-github",
      groupId: "group-delivery",
      title: "GitHub",
      url: "https://github.com",
      note: "Pull requests, issues, and release notes.",
      tag: "Ship",
      accentColor: "#0f9fa8",
      thumbnailMode: "url",
      thumbnailUrl: "images/thumb-dev.svg",
      pinned: true,
      order: 0,
      createdAt: stamp,
      updatedAt: stamp,
      usageCount: 0,
      source: "personal",
      openMode: "new"
    },
    {
      id: "card-figma",
      groupId: "group-delivery",
      title: "Figma",
      url: "https://www.figma.com",
      note: "Specs, flows, and latest mockups.",
      tag: "Design",
      accentColor: "#c14d88",
      thumbnailMode: "url",
      thumbnailUrl: "images/thumb-figma.svg",
      pinned: false,
      order: 1,
      createdAt: stamp,
      updatedAt: stamp,
      usageCount: 0,
      source: "personal",
      openMode: "new"
    },
    {
      id: "card-board",
      groupId: "group-delivery",
      title: "Project Board",
      url: "https://jira.example.com",
      note: "Track work in flight and blockers.",
      tag: "Ship",
      accentColor: "#3f8f6b",
      thumbnailMode: "none",
      pinned: false,
      order: 2,
      createdAt: stamp,
      updatedAt: stamp,
      usageCount: 0,
      source: "personal",
      openMode: "current"
    },
    {
      id: "card-mdn",
      groupId: "group-reference",
      title: "MDN Web Docs",
      url: "https://developer.mozilla.org",
      note: "The fast path for API details and browser support.",
      tag: "Docs",
      accentColor: "#2b6cb0",
      thumbnailMode: "url",
      thumbnailUrl: "images/thumb-reference.svg",
      pinned: true,
      order: 0,
      createdAt: stamp,
      updatedAt: stamp,
      usageCount: 0,
      source: "personal",
      openMode: "new"
    },
    {
      id: "card-chrome",
      groupId: "group-reference",
      title: "Chrome Extensions Docs",
      url: "https://developer.chrome.com/docs/extensions",
      note: "Manifest V3 references and platform notes.",
      tag: "Docs",
      accentColor: "#2b6cb0",
      thumbnailMode: "none",
      pinned: false,
      order: 1,
      createdAt: stamp,
      updatedAt: stamp,
      usageCount: 0,
      source: "personal",
      openMode: "new"
    },
    {
      id: "card-edge",
      groupId: "group-reference",
      title: "Microsoft Edge Add-ons",
      url: "https://learn.microsoft.com/microsoft-edge/extensions-chromium",
      note: "Edge-specific packaging and store guidance.",
      tag: "Docs",
      accentColor: "#3f8f6b",
      thumbnailMode: "none",
      pinned: false,
      order: 2,
      createdAt: stamp,
      updatedAt: stamp,
      usageCount: 0,
      source: "personal",
      openMode: "new"
    },
    {
      id: "card-vpn",
      groupId: "group-admin",
      title: "VPN Console",
      url: "https://vpn.example.com",
      note: "Connection status, gateways, and device checks.",
      tag: "Admin",
      accentColor: "#c08b2a",
      thumbnailMode: "url",
      thumbnailUrl: "images/thumb-admin.svg",
      pinned: false,
      order: 0,
      createdAt: stamp,
      updatedAt: stamp,
      usageCount: 0,
      source: "personal",
      openMode: "current"
    },
    {
      id: "card-expenses",
      groupId: "group-admin",
      title: "Expenses",
      url: "https://expenses.example.com",
      note: "Keep receipts moving before the end of the month.",
      tag: "Admin",
      accentColor: "#ec7a56",
      thumbnailMode: "none",
      pinned: false,
      order: 1,
      createdAt: stamp,
      updatedAt: stamp,
      usageCount: 0,
      source: "personal",
      openMode: "new"
    }
  ];
}

function createDefaultSyncPlaceholder(): SyncPlaceholderState {
  return {
    provider: "none",
    enabled: false,
    status: "disabled",
    onedrive: {
      clientId: "",
      tenant: "common"
    }
  };
}

function createDefaultSecurityState(): PersonalSecurityState {
  return {
    companyModeLock: {
      enabled: false
    }
  };
}

export function createDefaultState(): AppState {
  const stamp = nowIso();

  return {
    schemaVersion: SCHEMA_VERSION,
    personal: {
      groups: createSeedGroups(stamp),
      cards: createSeedCards(stamp),
      preferences: createDefaultPreferences(),
      onboarding: {
        completed: false
      },
      security: createDefaultSecurityState(),
      metadata: {}
    },
    managed: {
      settings: {
        enabled: false,
        endpointUrl: "",
        allowedOrigins: [],
        status: "idle"
      },
      policy: {
        source: "none",
        forceCompanyMode: false,
        endpointUrl: "",
        allowedOrigins: [],
        status: "idle"
      }
    },
    recent: {
      cardIds: []
    },
    sync: createDefaultSyncPlaceholder(),
    workspace: {
      personalWorkspaceId: "personal-default",
      teamSpacesEnabled: false
    }
  };
}
