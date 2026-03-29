// src/shared/constants.ts
var STORAGE_KEY = "deckduck.appState";
var SCHEMA_VERSION = 1;
var MANAGED_REFRESH_MS = 1e3 * 60 * 15;
var MAX_RECENT_IDS = 10;
var DEFAULT_ACCENT = "#2f7cf6";

// src/shared/utils.ts
function createId(prefix) {
  const randomPart = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${randomPart}`;
}
function nowIso() {
  return (/* @__PURE__ */ new Date()).toISOString();
}
function normalizeHexColor(value, fallback = DEFAULT_ACCENT) {
  const trimmed = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const [red, green, blue] = trimmed.slice(1).split("");
    return `#${red}${red}${green}${green}${blue}${blue}`.toLowerCase();
  }
  return fallback;
}
function normalizeUrl(rawValue) {
  const value = rawValue.trim();
  if (!value) {
    throw new Error("A URL is required.");
  }
  if (/^mailto:/i.test(value)) {
    return value;
  }
  const candidate = /^[a-zA-Z][a-zA-Z0-9+\-.]*:/.test(value) ? value : `https://${value}`;
  const parsed = new URL(candidate);
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Only http, https, and mailto links are supported.");
  }
  return parsed.toString();
}
function normalizeMediaUrl(rawValue, managedOrigin) {
  const value = rawValue.trim();
  if (!value) {
    return "";
  }
  if (value.startsWith("data:")) {
    return value;
  }
  if (/^[a-zA-Z0-9-_./]+\.(svg|png|jpg|jpeg|webp|gif)$/i.test(value) || value.startsWith("images/") || value.startsWith("assets/")) {
    return value;
  }
  if (value.startsWith("chrome-extension://")) {
    return value;
  }
  const parsed = new URL(value);
  if (parsed.protocol !== "https:") {
    throw new Error("Remote media URLs must use HTTPS.");
  }
  if (!managedOrigin || parsed.origin !== managedOrigin) {
    throw new Error("Remote media URLs must stay on the approved managed-content origin.");
  }
  return parsed.toString();
}
function reindexRecords(records) {
  return records.map((record, index) => ({
    ...record,
    order: index
  }));
}
function dedupeRecents(cardIds) {
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  for (const id of cardIds) {
    if (!id || seen.has(id)) {
      continue;
    }
    seen.add(id);
    result.push(id);
    if (result.length >= MAX_RECENT_IDS) {
      break;
    }
  }
  return result;
}

// src/shared/defaults.ts
function createDefaultWallpaper() {
  return {
    mode: "none",
    fit: "cover",
    blur: 8,
    dimness: 14,
    overlayOpacity: 0.18
  };
}
function createDefaultPreferences() {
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
function createEmptyGroup(name = "My Deck", order = 0) {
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
function createSeedGroups(stamp) {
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
function createSeedCards(stamp) {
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
function createDefaultSyncPlaceholder() {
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
function createDefaultSecurityState() {
  return {
    companyModeLock: {
      enabled: false
    }
  };
}
function createDefaultState() {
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

// src/shared/managed-config.ts
function isPrivateIpv4Hostname(hostname) {
  const parts = hostname.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part) || part < 0 || part > 255)) {
    return false;
  }
  if (parts[0] === 10 || parts[0] === 127) {
    return true;
  }
  if (parts[0] === 192 && parts[1] === 168) {
    return true;
  }
  return parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31;
}
function isLikelyInternalManagedHostname(hostname) {
  const normalized = hostname.trim().toLowerCase();
  if (!normalized) {
    return false;
  }
  if (normalized === "localhost" || normalized.endsWith(".local") || normalized.endsWith(".internal") || normalized.endsWith(".intra") || normalized.endsWith(".corp") || normalized.endsWith(".lan") || normalized.endsWith(".home") || normalized.endsWith(".internal.company")) {
    return true;
  }
  if (!normalized.includes(".") || normalized.includes(":")) {
    return true;
  }
  return isPrivateIpv4Hostname(normalized);
}
function normalizeManagedOriginAllowlist(rawOrigins = []) {
  const uniqueOrigins = /* @__PURE__ */ new Set();
  for (const rawOrigin of rawOrigins) {
    const trimmed = rawOrigin.trim();
    if (!trimmed) {
      continue;
    }
    const candidate = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    if (candidate.protocol !== "https:") {
      throw new Error("Approved company origins must use HTTPS.");
    }
    uniqueOrigins.add(candidate.origin);
  }
  return [...uniqueOrigins];
}
function validateManagedEndpoint(endpointUrl, allowedOrigins = [], options) {
  const trimmed = endpointUrl.trim();
  if (!trimmed) {
    throw new Error("A managed endpoint URL is required.");
  }
  const endpoint = new URL(trimmed);
  if (endpoint.protocol !== "https:") {
    throw new Error("Managed content endpoints must use HTTPS.");
  }
  const normalizedAllowlist = normalizeManagedOriginAllowlist(allowedOrigins);
  if (normalizedAllowlist.length && !normalizedAllowlist.includes(endpoint.origin)) {
    throw new Error("Managed content endpoints must match an approved company origin.");
  }
  if (!normalizedAllowlist.length && !options?.trustedByPolicy && !isLikelyInternalManagedHostname(endpoint.hostname)) {
    throw new Error("Manual company sources must use an internal/private HTTPS host or an approved origin allowlist.");
  }
  return endpoint;
}
function normalizeManagedConfigDocument(document2, context) {
  const raw = document2;
  const warnings = [];
  const stamp = nowIso();
  if (raw.version !== 1) {
    throw new Error("Managed config version must be 1.");
  }
  const groups = [];
  const cards = [];
  for (const [groupIndex, rawGroup] of (raw.groups || []).entries()) {
    if (!rawGroup?.name) {
      warnings.push(`Skipped managed group #${groupIndex + 1} because the name was missing.`);
      continue;
    }
    const groupId = rawGroup.id || createId("managed-group");
    groups.push({
      id: groupId,
      name: rawGroup.name.trim(),
      accentColor: rawGroup.accentColor || "#2b6cb0",
      pinned: Boolean(rawGroup.pinned),
      order: groups.length,
      createdAt: stamp,
      updatedAt: stamp,
      source: "managed",
      locked: rawGroup.locked ?? true
    });
    for (const [cardIndex, rawCard] of (rawGroup.cards || []).entries()) {
      if (!rawCard?.title || !rawCard?.url) {
        warnings.push(`Skipped a managed card in "${rawGroup.name}" because title or URL was missing.`);
        continue;
      }
      try {
        cards.push({
          id: rawCard.id || createId("managed-card"),
          groupId,
          title: rawCard.title.trim(),
          url: normalizeUrl(rawCard.url),
          note: rawCard.note?.trim(),
          tag: rawCard.tag?.trim(),
          accentColor: rawCard.accentColor,
          thumbnailMode: rawCard.thumbnailUrl ? "managed" : "none",
          thumbnailUrl: rawCard.thumbnailUrl ? normalizeMediaUrl(rawCard.thumbnailUrl, context.sourceOrigin) : void 0,
          pinned: Boolean(rawCard.pinned),
          order: cardIndex,
          createdAt: stamp,
          updatedAt: stamp,
          usageCount: 0,
          source: "managed",
          locked: rawCard.locked ?? true,
          openMode: rawCard.openMode === "new" ? "new" : "current"
        });
      } catch (error) {
        warnings.push(
          `Skipped managed card "${rawCard.title}" because ${error instanceof Error ? error.message : "it failed validation"}`
        );
      }
    }
  }
  return {
    payload: {
      endpointUrl: context.endpointUrl,
      sourceOrigin: context.sourceOrigin,
      fetchedAt: stamp,
      banner: raw.banner && typeof raw.banner === "object" ? {
        id: raw.banner.id || createId("banner"),
        text: raw.banner.text?.trim() || "",
        tone: raw.banner.tone === "success" || raw.banner.tone === "warning" ? raw.banner.tone : "info",
        dismissible: raw.banner.dismissible ?? true,
        ctaLabel: raw.banner.ctaLabel?.trim() || void 0,
        ctaUrl: raw.banner.ctaUrl ? normalizeUrl(raw.banner.ctaUrl) : void 0,
        expiresAt: raw.banner.expiresAt?.trim() || void 0
      } : void 0,
      branding: raw.branding ? {
        companyName: raw.branding.companyName?.trim() || void 0,
        shortName: raw.branding.shortName?.trim() || void 0,
        logoUrl: raw.branding.logoUrl ? normalizeMediaUrl(raw.branding.logoUrl, context.sourceOrigin) : void 0
      } : void 0,
      themeOverrides: raw.themeOverrides,
      wallpaper: raw.wallpaper ? {
        imageUrl: normalizeMediaUrl(raw.wallpaper.imageUrl, context.sourceOrigin),
        fit: raw.wallpaper.fit,
        blur: raw.wallpaper.blur,
        dimness: raw.wallpaper.dimness,
        overlayOpacity: raw.wallpaper.overlayOpacity
      } : void 0,
      groups,
      cards
    },
    warnings
  };
}
function validateManagedConfigDocumentFromExtension(document2, sourceLabel = "policy") {
  const extensionOrigin = new URL(chrome.runtime.getURL("")).origin;
  return normalizeManagedConfigDocument(document2, {
    endpointUrl: chrome.runtime.getURL(sourceLabel),
    sourceOrigin: extensionOrigin
  });
}

// src/shared/search-engines.ts
var SEARCH_ENGINE_DEFINITIONS = [
  {
    id: "google",
    title: "Google",
    summary: "Broad web results with strong general relevance.",
    host: "google.com",
    buildUrl: (query) => `https://www.google.com/search?q=${encodeURIComponent(query)}`
  },
  {
    id: "bing",
    title: "Bing",
    summary: "Good default for Microsoft-heavy workplace environments.",
    host: "bing.com",
    buildUrl: (query) => `https://www.bing.com/search?q=${encodeURIComponent(query)}`
  },
  {
    id: "duckduckgo",
    title: "DuckDuckGo",
    summary: "Simple results with a lower-profile search experience.",
    host: "duckduckgo.com",
    buildUrl: (query) => `https://duckduckgo.com/?q=${encodeURIComponent(query)}`
  },
  {
    id: "brave",
    title: "Brave",
    summary: "Independent web search with a clean results page.",
    host: "search.brave.com",
    buildUrl: (query) => `https://search.brave.com/search?q=${encodeURIComponent(query)}`
  }
];
var SEARCH_ENGINE_BY_ID = new Map(
  SEARCH_ENGINE_DEFINITIONS.map((engine) => [engine.id, engine])
);
function isSearchEngineId(value) {
  return SEARCH_ENGINE_BY_ID.has(value);
}
function coerceSearchEngineIds(rawValue) {
  if (!Array.isArray(rawValue)) {
    return [];
  }
  const uniqueIds = /* @__PURE__ */ new Set();
  rawValue.forEach((candidate) => {
    if (typeof candidate === "string" && isSearchEngineId(candidate)) {
      uniqueIds.add(candidate);
    }
  });
  return SEARCH_ENGINE_DEFINITIONS.map((engine) => engine.id).filter((id) => uniqueIds.has(id));
}

// src/shared/storage.ts
function normalizePreferences(rawValue) {
  const defaults = createDefaultPreferences();
  const raw = typeof rawValue === "object" && rawValue ? rawValue : {};
  const rawPreferences = raw;
  return {
    ...defaults,
    ...rawPreferences,
    workspaceMode: rawPreferences.workspaceMode === "company" || rawPreferences.workspaceMode === "individual" ? rawPreferences.workspaceMode : defaults.workspaceMode,
    defaultSearchEngine: typeof rawPreferences.defaultSearchEngine === "string" && isSearchEngineId(rawPreferences.defaultSearchEngine) ? rawPreferences.defaultSearchEngine : defaults.defaultSearchEngine,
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
    cardShape: rawPreferences.cardShape === "off" || rawPreferences.cardShape === "compact" || rawPreferences.cardShape === "balanced" || rawPreferences.cardShape === "rich" ? rawPreferences.cardShape : defaults.cardShape,
    recentStripStyle: rawPreferences.recentStripStyle === "full" || rawPreferences.recentStripStyle === "slim" || rawPreferences.recentStripStyle === "hidden" ? rawPreferences.recentStripStyle : rawPreferences.recentSectionEnabled === false ? "hidden" : defaults.recentStripStyle,
    maxCardsPerRow: rawPreferences.maxCardsPerRow === "4" || rawPreferences.maxCardsPerRow === "5" || rawPreferences.maxCardsPerRow === "6" || rawPreferences.maxCardsPerRow === "auto" ? rawPreferences.maxCardsPerRow : defaults.maxCardsPerRow,
    accentColor: typeof rawPreferences.accentColor === "string" && rawPreferences.accentColor.trim() ? normalizeHexColor(rawPreferences.accentColor) : defaults.accentColor,
    wallpaper: {
      ...defaults.wallpaper,
      ...rawPreferences.wallpaper || {}
    },
    dismissedBannerIds: Array.isArray(rawPreferences.dismissedBannerIds) ? rawPreferences.dismissedBannerIds.filter(Boolean) : []
  };
}
function normalizeGroup(rawGroup, source, index) {
  if (!rawGroup || typeof rawGroup !== "object") {
    return null;
  }
  const group = rawGroup;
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
function normalizeCard(rawCard, source, index) {
  if (!rawCard || typeof rawCard !== "object") {
    return null;
  }
  const card = rawCard;
  const stamp = nowIso();
  try {
    return {
      id: typeof card.id === "string" && card.id ? card.id : `card-${index}`,
      groupId: typeof card.groupId === "string" ? card.groupId : "",
      title: typeof card.title === "string" && card.title.trim() ? card.title.trim() : "Untitled",
      url: typeof card.url === "string" ? normalizeUrl(card.url) : "https://example.com",
      note: typeof card.note === "string" ? card.note.trim() : void 0,
      tag: typeof card.tag === "string" ? card.tag.trim() : void 0,
      accentColor: typeof card.accentColor === "string" ? card.accentColor : void 0,
      thumbnailMode: card.thumbnailMode === "upload" || card.thumbnailMode === "url" || card.thumbnailMode === "managed" ? card.thumbnailMode : "none",
      thumbnailUrl: typeof card.thumbnailUrl === "string" && card.thumbnailUrl ? normalizeMediaUrl(card.thumbnailUrl) : void 0,
      pinned: Boolean(card.pinned),
      order: typeof card.order === "number" ? card.order : index,
      createdAt: typeof card.createdAt === "string" ? card.createdAt : stamp,
      updatedAt: typeof card.updatedAt === "string" ? card.updatedAt : stamp,
      usageCount: typeof card.usageCount === "number" ? card.usageCount : 0,
      lastUsedAt: typeof card.lastUsedAt === "string" ? card.lastUsedAt : void 0,
      source,
      locked: source === "managed" ? Boolean(card.locked) : false,
      openMode: card.openMode === "new" ? "new" : "current"
    };
  } catch {
    return null;
  }
}
function normalizeManagedSettings(rawValue) {
  const raw = typeof rawValue === "object" && rawValue ? rawValue : {};
  const rawAllowedOrigins = raw.allowedOrigins;
  let allowedOrigins = [];
  if (Array.isArray(rawAllowedOrigins)) {
    try {
      allowedOrigins = normalizeManagedOriginAllowlist(
        rawAllowedOrigins.filter((value) => typeof value === "string")
      );
    } catch {
      allowedOrigins = [];
    }
  }
  return {
    enabled: Boolean(raw.enabled),
    endpointUrl: typeof raw.endpointUrl === "string" ? raw.endpointUrl.trim() : "",
    allowedOrigins,
    status: raw.status === "loading" || raw.status === "ready" || raw.status === "error" ? raw.status : "idle",
    lastFetchedAt: typeof raw.lastFetchedAt === "string" ? raw.lastFetchedAt : void 0,
    lastError: typeof raw.lastError === "string" ? raw.lastError : void 0
  };
}
function createEmptyManagedPolicyState() {
  return {
    source: "none",
    forceCompanyMode: false,
    endpointUrl: "",
    allowedOrigins: [],
    status: "idle"
  };
}
function normalizeManagedPayload(rawValue) {
  if (!rawValue || typeof rawValue !== "object") {
    return void 0;
  }
  const raw = rawValue;
  if (!raw.endpointUrl || !raw.sourceOrigin || !raw.fetchedAt) {
    return void 0;
  }
  const groups = Array.isArray(raw.groups) ? raw.groups.map((group, index) => normalizeGroup(group, "managed", index)).filter(Boolean) : [];
  const cards = Array.isArray(raw.cards) ? raw.cards.map((card, index) => normalizeCard(card, "managed", index)).filter(Boolean) : [];
  return {
    endpointUrl: raw.endpointUrl,
    sourceOrigin: raw.sourceOrigin,
    fetchedAt: raw.fetchedAt,
    banner: raw.banner && typeof raw.banner === "object" ? {
      id: typeof raw.banner.id === "string" ? raw.banner.id : "banner",
      text: typeof raw.banner.text === "string" ? raw.banner.text : "",
      tone: raw.banner.tone === "success" || raw.banner.tone === "warning" || raw.banner.tone === "info" ? raw.banner.tone : "info",
      dismissible: Boolean(raw.banner.dismissible),
      ctaLabel: typeof raw.banner.ctaLabel === "string" ? raw.banner.ctaLabel : void 0,
      ctaUrl: typeof raw.banner.ctaUrl === "string" ? raw.banner.ctaUrl : void 0,
      expiresAt: typeof raw.banner.expiresAt === "string" ? raw.banner.expiresAt : void 0
    } : void 0,
    branding: raw.branding && typeof raw.branding === "object" ? {
      companyName: typeof raw.branding.companyName === "string" ? raw.branding.companyName.trim() || void 0 : void 0,
      shortName: typeof raw.branding.shortName === "string" ? raw.branding.shortName.trim() || void 0 : void 0,
      logoUrl: typeof raw.branding.logoUrl === "string" ? raw.branding.logoUrl : void 0
    } : void 0,
    themeOverrides: raw.themeOverrides,
    wallpaper: raw.wallpaper,
    groups: reindexRecords(groups),
    cards: cards.filter((card) => groups.some((group) => group.id === card.groupId))
  };
}
function normalizePersonalSecurity(rawValue) {
  const raw = typeof rawValue === "object" && rawValue ? rawValue : {};
  const companyModeLock = raw.companyModeLock;
  return {
    companyModeLock: companyModeLock && typeof companyModeLock === "object" ? {
      enabled: Boolean(companyModeLock.enabled),
      passcodeHash: typeof companyModeLock.passcodeHash === "string" && companyModeLock.passcodeHash.trim() ? companyModeLock.passcodeHash : void 0,
      hint: typeof companyModeLock.hint === "string" && companyModeLock.hint.trim() ? companyModeLock.hint.trim() : void 0
    } : {
      enabled: false
    }
  };
}
async function loadManagedPolicyState() {
  const empty = createEmptyManagedPolicyState();
  try {
    const raw = await chrome.storage.managed.get(null);
    const forceCompanyMode = typeof raw.forceCompanyMode === "boolean" ? raw.forceCompanyMode : Boolean(raw.endpointUrl || raw.config);
    const endpointUrl = typeof raw.endpointUrl === "string" ? raw.endpointUrl.trim() : "";
    let allowedOrigins = [];
    if (Array.isArray(raw.allowedOrigins)) {
      try {
        allowedOrigins = normalizeManagedOriginAllowlist(raw.allowedOrigins.filter((value) => typeof value === "string"));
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
function applyManagedPolicy(state, policy) {
  return {
    ...state,
    managed: {
      ...state.managed,
      policy
    }
  };
}
function coerceAppState(rawValue) {
  const defaults = createDefaultState();
  const raw = typeof rawValue === "object" && rawValue ? rawValue : {};
  const personal = raw.personal || defaults.personal;
  const managed = raw.managed || defaults.managed;
  const groups = Array.isArray(personal.groups) ? personal.groups.map((group, index) => normalizeGroup(group, "personal", index)).filter(Boolean) : defaults.personal.groups;
  const cards = Array.isArray(personal.cards) ? personal.cards.map((card, index) => normalizeCard(card, "personal", index)).filter(Boolean) : defaults.personal.cards;
  const safeGroups = groups.length > 0 ? reindexRecords(groups) : [createEmptyGroup()];
  const safeCards = cards.filter((card) => safeGroups.some((group) => group.id === card.groupId));
  return {
    schemaVersion: SCHEMA_VERSION,
    personal: {
      groups: safeGroups,
      cards: safeCards,
      preferences: normalizePreferences(personal.preferences),
      onboarding: personal.onboarding && typeof personal.onboarding === "object" ? {
        completed: Boolean(personal.onboarding.completed),
        completedAt: typeof personal.onboarding.completedAt === "string" ? personal.onboarding.completedAt : void 0
      } : defaults.personal.onboarding,
      security: normalizePersonalSecurity(personal.security),
      metadata: personal.metadata && typeof personal.metadata === "object" ? {
        lastExportedAt: typeof personal.metadata.lastExportedAt === "string" ? personal.metadata.lastExportedAt : void 0,
        lastImportedAt: typeof personal.metadata.lastImportedAt === "string" ? personal.metadata.lastImportedAt : void 0,
        lastImportedFrom: typeof personal.metadata.lastImportedFrom === "string" ? personal.metadata.lastImportedFrom : void 0
      } : {}
    },
    managed: {
      settings: normalizeManagedSettings(managed.settings),
      payload: normalizeManagedPayload(managed.payload),
      policy: createEmptyManagedPolicyState()
    },
    recent: {
      cardIds: Array.isArray(raw.recent?.cardIds) ? dedupeRecents(raw.recent.cardIds) : []
    },
    sync: raw.sync && typeof raw.sync === "object" ? {
      provider: raw.sync.provider === "onedrive" || raw.sync.provider === "google-drive" || raw.sync.provider === "enterprise-roaming" ? raw.sync.provider : "none",
      enabled: Boolean(raw.sync.enabled),
      status: raw.sync.status === "not-configured" || raw.sync.status === "signed-out" || raw.sync.status === "connecting" || raw.sync.status === "ready" || raw.sync.status === "syncing" || raw.sync.status === "conflict" || raw.sync.status === "error" ? raw.sync.status : "disabled",
      lastError: typeof raw.sync.lastError === "string" ? raw.sync.lastError : void 0,
      lastSyncedAt: typeof raw.sync.lastSyncedAt === "string" ? raw.sync.lastSyncedAt : void 0,
      lastSyncDirection: raw.sync.lastSyncDirection === "push" || raw.sync.lastSyncDirection === "pull" || raw.sync.lastSyncDirection === "sync" ? raw.sync.lastSyncDirection : void 0,
      lastSyncedHash: typeof raw.sync.lastSyncedHash === "string" ? raw.sync.lastSyncedHash : void 0,
      lastRemoteHash: typeof raw.sync.lastRemoteHash === "string" ? raw.sync.lastRemoteHash : void 0,
      onedrive: raw.sync.onedrive && typeof raw.sync.onedrive === "object" ? {
        clientId: typeof raw.sync.onedrive.clientId === "string" ? raw.sync.onedrive.clientId.trim() : "",
        tenant: typeof raw.sync.onedrive.tenant === "string" && raw.sync.onedrive.tenant.trim() ? raw.sync.onedrive.tenant.trim() : "common",
        refreshToken: typeof raw.sync.onedrive.refreshToken === "string" ? raw.sync.onedrive.refreshToken : void 0,
        accountId: typeof raw.sync.onedrive.accountId === "string" ? raw.sync.onedrive.accountId : void 0,
        accountLabel: typeof raw.sync.onedrive.accountLabel === "string" ? raw.sync.onedrive.accountLabel : void 0,
        accountEmail: typeof raw.sync.onedrive.accountEmail === "string" ? raw.sync.onedrive.accountEmail : void 0,
        remoteFileId: typeof raw.sync.onedrive.remoteFileId === "string" ? raw.sync.onedrive.remoteFileId : void 0,
        remoteFileName: typeof raw.sync.onedrive.remoteFileName === "string" ? raw.sync.onedrive.remoteFileName : void 0,
        remoteFileWebUrl: typeof raw.sync.onedrive.remoteFileWebUrl === "string" ? raw.sync.onedrive.remoteFileWebUrl : void 0,
        remoteETag: typeof raw.sync.onedrive.remoteETag === "string" ? raw.sync.onedrive.remoteETag : void 0
      } : defaults.sync.onedrive,
      conflict: raw.sync.conflict && typeof raw.sync.conflict === "object" ? {
        detectedAt: typeof raw.sync.conflict.detectedAt === "string" ? raw.sync.conflict.detectedAt : "",
        localHash: typeof raw.sync.conflict.localHash === "string" ? raw.sync.conflict.localHash : "",
        remoteHash: typeof raw.sync.conflict.remoteHash === "string" ? raw.sync.conflict.remoteHash : "",
        remoteUpdatedAt: typeof raw.sync.conflict.remoteUpdatedAt === "string" ? raw.sync.conflict.remoteUpdatedAt : void 0,
        remoteFileId: typeof raw.sync.conflict.remoteFileId === "string" ? raw.sync.conflict.remoteFileId : void 0
      } : void 0
    } : defaults.sync,
    workspace: raw.workspace && typeof raw.workspace === "object" ? {
      personalWorkspaceId: typeof raw.workspace.personalWorkspaceId === "string" ? raw.workspace.personalWorkspaceId : "personal-default",
      managedWorkspaceId: typeof raw.workspace.managedWorkspaceId === "string" ? raw.workspace.managedWorkspaceId : void 0,
      teamSpacesEnabled: Boolean(raw.workspace.teamSpacesEnabled)
    } : defaults.workspace
  };
}
async function loadLocalAppState() {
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
async function loadAppState() {
  const [localState, policyState] = await Promise.all([
    loadLocalAppState(),
    loadManagedPolicyState()
  ]);
  return applyManagedPolicy(localState, policyState);
}
async function saveAppState(state) {
  const { policy, ...managed } = state.managed;
  await chrome.storage.local.set({
    [STORAGE_KEY]: {
      ...state,
      managed,
      schemaVersion: SCHEMA_VERSION
    }
  });
}

// src/background/index.ts
chrome.runtime.onInstalled.addListener(() => {
  void loadAppState();
});
