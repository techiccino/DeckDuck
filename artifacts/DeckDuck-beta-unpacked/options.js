// src/shared/constants.ts
var STORAGE_KEY = "deckduck.appState";
var SCHEMA_VERSION = 1;
var MANAGED_REFRESH_MS = 1e3 * 60 * 15;
var MAX_RECENT_IDS = 10;
var DEFAULT_ACCENT = "#2f7cf6";
var ACCENT_SWATCHES = [
  DEFAULT_ACCENT,
  "#0f9fa8",
  "#7c4dff",
  "#ec7a56",
  "#3f8f6b",
  "#c14d88",
  "#c08b2a",
  "#1d4ed8"
];
var THEME_OPTIONS = ["system", "light", "dark"];
var WORKSPACE_MODE_OPTIONS = ["individual", "company"];
var CARD_SIZE_OPTIONS = ["compact", "normal", "large"];
var CARD_SHAPE_OPTIONS = ["off", "compact", "balanced", "rich"];
var DENSITY_OPTIONS = ["comfortable", "cozy", "compact"];
var CARD_ROW_LIMIT_OPTIONS = ["auto", "4", "5", "6"];
var RECENT_STRIP_STYLE_OPTIONS = ["full", "slim", "hidden"];
var WALLPAPER_FIT_OPTIONS = ["cover", "contain", "fill"];
var SORT_MODE_OPTIONS = ["manual", "recent"];
var SEARCH_ENGINE_OPTIONS = ["google", "bing", "duckduckgo", "brave"];
var SETTINGS_SECTIONS = [
  { id: "getting-started", title: "Getting started" },
  { id: "appearance", title: "Appearance" },
  { id: "layout", title: "Layout" },
  { id: "search", title: "Search" },
  { id: "groups", title: "Groups" },
  { id: "data", title: "Data" },
  { id: "sync", title: "Personal sync" },
  { id: "managed", title: "Company source" },
  { id: "security", title: "Security" }
];

// src/shared/utils.ts
function createId(prefix) {
  const randomPart = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${randomPart}`;
}
function hexToRgb(value) {
  const normalized = value.replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(normalized)) {
    return null;
  }
  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16)
  };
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
function getAccentInk(value) {
  const rgb = hexToRgb(normalizeHexColor(value));
  if (!rgb) {
    return "#f8fbff";
  }
  const channels = [rgb.r, rgb.g, rgb.b].map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return luminance > 0.4 ? "#10213a" : "#f8fbff";
}
function getMonogram(value, fallback = "DD") {
  const trimmed = value?.trim() || "";
  if (!trimmed) {
    return fallback;
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts.slice(0, 2).map((part) => part[0]).join("") : parts[0].slice(0, 2);
  const normalized = letters.replace(/[^a-z0-9]/gi, "").toUpperCase();
  return normalized || fallback;
}
function escapeHtml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}
var SANITIZED_MARKUP_BLOCKLIST = /* @__PURE__ */ new Set(["SCRIPT", "IFRAME", "OBJECT", "EMBED"]);
var SANITIZED_MARKUP_URL_ATTRIBUTES = /* @__PURE__ */ new Set(["href", "src", "action", "formaction", "poster", "xlink:href"]);
function isSafeMarkupUrl(rawValue) {
  const value = rawValue.trim();
  if (!value || value.startsWith("#")) {
    return true;
  }
  try {
    const parsed = new URL(value, chrome.runtime.getURL("/"));
    return ["http:", "https:", "mailto:", "data:", "blob:", "chrome-extension:"].includes(parsed.protocol);
  } catch {
    return false;
  }
}
function sanitizeMarkup(root) {
  root.querySelectorAll("*").forEach((element) => {
    if (SANITIZED_MARKUP_BLOCKLIST.has(element.tagName)) {
      element.remove();
      return;
    }
    [...element.attributes].forEach((attribute) => {
      const name = attribute.name.toLowerCase();
      if (name.startsWith("on") || name === "srcdoc") {
        element.removeAttribute(attribute.name);
        return;
      }
      if (SANITIZED_MARKUP_URL_ATTRIBUTES.has(name) && !isSafeMarkupUrl(attribute.value)) {
        element.removeAttribute(attribute.name);
      }
    });
  });
}
function createSanitizedFragment(markup) {
  const template = document.createElement("template");
  template.innerHTML = markup;
  sanitizeMarkup(template.content);
  return template.content;
}
function replaceHtml(target, markup) {
  target.replaceChildren(createSanitizedFragment(markup));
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
function compareText(left, right) {
  return left.localeCompare(right, void 0, {
    numeric: true,
    sensitivity: "base"
  });
}
function orderGroups(groups) {
  return [...groups].sort((left, right) => {
    if (left.pinned !== right.pinned) {
      return left.pinned ? -1 : 1;
    }
    if (left.order !== right.order) {
      return left.order - right.order;
    }
    return compareText(left.name, right.name);
  });
}
function orderCards(cards, sortMode) {
  return [...cards].sort((left, right) => {
    if (left.pinned !== right.pinned) {
      return left.pinned ? -1 : 1;
    }
    if (sortMode === "recent") {
      const leftStamp = left.lastUsedAt ? Date.parse(left.lastUsedAt) : 0;
      const rightStamp = right.lastUsedAt ? Date.parse(right.lastUsedAt) : 0;
      if (leftStamp !== rightStamp) {
        return rightStamp - leftStamp;
      }
    }
    if (left.order !== right.order) {
      return left.order - right.order;
    }
    return compareText(left.title, right.title);
  });
}
function reindexRecords(records) {
  return records.map((record, index) => ({
    ...record,
    order: index
  }));
}
function isCompanyMode(state) {
  return state.managed.policy.forceCompanyMode || state.personal.preferences.workspaceMode === "company";
}
function shouldShowManagedContent(state) {
  return isCompanyMode(state) && Boolean(getEffectiveManagedPayload(state));
}
function isPolicyManaged(state) {
  return state.managed.policy.source !== "none";
}
function getEffectiveManagedPayload(state) {
  return state.managed.policy.payload || state.managed.payload;
}
function getEffectiveManagedSettings(state) {
  if (state.managed.policy.source === "policy-endpoint") {
    return {
      enabled: true,
      endpointUrl: state.managed.policy.endpointUrl,
      allowedOrigins: state.managed.policy.allowedOrigins,
      status: state.managed.policy.status,
      lastFetchedAt: state.managed.policy.lastFetchedAt,
      lastError: state.managed.policy.lastError
    };
  }
  if (state.managed.policy.source === "policy-config") {
    return {
      enabled: true,
      endpointUrl: state.managed.policy.endpointUrl,
      allowedOrigins: state.managed.policy.allowedOrigins,
      status: state.managed.policy.status,
      lastFetchedAt: state.managed.policy.lastFetchedAt,
      lastError: state.managed.policy.lastError
    };
  }
  return state.managed.settings;
}
function getEffectiveAccentColor(state) {
  const companyAccent = shouldShowManagedContent(state) ? getEffectiveManagedPayload(state)?.themeOverrides?.accentColor : void 0;
  return normalizeHexColor(companyAccent || state.personal.preferences.accentColor || DEFAULT_ACCENT);
}
function getEffectiveCardSize(state) {
  return shouldShowManagedContent(state) ? getEffectiveManagedPayload(state)?.themeOverrides?.cardSize || state.personal.preferences.cardSize : state.personal.preferences.cardSize;
}
function getEffectiveCardShape(state) {
  return shouldShowManagedContent(state) ? getEffectiveManagedPayload(state)?.themeOverrides?.cardShape || state.personal.preferences.cardShape : state.personal.preferences.cardShape;
}
function getEffectiveDensity(state) {
  return shouldShowManagedContent(state) ? getEffectiveManagedPayload(state)?.themeOverrides?.density || state.personal.preferences.density : state.personal.preferences.density;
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
function describeWallpaper(wallpaper) {
  if (wallpaper.mode === "upload" && wallpaper.imageUrl) {
    return "Uploaded wallpaper";
  }
  if (wallpaper.mode === "managed" && wallpaper.imageUrl) {
    return "Managed wallpaper";
  }
  return "Mesh background";
}
function shortDate(iso) {
  if (!iso) {
    return "Never";
  }
  return new Intl.DateTimeFormat(void 0, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(iso));
}
function compactUrlLabel(url) {
  try {
    const parsed = new URL(url);
    return parsed.host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

// src/shared/bookmarks.ts
function countBookmarkUrls(node) {
  if (node.url) {
    return 1;
  }
  return (node.children || []).reduce((total, child) => total + countBookmarkUrls(child), 0);
}
function walkFolders(nodes, path, folders) {
  for (const node of nodes) {
    if (!node.children?.length) {
      continue;
    }
    const nextPath = [...path, node.title || "Bookmarks"];
    const itemCount = countBookmarkUrls(node);
    if (itemCount > 0 && node.id) {
      folders.push({
        id: node.id,
        title: node.title || "Bookmarks",
        itemCount,
        path: nextPath.join(" / ")
      });
    }
    walkFolders(node.children, nextPath, folders);
  }
}
function flattenBookmarks(nodes, targetGroupId, result, path) {
  for (const node of nodes) {
    if (node.url) {
      try {
        const url = normalizeUrl(node.url);
        const stamp = nowIso();
        result.push({
          id: createId("card"),
          groupId: targetGroupId,
          title: node.title || new URL(url).hostname,
          url,
          note: path.length ? `Imported from ${path.join(" / ")}` : void 0,
          tag: "Imported",
          accentColor: void 0,
          thumbnailMode: "none",
          pinned: false,
          order: result.length,
          createdAt: stamp,
          updatedAt: stamp,
          usageCount: 0,
          source: "personal",
          openMode: "current"
        });
      } catch {
        continue;
      }
      continue;
    }
    if (node.children?.length) {
      flattenBookmarks(node.children, targetGroupId, result, [...path, node.title || "Folder"]);
    }
  }
}
async function listBookmarkFolders() {
  const tree = await chrome.bookmarks.getTree();
  const folders = [];
  walkFolders(tree, [], folders);
  return folders.sort((left, right) => left.path.localeCompare(right.path));
}
async function importBookmarkFolderToCards(folderId, targetGroupId) {
  const tree = await chrome.bookmarks.getSubTree(folderId);
  const cards = [];
  flattenBookmarks(tree, targetGroupId, cards, []);
  return cards;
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
function shouldRefreshManagedConfig(settings, payload) {
  if (!settings.enabled || !settings.endpointUrl) {
    return false;
  }
  if (!payload || payload.endpointUrl !== settings.endpointUrl) {
    return true;
  }
  if (!settings.lastFetchedAt) {
    return true;
  }
  return Date.now() - Date.parse(settings.lastFetchedAt) > MANAGED_REFRESH_MS;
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
function validateManagedConfigDocument(document2, endpointUrl, allowedOrigins = [], options) {
  const endpoint = validateManagedEndpoint(endpointUrl, allowedOrigins, options);
  return normalizeManagedConfigDocument(document2, {
    endpointUrl: endpoint.toString(),
    sourceOrigin: endpoint.origin
  });
}
function validateManagedConfigDocumentFromExtension(document2, sourceLabel = "policy") {
  const extensionOrigin = new URL(chrome.runtime.getURL("")).origin;
  return normalizeManagedConfigDocument(document2, {
    endpointUrl: chrome.runtime.getURL(sourceLabel),
    sourceOrigin: extensionOrigin
  });
}
async function fetchManagedConfig(endpointUrl, allowedOrigins = [], options) {
  const endpoint = validateManagedEndpoint(endpointUrl, allowedOrigins, options);
  const response = await fetch(endpoint.toString(), {
    cache: "no-store",
    credentials: "omit",
    headers: {
      accept: "application/json"
    }
  });
  if (!response.ok) {
    throw new Error(`Managed config request failed with ${response.status}.`);
  }
  const json = await response.json();
  return validateManagedConfigDocument(json, endpoint.toString(), allowedOrigins, options);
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
function getSearchEngineDefinition(engineId) {
  return SEARCH_ENGINE_BY_ID.get(engineId) || SEARCH_ENGINE_DEFINITIONS[0];
}
function listSearchEngineDefinitions(engineIds) {
  const orderedIds = engineIds.length ? engineIds : [];
  return orderedIds.map((engineId) => SEARCH_ENGINE_BY_ID.get(engineId)).filter(Boolean);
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
async function resetAppState() {
  const fresh = createDefaultState();
  await saveAppState(fresh);
  return applyManagedPolicy(fresh, await loadManagedPolicyState());
}
function subscribeToState(listener) {
  const onChanged = async (changes, areaName) => {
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

// src/shared/export.ts
function createBackupPayload(state) {
  return {
    exportedAt: nowIso(),
    schemaVersion: SCHEMA_VERSION,
    app: "DeckDuck",
    personal: structuredClone(state.personal)
  };
}
async function downloadJson(filename, json) {
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  try {
    if (chrome.downloads?.download) {
      await new Promise((resolve, reject) => {
        chrome.downloads.download(
          {
            url,
            filename,
            saveAs: true
          },
          (downloadId) => {
            const lastError = chrome.runtime.lastError?.message;
            if (lastError) {
              reject(new Error(lastError));
              return;
            }
            if (!downloadId) {
              reject(new Error("Backup export was cancelled."));
              return;
            }
            resolve();
          }
        );
      });
      return;
    }
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 3e4);
  }
}
function parseBackupJson(contents) {
  const parsed = JSON.parse(contents);
  if (parsed.app !== "DeckDuck" || !parsed.personal) {
    throw new Error("This file is not a DeckDuck backup.");
  }
  return coerceAppState({
    personal: parsed.personal
  }).personal;
}

// src/shared/security.ts
async function hashPasscode(passcode) {
  const normalized = passcode.trim();
  const encoded = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
async function verifyPasscode(passcode, existingHash) {
  if (!existingHash) {
    return false;
  }
  return await hashPasscode(passcode) === existingHash;
}

// src/shared/sync-config.ts
var BUILT_IN_ONEDRIVE_CLIENT_ID = "514780e8-c2e0-4a6f-81a3-918643154d5f";
var BUILT_IN_ONEDRIVE_TENANT = "common";
var EXPOSE_ADVANCED_ONEDRIVE_OVERRIDE = false;
function hasBuiltInOneDriveClientId() {
  return Boolean(BUILT_IN_ONEDRIVE_CLIENT_ID.trim());
}
function shouldExposeAdvancedOneDriveOverride() {
  return EXPOSE_ADVANCED_ONEDRIVE_OVERRIDE || !hasBuiltInOneDriveClientId();
}
function getResolvedOneDriveConfig(sync) {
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

// src/shared/personal-sync.ts
function toSyncablePreferences(state) {
  const {
    workspaceMode: _workspaceMode,
    lastActiveGroupId: _lastActiveGroupId,
    dismissedBannerIds: _dismissedBannerIds,
    ...rest
  } = state.personal.preferences;
  return structuredClone(rest);
}
function toSyncableCards(state) {
  return state.personal.cards.map((card) => ({
    ...structuredClone(card),
    usageCount: 0,
    lastUsedAt: void 0
  }));
}
function stableValue(value) {
  if (Array.isArray(value)) {
    return value.map((item) => stableValue(item));
  }
  if (value && typeof value === "object") {
    return Object.keys(value).sort().reduce((result, key) => {
      result[key] = stableValue(value[key]);
      return result;
    }, {});
  }
  return value;
}
async function sha256Base64Url(contents) {
  const bytes = new TextEncoder().encode(contents);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const raw = Array.from(new Uint8Array(digest), (value) => String.fromCharCode(value)).join("");
  return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function createPersonalSyncSnapshot(state) {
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
function serializePersonalSyncSnapshot(snapshot) {
  return JSON.stringify(snapshot, null, 2);
}
async function hashPersonalSyncSnapshot(snapshot) {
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
function parsePersonalSyncSnapshot(contents) {
  const parsed = JSON.parse(contents);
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
        lastActiveGroupId: void 0
      },
      onboarding: parsed.personal.onboarding,
      security: {
        companyModeLock: {
          enabled: false
        }
      },
      metadata: {}
    }
  });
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

// src/shared/onedrive-sync.ts
var MICROSOFT_LOGIN_ORIGIN = "https://login.microsoftonline.com/*";
var MICROSOFT_GRAPH_ORIGIN = "https://graph.microsoft.com/*";
var ONEDRIVE_SYNC_FILE_NAME = "deckduck-personal.json";
var ONEDRIVE_SCOPES = ["offline_access", "openid", "profile", "User.Read", "Files.ReadWrite.AppFolder"];
function ensureClientId(sync) {
  const clientId = getResolvedOneDriveConfig(sync).clientId;
  if (!clientId) {
    throw new Error("This DeckDuck build does not have a bundled Microsoft app registration yet. Use the advanced sync override or configure the built-in app ID before signing in.");
  }
  return clientId;
}
function getTenant(sync) {
  return getResolvedOneDriveConfig(sync).tenant;
}
async function ensureOneDrivePermissions() {
  const origins = [MICROSOFT_LOGIN_ORIGIN, MICROSOFT_GRAPH_ORIGIN];
  const hasPermission = await chrome.permissions.contains({ origins });
  if (hasPermission) {
    return;
  }
  const granted = await chrome.permissions.request({ origins });
  if (!granted) {
    throw new Error("OneDrive sync needs permission to contact Microsoft sign-in and Graph endpoints.");
  }
}
function randomString(length = 64) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
}
function base64UrlEncode(bytes) {
  const raw = Array.from(bytes, (value) => String.fromCharCode(value)).join("");
  return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function createPkcePair() {
  const verifier = randomString(48);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return {
    verifier,
    challenge: base64UrlEncode(new Uint8Array(digest))
  };
}
function getAuthorizeUrl(sync, challenge, redirectUri) {
  const clientId = ensureClientId(sync);
  const tenant = getTenant(sync);
  const url = new URL(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_mode", "query");
  url.searchParams.set("scope", ONEDRIVE_SCOPES.join(" "));
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}
async function postTokenRequest(sync, params) {
  const tenant = getTenant(sync);
  const response = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded"
    },
    body: params.toString()
  });
  if (!response.ok) {
    let detail = "";
    try {
      const errorPayload = await response.json();
      detail = errorPayload.error_description || errorPayload.error || "";
    } catch {
      detail = "";
    }
    throw new Error(detail ? `Microsoft token exchange failed. ${detail}` : `Microsoft token exchange failed with ${response.status}.`);
  }
  return response.json();
}
async function exchangeAuthCode(sync, code, verifier, redirectUri) {
  const params = new URLSearchParams();
  params.set("client_id", ensureClientId(sync));
  params.set("grant_type", "authorization_code");
  params.set("code", code);
  params.set("redirect_uri", redirectUri);
  params.set("code_verifier", verifier);
  params.set("scope", ONEDRIVE_SCOPES.join(" "));
  return postTokenRequest(sync, params);
}
async function refreshAccessToken(sync) {
  const refreshToken = sync.onedrive.refreshToken;
  if (!refreshToken) {
    throw new Error("Sign in to OneDrive again before syncing.");
  }
  const params = new URLSearchParams();
  params.set("client_id", ensureClientId(sync));
  params.set("grant_type", "refresh_token");
  params.set("refresh_token", refreshToken);
  params.set("scope", ONEDRIVE_SCOPES.join(" "));
  return postTokenRequest(sync, params);
}
async function graphRequest(accessToken, path, init) {
  return fetch(`https://graph.microsoft.com/v1.0${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${accessToken}`,
      accept: "application/json",
      ...init?.headers || {}
    }
  });
}
async function getGraphErrorDetail(response) {
  try {
    const payload = await response.json();
    const code = payload.error?.code?.trim();
    const message = payload.error?.message?.trim();
    if (code && message) {
      return `${code}: ${message}`;
    }
    return code || message || "";
  } catch {
    return "";
  }
}
async function ensureAppFolder(accessToken) {
  const response = await graphRequest(accessToken, "/me/drive/special/approot");
  if (response.ok) {
    return;
  }
  const detail = await getGraphErrorDetail(response);
  throw new Error(detail ? `OneDrive app folder setup failed. ${detail}` : `OneDrive app folder setup failed with ${response.status}.`);
}
async function getProfile(accessToken) {
  const response = await graphRequest(accessToken, "/me?$select=id,displayName,userPrincipalName,mail");
  if (!response.ok) {
    throw new Error(`Microsoft profile request failed with ${response.status}.`);
  }
  const json = await response.json();
  const email = json.userPrincipalName || json.mail || void 0;
  return {
    id: json.id || "",
    label: json.displayName || email || "Microsoft account",
    email
  };
}
function getOneDriveRedirectUrl() {
  return chrome.identity.getRedirectURL("onedrive-sync");
}
var OneDriveSyncProvider = class {
  constructor(sync) {
    this.sync = sync;
  }
  id = "onedrive";
  getRedirectUrl() {
    return getOneDriveRedirectUrl();
  }
  async connectInteractive() {
    await ensureOneDrivePermissions();
    const redirectUri = this.getRedirectUrl();
    const { verifier, challenge } = await createPkcePair();
    const resultUrl = await chrome.identity.launchWebAuthFlow({
      url: getAuthorizeUrl(this.sync, challenge, redirectUri),
      interactive: true
    });
    if (!resultUrl) {
      throw new Error("Microsoft sign-in did not return a redirect URL.");
    }
    const redirected = new URL(resultUrl);
    const error = redirected.searchParams.get("error");
    if (error) {
      const detail = redirected.searchParams.get("error_description") || error;
      throw new Error(`Microsoft sign-in was not completed. ${detail}`);
    }
    const code = redirected.searchParams.get("code");
    if (!code) {
      throw new Error("Microsoft sign-in did not return an authorization code.");
    }
    const tokens = await exchangeAuthCode(this.sync, code, verifier, redirectUri);
    if (!tokens.refresh_token) {
      throw new Error("Microsoft did not return a refresh token. Check the app registration scopes and redirect URI.");
    }
    const profile = await getProfile(tokens.access_token);
    return {
      accountId: profile.id,
      accountLabel: profile.label,
      accountEmail: profile.email,
      refreshToken: tokens.refresh_token
    };
  }
  async fetchRemoteSnapshot() {
    await ensureOneDrivePermissions();
    const tokenResult = await refreshAccessToken(this.sync);
    const accessToken = tokenResult.access_token;
    const remoteItemPath = `/me/drive/special/approot:/${encodeURIComponent(ONEDRIVE_SYNC_FILE_NAME)}`;
    await ensureAppFolder(accessToken);
    const metadataResponse = await graphRequest(
      accessToken,
      `${remoteItemPath}:`
    );
    if (metadataResponse.status === 404) {
      return null;
    }
    if (!metadataResponse.ok) {
      const detail = await getGraphErrorDetail(metadataResponse);
      throw new Error(detail ? `OneDrive metadata request failed. ${detail}` : `OneDrive metadata request failed with ${metadataResponse.status}.`);
    }
    const metadata = await metadataResponse.json();
    const contentResponse = await graphRequest(
      accessToken,
      `${remoteItemPath}:/content`,
      {
        headers: {
          accept: "application/json"
        }
      }
    );
    if (!contentResponse.ok) {
      const detail = await getGraphErrorDetail(contentResponse);
      throw new Error(detail ? `OneDrive content request failed. ${detail}` : `OneDrive content request failed with ${contentResponse.status}.`);
    }
    const snapshot = parsePersonalSyncSnapshot(await contentResponse.text());
    return {
      snapshot,
      hash: await hashPersonalSyncSnapshot(snapshot),
      fileId: metadata.id || "",
      fileName: metadata.name || ONEDRIVE_SYNC_FILE_NAME,
      webUrl: metadata.webUrl,
      eTag: metadata.eTag,
      updatedAt: metadata.lastModifiedDateTime,
      nextRefreshToken: tokenResult.refresh_token || this.sync.onedrive.refreshToken
    };
  }
  async pushSnapshot(snapshot) {
    await ensureOneDrivePermissions();
    const tokenResult = await refreshAccessToken(this.sync);
    const accessToken = tokenResult.access_token;
    const serialized = serializePersonalSyncSnapshot(snapshot);
    const size = new Blob([serialized]).size;
    const remoteItemPath = `/me/drive/special/approot:/${encodeURIComponent(ONEDRIVE_SYNC_FILE_NAME)}`;
    await ensureAppFolder(accessToken);
    if (size > 39e5) {
      throw new Error("This DeckDuck sync snapshot is too large for the current OneDrive sync path. Reduce large wallpapers or thumbnails before syncing again.");
    }
    const response = await graphRequest(
      accessToken,
      `${remoteItemPath}:/content`,
      {
        method: "PUT",
        headers: {
          "content-type": "application/json"
        },
        body: serialized
      }
    );
    if (!response.ok) {
      const detail = await getGraphErrorDetail(response);
      throw new Error(detail ? `OneDrive upload failed. ${detail}` : `OneDrive upload failed with ${response.status}.`);
    }
    const metadata = await response.json();
    return {
      fileId: metadata.id || "",
      fileName: metadata.name || ONEDRIVE_SYNC_FILE_NAME,
      webUrl: metadata.webUrl,
      eTag: metadata.eTag,
      updatedAt: metadata.lastModifiedDateTime,
      nextRefreshToken: tokenResult.refresh_token || this.sync.onedrive.refreshToken
    };
  }
  async disconnect() {
    return;
  }
};

// src/shared/search.ts
function scoreTextMatch(haystack, query) {
  const normalizedHaystack = haystack.toLowerCase();
  const normalizedQuery = query.toLowerCase();
  if (!normalizedQuery) {
    return 0;
  }
  if (normalizedHaystack === normalizedQuery) {
    return 150;
  }
  if (normalizedHaystack.startsWith(normalizedQuery)) {
    return 90;
  }
  if (normalizedHaystack.includes(normalizedQuery)) {
    return 60;
  }
  return 0;
}
function searchCards(state, query, groups, cards) {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return [];
  }
  const groupById = new Map(groups.map((group) => [group.id, group]));
  const recentOrder = new Map(state.recent.cardIds.map((cardId, index) => [cardId, index]));
  const activeGroupId = state.personal.preferences.lastActiveGroupId;
  return cards.map((card) => {
    const group = groupById.get(card.groupId);
    const titleScore = scoreTextMatch(card.title, normalizedQuery);
    const noteScore = scoreTextMatch(card.note || "", normalizedQuery);
    const tagScore = scoreTextMatch(card.tag || "", normalizedQuery);
    const urlScore = scoreTextMatch(card.url, normalizedQuery);
    const hostScore = scoreTextMatch(compactUrlLabel(card.url), normalizedQuery);
    const groupScore = scoreTextMatch(group?.name || "", normalizedQuery);
    const recentScore = recentOrder.has(card.id) ? Math.max(0, 18 - recentOrder.get(card.id)) : 0;
    const contextualScore = (card.groupId === activeGroupId ? 22 : 0) + (card.pinned ? 12 : 0) + recentScore + Math.min(card.usageCount, 8);
    const score = titleScore * 2 + noteScore + tagScore + urlScore + hostScore + groupScore + contextualScore;
    if (!score) {
      return null;
    }
    let reason = "Matched title";
    if (!titleScore && noteScore) {
      reason = "Matched note";
    } else if (!titleScore && tagScore) {
      reason = "Matched tag";
    } else if (!titleScore && (hostScore || urlScore)) {
      reason = "Matched link";
    } else if (!titleScore && groupScore) {
      reason = "Matched group";
    }
    return {
      card,
      group,
      score,
      reason
    };
  }).filter(Boolean).sort((left, right) => {
    if (left.score !== right.score) {
      return right.score - left.score;
    }
    if (left.group?.id === activeGroupId !== (right.group?.id === activeGroupId)) {
      return left.group?.id === activeGroupId ? -1 : 1;
    }
    return compareText(left.card.title, right.card.title);
  });
}
function buildCommandPaletteItems(state, groups, cards, activeGroupId) {
  const recentOrder = new Map(state.recent.cardIds.map((cardId, index) => [cardId, index]));
  const groupById = new Map(groups.map((group) => [group.id, group]));
  const sortedCards = [...cards].sort((left, right) => {
    const leftRecent = recentOrder.has(left.id) ? recentOrder.get(left.id) : Number.MAX_SAFE_INTEGER;
    const rightRecent = recentOrder.has(right.id) ? recentOrder.get(right.id) : Number.MAX_SAFE_INTEGER;
    if (leftRecent !== rightRecent) {
      return leftRecent - rightRecent;
    }
    const leftCurrent = left.groupId === activeGroupId;
    const rightCurrent = right.groupId === activeGroupId;
    if (leftCurrent !== rightCurrent) {
      return leftCurrent ? -1 : 1;
    }
    if (left.pinned !== right.pinned) {
      return left.pinned ? -1 : 1;
    }
    return compareText(left.title, right.title);
  });
  const bookmarkItems = sortedCards.map((card) => {
    const group = groupById.get(card.groupId);
    const host = compactUrlLabel(card.url);
    const recentPosition = recentOrder.get(card.id);
    const priority = (recentPosition !== void 0 ? Math.max(0, 48 - recentPosition * 4) : 0) + (card.groupId === activeGroupId ? 26 : 0) + (card.pinned ? 10 : 0) + Math.min(card.usageCount, 10);
    return {
      id: `bookmark-${card.id}`,
      type: "bookmark",
      title: card.title,
      subtitle: `${group?.name || "Group"} - ${host}`,
      keywords: [card.note || "", card.tag || "", group?.name || "", host, card.url].filter(Boolean),
      defaultVisible: recentOrder.has(card.id),
      priority,
      cardId: card.id,
      groupId: card.groupId
    };
  });
  const groupItems = groups.map((group) => ({
    id: `group-${group.id}`,
    type: "group",
    title: group.name,
    subtitle: group.id === activeGroupId ? "Current group" : group.source === "managed" ? "Managed group" : "Group",
    keywords: [group.pinned ? "pinned" : "", group.source === "managed" ? "company managed" : ""].filter(Boolean),
    defaultVisible: true,
    priority: (group.id === activeGroupId ? 30 : 0) + (group.pinned ? 12 : 0),
    groupId: group.id
  }));
  const actionItems = [
    {
      id: "action-new-card",
      type: "action",
      title: "Add bookmark",
      subtitle: "Create a new card in the current group",
      defaultVisible: true,
      priority: 18,
      keywords: ["new", "bookmark", "card", "create"],
      actionId: "new-card"
    },
    {
      id: "action-new-card-clipboard",
      type: "action",
      title: "Paste bookmark from clipboard",
      subtitle: "Open quick add and prefill a URL from your clipboard when possible",
      defaultVisible: true,
      priority: 16,
      keywords: ["paste", "clipboard", "quick add", "url"],
      actionId: "new-card-clipboard"
    },
    {
      id: "action-new-group",
      type: "action",
      title: "Add group",
      subtitle: "Create a new top tab",
      defaultVisible: true,
      priority: 16,
      keywords: ["new", "group", "tab"],
      actionId: "new-group"
    },
    {
      id: "action-import-bookmarks",
      type: "action",
      title: "Import browser bookmarks",
      subtitle: "Jump straight to the Data section in settings",
      defaultVisible: true,
      priority: 12,
      keywords: ["import", "browser", "bookmarks", "settings"],
      actionId: "open-settings-section",
      actionValue: "data"
    },
    {
      id: "action-open-onboarding",
      type: "action",
      title: "Open tutorial",
      subtitle: "Revisit the DeckDuck onboarding walkthrough",
      defaultVisible: true,
      priority: 10,
      keywords: ["tutorial", "onboarding", "help", "guide"],
      actionId: "open-onboarding"
    },
    {
      id: "action-open-settings",
      type: "action",
      title: "Open settings",
      subtitle: isCompanyMode(state) ? "Adjust theme, layout, data, and company controls" : "Adjust theme, layout, and data controls",
      defaultVisible: true,
      priority: 12,
      keywords: ["settings", "preferences", "options", "theme", "layout"],
      actionId: "open-settings"
    },
    {
      id: "action-focus-mode",
      type: "action",
      title: state.personal.preferences.focusMode ? "Exit focus mode" : "Enter focus mode",
      subtitle: "Reduce chrome for a calmer workspace",
      defaultVisible: true,
      priority: 14,
      keywords: ["focus", "calm", "minimal"],
      actionId: "toggle-focus"
    }
  ];
  const managedSettings = getEffectiveManagedSettings(state);
  if (isCompanyMode(state) && managedSettings.endpointUrl) {
    actionItems.push({
      id: "action-refresh-managed",
      type: "action",
      title: "Refresh company content",
      subtitle: "Reload approved company groups and branding",
      defaultVisible: true,
      priority: 18,
      keywords: ["refresh", "company", "managed", "reload"],
      actionId: "refresh-managed"
    });
  }
  return [...bookmarkItems, ...groupItems, ...actionItems];
}
function filterPaletteItems(items, query) {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return items.filter((item) => item.defaultVisible !== false);
  }
  return items.map((item) => {
    const haystacks = [
      item.title,
      item.subtitle || "",
      ...item.keywords || []
    ];
    const score = haystacks.reduce((total, current) => total + scoreTextMatch(current, normalizedQuery), 0);
    if (!score) {
      return null;
    }
    return {
      item,
      score: score + (item.priority || 0)
    };
  }).filter(Boolean).sort((left, right) => right.score - left.score || compareText(left.item.title, right.item.title)).map((entry) => entry.item);
}

// src/shared/state-service.ts
function getManagedOrigin(state) {
  return getEffectiveManagedPayload(state)?.sourceOrigin;
}
function normalizePersonalCollections(state) {
  if (!state.personal.groups.length) {
    state.personal.groups = [createEmptyGroup()];
  }
  state.personal.groups = reindexRecords(state.personal.groups);
  const validGroupIds = new Set(state.personal.groups.map((group) => group.id));
  const groupedCards = /* @__PURE__ */ new Map();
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
  state.personal.cards = state.personal.groups.flatMap(
    (group) => reindexRecords(orderCards(groupedCards.get(group.id) || [], "manual"))
  );
  if (!state.personal.preferences.lastActiveGroupId || !validGroupIds.has(state.personal.preferences.lastActiveGroupId)) {
    state.personal.preferences.lastActiveGroupId = state.personal.groups[0]?.id;
  }
  const validCardIds = /* @__PURE__ */ new Set([
    ...state.personal.cards.map((card) => card.id),
    ...(getEffectiveManagedPayload(state)?.cards || []).map((card) => card.id)
  ]);
  state.recent.cardIds = dedupeRecents(state.recent.cardIds.filter((cardId) => validCardIds.has(cardId)));
}
function reindexManagedPayload(payload) {
  if (!payload) {
    return;
  }
  payload.groups = reindexRecords(payload.groups);
  const validGroupIds = new Set(payload.groups.map((group) => group.id));
  const groupedCards = /* @__PURE__ */ new Map();
  for (const group of payload.groups) {
    groupedCards.set(group.id, []);
  }
  for (const card of payload.cards) {
    if (!validGroupIds.has(card.groupId)) {
      continue;
    }
    groupedCards.get(card.groupId)?.push(card);
  }
  payload.cards = payload.groups.flatMap(
    (group) => reindexRecords(orderCards(groupedCards.get(group.id) || [], "manual"))
  );
}
function reindexManagedCollections(state) {
  reindexManagedPayload(state.managed.payload);
  reindexManagedPayload(state.managed.policy.payload);
}
function finalizeState(state) {
  normalizePersonalCollections(state);
  reindexManagedCollections(state);
}
function clearSyncConflict(sync) {
  sync.conflict = void 0;
}
function clearOneDriveSession(sync) {
  sync.onedrive.refreshToken = void 0;
  sync.onedrive.accountId = void 0;
  sync.onedrive.accountLabel = void 0;
  sync.onedrive.accountEmail = void 0;
  sync.onedrive.remoteFileId = void 0;
  sync.onedrive.remoteFileName = void 0;
  sync.onedrive.remoteFileWebUrl = void 0;
  sync.onedrive.remoteETag = void 0;
  sync.lastSyncedAt = void 0;
  sync.lastSyncDirection = void 0;
  sync.lastSyncedHash = void 0;
  sync.lastRemoteHash = void 0;
  sync.lastError = void 0;
  clearSyncConflict(sync);
}
function resolveSyncStatus(sync) {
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
function applyRemotePersonalSnapshot(draft, snapshot, sourceLabel) {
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
    return usage ? {
      ...card,
      usageCount: usage.usageCount,
      lastUsedAt: usage.lastUsedAt
    } : card;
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
function getAllGroups(state) {
  const managedGroups = shouldShowManagedContent(state) ? getEffectiveManagedPayload(state)?.groups || [] : [];
  return orderGroups([
    ...state.personal.groups,
    ...managedGroups
  ]);
}
function getAllCards(state) {
  const managedCards = shouldShowManagedContent(state) ? getEffectiveManagedPayload(state)?.cards || [] : [];
  return [
    ...state.personal.cards,
    ...managedCards
  ];
}
function getCardById(state, cardId) {
  return getAllCards(state).find((card) => card.id === cardId);
}
function findDuplicateMatches(state, url, excludeCardId) {
  const normalizedUrl = normalizeUrl(url);
  const groups = new Map(getAllGroups(state).map((group) => [group.id, group]));
  return getAllCards(state).filter((card) => card.url === normalizedUrl && card.id !== excludeCardId).map((card) => ({
    cardId: card.id,
    title: card.title,
    url: card.url,
    groupName: groups.get(card.groupId)?.name
  }));
}
var DeckDuckDataService = class {
  state = null;
  listeners = /* @__PURE__ */ new Set();
  unsubscribeStorage;
  operationChain = Promise.resolve();
  async init() {
    this.state = await loadAppState();
    this.unsubscribeStorage = subscribeToState((nextState) => {
      this.state = nextState;
      this.emit();
    });
    return this.getState();
  }
  dispose() {
    this.unsubscribeStorage?.();
    this.unsubscribeStorage = void 0;
  }
  getState() {
    if (!this.state) {
      throw new Error("DeckDuckDataService has not been initialized.");
    }
    return this.state;
  }
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  emit() {
    const state = this.getState();
    for (const listener of this.listeners) {
      listener(state);
    }
  }
  async commit(mutator) {
    let result;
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
  async resetToDefaults() {
    this.state = await resetAppState();
    this.emit();
    return this.getState();
  }
  async setPreferences(patch) {
    return this.commit((draft) => {
      draft.personal.preferences = {
        ...draft.personal.preferences,
        ...patch,
        workspaceMode: patch.workspaceMode === "company" || patch.workspaceMode === "individual" ? patch.workspaceMode : draft.personal.preferences.workspaceMode,
        accentColor: typeof patch.accentColor === "string" ? normalizeHexColor(patch.accentColor, DEFAULT_ACCENT) : draft.personal.preferences.accentColor,
        wallpaper: {
          ...draft.personal.preferences.wallpaper,
          ...patch.wallpaper || {}
        }
      };
      return draft.personal.preferences;
    });
  }
  async completeOnboarding() {
    await this.commit((draft) => {
      draft.personal.onboarding.completed = true;
      draft.personal.onboarding.completedAt = nowIso();
    });
  }
  async resetOnboarding() {
    await this.commit((draft) => {
      draft.personal.onboarding.completed = false;
      draft.personal.onboarding.completedAt = void 0;
    });
  }
  async setCompanyModeLock(passcodeHash, hint) {
    await this.commit((draft) => {
      draft.personal.security.companyModeLock = {
        enabled: true,
        passcodeHash,
        hint: hint?.trim() || void 0
      };
    });
  }
  async clearCompanyModeLock() {
    await this.commit((draft) => {
      draft.personal.security.companyModeLock = {
        enabled: false
      };
    });
  }
  async dismissBanner(bannerId) {
    await this.commit((draft) => {
      if (!draft.personal.preferences.dismissedBannerIds.includes(bannerId)) {
        draft.personal.preferences.dismissedBannerIds.push(bannerId);
      }
    });
  }
  async createGroup(input) {
    return this.commit((draft) => {
      const stamp = nowIso();
      const group = {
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
  async updateGroup(groupId, patch) {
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
  async deleteGroup(groupId) {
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
  async reorderGroups(orderedGroupIds) {
    await this.commit((draft) => {
      const order = new Map(orderedGroupIds.map((id, index) => [id, index]));
      draft.personal.groups.sort((left, right) => {
        const leftOrder = order.has(left.id) ? order.get(left.id) : Number.MAX_SAFE_INTEGER;
        const rightOrder = order.has(right.id) ? order.get(right.id) : Number.MAX_SAFE_INTEGER;
        return leftOrder - rightOrder;
      });
    });
  }
  async createCard(input) {
    return this.commit((draft) => {
      const targetGroup = draft.personal.groups.find((group) => group.id === input.groupId);
      if (!targetGroup) {
        throw new Error("Choose a personal group before creating a bookmark.");
      }
      const stamp = nowIso();
      const managedOrigin = getManagedOrigin(draft);
      const card = {
        id: createId("card"),
        groupId: input.groupId,
        title: input.title.trim(),
        url: normalizeUrl(input.url),
        note: input.note?.trim() || void 0,
        tag: input.tag?.trim() || void 0,
        accentColor: input.accentColor || void 0,
        thumbnailMode: input.thumbnailUrl ? input.thumbnailMode : "none",
        thumbnailUrl: input.thumbnailUrl ? normalizeMediaUrl(input.thumbnailUrl, managedOrigin) : void 0,
        pinned: input.pinned,
        order: draft.personal.cards.filter((card2) => card2.groupId === input.groupId).length,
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
  async updateCard(cardId, input) {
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
      card.note = input.note?.trim() || void 0;
      card.tag = input.tag?.trim() || void 0;
      card.accentColor = input.accentColor || void 0;
      card.thumbnailMode = input.thumbnailUrl ? input.thumbnailMode : "none";
      card.thumbnailUrl = input.thumbnailUrl ? normalizeMediaUrl(input.thumbnailUrl, managedOrigin) : void 0;
      card.pinned = input.pinned;
      card.openMode = input.openMode;
      card.updatedAt = nowIso();
      draft.personal.preferences.lastActiveGroupId = input.groupId;
    });
  }
  async duplicateCard(cardId) {
    return this.commit((draft) => {
      const sourceCard = getCardById(draft, cardId);
      if (!sourceCard) {
        throw new Error("Bookmark not found.");
      }
      const fallbackGroupId = draft.personal.groups.find((group) => group.id === sourceCard.groupId)?.id || draft.personal.preferences.lastActiveGroupId || draft.personal.groups[0]?.id;
      if (!fallbackGroupId) {
        throw new Error("No personal group is available for the duplicate.");
      }
      const stamp = nowIso();
      const duplicate = {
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
  async deleteCard(cardId) {
    await this.commit((draft) => {
      draft.personal.cards = draft.personal.cards.filter((candidate) => candidate.id !== cardId);
      draft.recent.cardIds = draft.recent.cardIds.filter((candidate) => candidate !== cardId);
    });
  }
  async restoreCard(snapshot) {
    await this.commit((draft) => {
      if (draft.personal.cards.some((candidate) => candidate.id === snapshot.id)) {
        return;
      }
      const fallbackGroupId = draft.personal.groups.find((group) => group.id === snapshot.groupId)?.id || draft.personal.preferences.lastActiveGroupId || draft.personal.groups[0]?.id;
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
  async moveCard(cardId, targetGroupId, targetIndex) {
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
      const targetCards = draft.personal.cards.filter((candidate) => candidate.groupId === targetGroupId && candidate.id !== cardId).sort((left, right) => left.order - right.order);
      const insertAt = typeof targetIndex === "number" ? Math.max(0, Math.min(targetCards.length, targetIndex)) : targetCards.length;
      targetCards.splice(insertAt, 0, card);
      const nextCards = draft.personal.cards.filter((candidate) => candidate.groupId !== targetGroupId && candidate.id !== cardId);
      draft.personal.cards = [...nextCards, ...targetCards];
      draft.personal.preferences.lastActiveGroupId = targetGroupId;
    });
  }
  async reorderCards(groupId, orderedCardIds) {
    await this.commit((draft) => {
      const groupCards = draft.personal.cards.filter((card) => card.groupId === groupId);
      const order = new Map(orderedCardIds.map((id, index) => [id, index]));
      groupCards.sort((left, right) => {
        const leftOrder = order.has(left.id) ? order.get(left.id) : Number.MAX_SAFE_INTEGER;
        const rightOrder = order.has(right.id) ? order.get(right.id) : Number.MAX_SAFE_INTEGER;
        return leftOrder - rightOrder;
      });
      const remaining = draft.personal.cards.filter((card) => card.groupId !== groupId);
      draft.personal.cards = [...remaining, ...groupCards];
    });
  }
  async setLastActiveGroup(groupId) {
    await this.commit((draft) => {
      draft.personal.preferences.lastActiveGroupId = groupId;
    });
  }
  async markCardUsed(cardId) {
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
  async importBrowserBookmarks(folderId, targetGroupId, newGroupName) {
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
  async importBackup(personalState, label = "backup.json") {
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
  async markExported(filename = "deckduck-backup.json") {
    await this.commit((draft) => {
      draft.personal.metadata.lastExportedAt = nowIso();
    });
  }
  getPersonalSyncRedirectUrl(provider) {
    if (provider === "onedrive") {
      return getOneDriveRedirectUrl();
    }
    throw new Error("Unsupported sync provider.");
  }
  async getCurrentPersonalSyncHash() {
    return hashPersonalSyncSnapshot(createPersonalSyncSnapshot(this.getState()));
  }
  async updatePersonalSyncSettings(patch) {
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
          clientId: typeof patch.onedrive.clientId === "string" ? patch.onedrive.clientId.trim() : draft.sync.onedrive.clientId,
          tenant: typeof patch.onedrive.tenant === "string" && patch.onedrive.tenant.trim() ? patch.onedrive.tenant.trim() : draft.sync.onedrive.tenant
        };
      }
      if (draft.sync.provider !== "onedrive") {
        clearOneDriveSession(draft.sync);
      }
      clearSyncConflict(draft.sync);
      draft.sync.lastError = void 0;
      draft.sync.status = resolveSyncStatus(draft.sync);
    });
  }
  createSyncProvider(sync = this.getState().sync) {
    if (!sync.enabled || sync.provider === "none") {
      throw new Error("Personal sync is turned off.");
    }
    if (sync.provider === "onedrive") {
      return new OneDriveSyncProvider(sync);
    }
    throw new Error("This sync provider is not implemented yet.");
  }
  async connectOneDrive() {
    await this.commit((draft) => {
      draft.sync.enabled = true;
      draft.sync.provider = "onedrive";
      draft.sync.status = getResolvedOneDriveConfig(draft.sync).clientId ? "connecting" : "not-configured";
      draft.sync.lastError = void 0;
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
        draft.sync.lastError = void 0;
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
  async signOutPersonalSync() {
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
  async applySyncSuccess(result) {
    await this.commit((draft) => {
      draft.sync.lastError = void 0;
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
  async syncNow() {
    await this.commit((draft) => {
      draft.sync.status = "syncing";
      draft.sync.lastError = void 0;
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
          draft.sync.lastError = void 0;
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
          draft.sync.lastError = void 0;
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
  async pushLocalSnapshotToCloud() {
    await this.commit((draft) => {
      draft.sync.status = "syncing";
      draft.sync.lastError = void 0;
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
  async pullCloudSnapshot() {
    await this.commit((draft) => {
      draft.sync.status = "syncing";
      draft.sync.lastError = void 0;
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
  async buildLocalSyncBackup() {
    const payload = createBackupPayload(this.getState());
    const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
    return {
      filename: `deckduck-sync-backup-${stamp}.json`,
      json: JSON.stringify(payload, null, 2)
    };
  }
  async updateManagedSettings(patch, options) {
    await this.commit((draft) => {
      draft.managed.settings = {
        ...draft.managed.settings,
        ...patch
      };
      if (!draft.managed.settings.enabled && options?.clearPayloadWhenDisabled !== false) {
        draft.managed.payload = void 0;
        draft.managed.settings.status = "idle";
        draft.managed.settings.lastError = void 0;
      }
    });
  }
  async refreshManagedConfig(force = false) {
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
        draft.managed.policy.lastError = void 0;
      });
    } else {
      await this.updateManagedSettings({
        status: "loading",
        lastError: void 0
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
          draft.managed.policy.lastError = void 0;
          return;
        }
        draft.managed.payload = result.payload;
        draft.managed.settings.status = "ready";
        draft.managed.settings.lastFetchedAt = result.payload.fetchedAt;
        draft.managed.settings.lastError = void 0;
      });
      return result;
    } catch (error) {
      await this.commit((draft) => {
        if (draft.managed.policy.source === "policy-endpoint") {
          draft.managed.policy.status = "error";
          draft.managed.policy.lastError = error instanceof Error ? error.message : "Managed config failed to load.";
          if (draft.managed.policy.payload?.endpointUrl !== draft.managed.policy.endpointUrl) {
            draft.managed.policy.payload = void 0;
          }
          return;
        }
        draft.managed.settings.status = "error";
        draft.managed.settings.lastError = error instanceof Error ? error.message : "Managed config failed to load.";
        if (draft.managed.payload?.endpointUrl !== draft.managed.settings.endpointUrl) {
          draft.managed.payload = void 0;
        }
      });
      throw error;
    }
  }
  async loadBundledManagedSample(samplePath = "samples/company-policy.json") {
    const response = await fetch(chrome.runtime.getURL(samplePath), {
      cache: "no-store"
    });
    if (!response.ok) {
      throw new Error(`Bundled company sample failed to load with ${response.status}.`);
    }
    const json = await response.json();
    const result = validateManagedConfigDocumentFromExtension(json.config ?? json, samplePath);
    await this.commit((draft) => {
      draft.managed.payload = result.payload;
      draft.managed.settings.enabled = true;
      draft.managed.settings.status = "ready";
      draft.managed.settings.lastFetchedAt = result.payload.fetchedAt;
      draft.managed.settings.lastError = void 0;
    });
    return result;
  }
  async restoreGroup(snapshot) {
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
      draft.personal.preferences.lastActiveGroupId = snapshot.previousActiveGroupId && draft.personal.groups.some((group) => group.id === snapshot.previousActiveGroupId) ? snapshot.previousActiveGroupId : snapshot.group.id;
    });
  }
  search(query) {
    const state = this.getState();
    return searchCards(state, query, getAllGroups(state), getAllCards(state));
  }
  buildQuickAddPaletteAction(query) {
    try {
      const normalizedUrl = normalizeUrl(query);
      const duplicate = findDuplicateMatches(this.getState(), normalizedUrl)[0];
      return {
        id: `action-quick-add-${normalizedUrl}`,
        type: "action",
        title: `Add bookmark from ${compactUrlLabel(normalizedUrl)}`,
        subtitle: duplicate ? `A matching link already exists in ${duplicate.groupName || "your deck"}` : "Open the bookmark editor with this URL prefilled",
        priority: 126,
        actionId: "quick-add-url",
        actionValue: normalizedUrl
      };
    } catch {
      return void 0;
    }
  }
  buildOpenUrlPaletteAction(query) {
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
      return void 0;
    }
  }
  buildWebSearchPaletteActions(query) {
    const prefs = this.getState().personal.preferences;
    return listSearchEngineDefinitions(prefs.enabledSearchEngines).map((engine, index) => ({
      id: `action-search-web-${engine.id}-${query.toLowerCase()}`,
      type: "action",
      title: `Search ${engine.title}`,
      subtitle: engine.id === prefs.defaultSearchEngine ? `Default web search for "${query}"` : `Search the web with ${engine.title}`,
      priority: engine.id === prefs.defaultSearchEngine ? 120 : 96 - index,
      keywords: [engine.title, engine.host, "search", "web", query],
      actionId: "search-web",
      actionValue: engine.id
    }));
  }
  getPaletteItems(query) {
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
    const promotedItems = [openUrlAction, quickAddAction, ...webSearchActions].filter(Boolean);
    const seenIds = /* @__PURE__ */ new Set();
    return [...promotedItems, ...filteredItems].filter((item) => {
      if (seenIds.has(item.id)) {
        return false;
      }
      seenIds.add(item.id);
      return true;
    });
  }
  getDuplicates(url, excludeCardId) {
    return findDuplicateMatches(this.getState(), url, excludeCardId);
  }
};

// src/newtab/render.ts
function renderOnboardingIcon(name) {
  if (name === "structure") {
    return `
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <rect x="4" y="5" width="16" height="4" rx="2" fill="none" stroke="currentColor" stroke-width="1.8" />
        <rect x="4" y="10.5" width="7" height="8.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.8" />
        <rect x="13" y="10.5" width="7" height="8.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.8" />
      </svg>
    `;
  }
  if (name === "cards") {
    return `
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <rect x="6" y="5" width="11" height="14" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.8" />
        <path d="M9 9h5M9 12.5h5M9 16h3.5" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8" />
        <path d="M17.5 8.5h2.5v8" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8" />
      </svg>
    `;
  }
  if (name === "tune") {
    return `
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M6 6h12M6 12h12M6 18h12" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8" />
        <circle cx="10" cy="6" r="2.2" fill="currentColor" />
        <circle cx="15" cy="12" r="2.2" fill="currentColor" />
        <circle cx="8" cy="18" r="2.2" fill="currentColor" />
      </svg>
    `;
  }
  if (name === "tabs") {
    return `
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M4 8.5h16v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill="none" stroke="currentColor" stroke-width="1.8" />
        <path d="M4.5 8.5V7a2 2 0 0 1 2-2h4l1.6 2h5.4a2 2 0 0 1 2 2v-.5" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8" />
      </svg>
    `;
  }
  if (name === "import") {
    return `
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M12 5v9" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8" />
        <path d="M8.5 11.5 12 15l3.5-3.5" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" />
        <path d="M5 18.5h14" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8" />
      </svg>
    `;
  }
  if (name === "shortcuts") {
    return `
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <rect x="4" y="7" width="16" height="10" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.8" />
        <path d="M8 11.5h2M12 11.5h1.5M8 14.5h8" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8" />
      </svg>
    `;
  }
  return `
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M6.5 18.5V9.2L12 5.8l5.5 3.4v9.3" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" />
      <path d="M5.5 18.5h13M9.3 18.5v-4.1h5.4v4.1" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" />
    </svg>
  `;
}
function renderGroupEditorDialog(params) {
  const group = params.group;
  const initial = params.initial || {};
  const name = group?.name || initial.name || "";
  const accentColor = group?.accentColor || initial.accentColor || DEFAULT_ACCENT;
  const pinned = group?.pinned || initial.pinned || false;
  return `
    <form method="dialog" class="dialog-shell" id="group-editor-form">
      <header class="dialog-shell__header">
        <div>
          <p class="eyebrow">Group ${params.mode}</p>
          <h2>${params.mode === "create" ? "Create a new group" : "Edit group"}</h2>
          <p>Top tabs are optimized for quick switching and polished spacing, even with many groups.</p>
        </div>
        <button type="button" class="ghost-button" data-action="close-dialog">Close</button>
      </header>

      <div class="field-grid">
        <div class="field">
          <label for="group-name">Name</label>
          <input id="group-name" name="name" maxlength="44" required value="${escapeHtml(name)}" />
        </div>
        <div class="field">
          <label for="group-color">Accent color</label>
          <input id="group-color" name="accentColor" type="color" value="${escapeHtml(accentColor)}" />
        </div>
      </div>

      <label class="toggle-row">
        <input type="checkbox" name="pinned" ${pinned ? "checked" : ""} />
        Pin this group near the front of the tab rail
      </label>

      <footer class="dialog-shell__actions">
        ${params.mode === "edit" ? `<button type="button" class="ghost-button" data-action="delete-group" data-group-id="${group?.id || ""}">Delete group</button>` : ""}
        <button type="button" class="ghost-button" data-action="close-dialog">Cancel</button>
        <button type="submit" class="primary-button">${params.mode === "create" ? "Create group" : "Save group"}</button>
      </footer>
    </form>
  `;
}
function renderConfirmDialog(params) {
  const dataAttributes = Object.entries(params.data || {}).map(([key, value]) => `data-${key.replace(/[A-Z]/g, (match) => `-${match.toLowerCase()}`)}="${escapeHtml(value)}"`).join(" ");
  return `
    <div class="dialog-shell">
      <header class="dialog-shell__header">
        <div>
          <p class="eyebrow">Confirm action</p>
          <h2>${escapeHtml(params.title)}</h2>
          <p>${escapeHtml(params.body)}</p>
        </div>
      </header>
      <footer class="dialog-shell__actions">
        <button type="button" class="ghost-button" data-action="close-dialog">Cancel</button>
        <button
          type="button"
          class="${params.tone === "danger" ? "ghost-button" : "primary-button"}"
          data-action="${params.confirmAction}"
          ${dataAttributes}
        >
          ${escapeHtml(params.confirmLabel)}
        </button>
      </footer>
    </div>
  `;
}
function renderOnboardingDialog() {
  return `
    <div class="dialog-shell onboarding-shell">
      <header class="dialog-shell__header">
        <div>
          <p class="eyebrow">Welcome to DeckDuck</p>
          <h2>Set up your boards in a minute</h2>
          <p>Start personal by default, organize work into groups across the top, and only turn on Company mode if your organization gives you a rollout.</p>
        </div>
        <button type="button" class="ghost-button" data-action="close-dialog">Close</button>
      </header>

      <section class="onboarding-checklist" aria-label="Getting started checklist">
        <article class="onboarding-check" style="--onboarding-tone:#2f7cf6">
          <div class="onboarding-check__header">
            <span class="onboarding-icon" aria-hidden="true">${renderOnboardingIcon("structure")}</span>
            <strong>1. Create your board structure</strong>
          </div>
          <p>Use groups as top tabs for contexts like Daily, Delivery, Admin, or Clients.</p>
        </article>
        <article class="onboarding-check" style="--onboarding-tone:#0f9fa8">
          <div class="onboarding-check__header">
            <span class="onboarding-icon" aria-hidden="true">${renderOnboardingIcon("cards")}</span>
            <strong>2. Fill each group with cards</strong>
          </div>
          <p>Add bookmarks one by one or import a browser bookmark folder to get started quickly.</p>
        </article>
        <article class="onboarding-check" style="--onboarding-tone:#c08b2a">
          <div class="onboarding-check__header">
            <span class="onboarding-icon" aria-hidden="true">${renderOnboardingIcon("tune")}</span>
            <strong>3. Tune the layout to your style</strong>
          </div>
          <p>Choose card size, density, wallpaper, and accent once the board shape feels right.</p>
        </article>
      </section>

      <div class="onboarding-grid">
        <article class="onboarding-card" style="--onboarding-tone:#2f7cf6">
          <span class="onboarding-icon onboarding-icon--card" aria-hidden="true">${renderOnboardingIcon("tabs")}</span>
          <h3>Boards become top tabs</h3>
          <p>Your groups become the tabs across the launchpad. Pin the important ones and reorder them later in Settings.</p>
        </article>
        <article class="onboarding-card" style="--onboarding-tone:#0f9fa8">
          <span class="onboarding-icon onboarding-icon--card" aria-hidden="true">${renderOnboardingIcon("import")}</span>
          <h3>Import or quick-add cards</h3>
          <p>Use the quick-add tile for fresh links, or import a browser bookmark folder when you already have a starter set.</p>
        </article>
        <article class="onboarding-card" style="--onboarding-tone:#7c4dff">
          <span class="onboarding-icon onboarding-icon--card" aria-hidden="true">${renderOnboardingIcon("shortcuts")}</span>
          <h3>Search and shortcuts stay fast</h3>
          <p>Use <span class="mono">Ctrl/Cmd + K</span> for the command palette, <span class="mono">/</span> for search, and <span class="mono">Alt + Arrow</span> to cycle groups.</p>
        </article>
        <article class="onboarding-card" style="--onboarding-tone:#ec7a56">
          <span class="onboarding-icon onboarding-icon--card" aria-hidden="true">${renderOnboardingIcon("company")}</span>
          <h3>Company mode is optional</h3>
          <p>Most people never need it. Turn it on only when your organization gives you a DeckDuck setup URL or policy rollout.</p>
        </article>
      </div>

      <footer class="dialog-shell__actions">
        <button type="button" class="ghost-button" data-action="jump-section" data-section-id="data">Import bookmarks</button>
        <button type="button" class="ghost-button" data-action="new-group">Create first group</button>
        <button type="button" class="primary-button" data-action="complete-onboarding">Start using DeckDuck</button>
      </footer>
    </div>
  `;
}

// src/options/main.ts
function parseManagedAllowedOriginsInput(rawValue) {
  const entries = rawValue.split(/\r?\n|,/).map((entry) => entry.trim()).filter(Boolean);
  return normalizeManagedOriginAllowlist(entries);
}
var DeckDuckOptionsApp = class {
  service = new DeckDuckDataService();
  bookmarkFolders = [];
  statusMessage = "DeckDuck keeps personal data local. Company setup only appears when Company mode is on.";
  statusTone = "info";
  pendingProtectedAction;
  pendingRenderAnchor;
  lockedRenderAnchor;
  renderAnchorLockUntil = 0;
  draggingGroupId;
  nav = document.querySelector("#settings-nav");
  panels = document.querySelector("#settings-panels");
  status = document.querySelector("#settings-status");
  dialog = document.querySelector("#options-dialog");
  importFileInput = document.querySelector("#import-file-input");
  wallpaperFileInput = document.querySelector("#wallpaper-file-input");
  async init() {
    await this.service.init();
    this.service.subscribe(() => this.render());
    this.bindEvents();
    await this.loadBookmarkFolders();
    this.render();
  }
  get state() {
    return this.service.getState();
  }
  async loadBookmarkFolders() {
    this.bookmarkFolders = await listBookmarkFolders();
  }
  bindEvents() {
    document.addEventListener("click", (event) => void this.handleClick(event));
    document.addEventListener("change", (event) => void this.handleChange(event));
    document.addEventListener("input", (event) => void this.handleInput(event));
    document.addEventListener("submit", (event) => void this.handleSubmit(event));
    document.addEventListener("dragstart", (event) => this.handleDragStart(event));
    document.addEventListener("dragover", (event) => this.handleDragOver(event));
    document.addEventListener("drop", (event) => void this.handleDrop(event));
    document.addEventListener("dragend", () => this.clearGroupDragState());
  }
  setStatus(message, tone = "info") {
    this.statusMessage = message;
    this.statusTone = tone;
    this.renderStatus();
  }
  render() {
    const now = Date.now();
    const renderAnchor = this.pendingRenderAnchor || (this.lockedRenderAnchor && now < this.renderAnchorLockUntil ? this.lockedRenderAnchor : void 0) || this.captureRenderAnchor();
    this.pendingRenderAnchor = void 0;
    if (this.lockedRenderAnchor && now >= this.renderAnchorLockUntil) {
      this.lockedRenderAnchor = void 0;
    }
    this.applyTheme();
    this.renderStatus();
    this.renderNav();
    this.renderPanels();
    this.restoreRenderAnchor(renderAnchor);
  }
  captureRenderAnchor(preferredSection) {
    const openDetailIds = Array.from(document.querySelectorAll("details[id][open]")).map((detail) => detail.id);
    const focusedSection = document.activeElement?.closest(".settings-panel");
    const panels = Array.from(document.querySelectorAll(".settings-panel"));
    const visibleSection = preferredSection || focusedSection || panels.find((panel) => {
      const rect = panel.getBoundingClientRect();
      return rect.top <= 140 && rect.bottom >= 140;
    }) || panels.find((panel) => panel.getBoundingClientRect().top >= 0);
    return {
      sectionId: visibleSection?.id,
      sectionOffset: visibleSection ? visibleSection.getBoundingClientRect().top : 0,
      scrollY: window.scrollY,
      openDetailIds
    };
  }
  rememberRenderAnchorFromElement(element) {
    const panel = element?.closest(".settings-panel");
    if (!panel) {
      return;
    }
    const anchor = this.captureRenderAnchor(panel);
    this.pendingRenderAnchor = anchor;
    this.lockedRenderAnchor = anchor;
    this.renderAnchorLockUntil = Date.now() + 2500;
  }
  restoreRenderAnchor(anchor) {
    requestAnimationFrame(() => {
      for (const detailId of anchor.openDetailIds) {
        document.getElementById(detailId)?.setAttribute("open", "");
      }
      if (anchor.sectionId) {
        const section = document.getElementById(anchor.sectionId);
        if (section) {
          const nextTop = section.getBoundingClientRect().top + window.scrollY - anchor.sectionOffset;
          window.scrollTo({
            top: Math.max(0, nextTop),
            behavior: "auto"
          });
          return;
        }
      }
      window.scrollTo({
        top: anchor.scrollY,
        behavior: "auto"
      });
    });
  }
  applyTheme() {
    const themeMode = this.state.personal.preferences.themeMode;
    const resolvedTheme = themeMode === "system" ? window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light" : themeMode;
    const accentColor = normalizeHexColor(getEffectiveAccentColor(this.state) || DEFAULT_ACCENT);
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.style.setProperty("--accent", accentColor);
    document.documentElement.style.setProperty("--accent-ink", getAccentInk(accentColor));
  }
  renderStatus() {
    if (!this.status) {
      return;
    }
    const chip = document.createElement("div");
    chip.className = `settings-status__chip settings-status__chip--${this.statusTone}`;
    chip.textContent = this.statusMessage;
    this.status.replaceChildren(chip);
  }
  jumpToSection(sectionId) {
    const section = document.getElementById(sectionId);
    if (!section) {
      return;
    }
    history.replaceState(null, "", `#${sectionId}`);
    section.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }
  isLocalCompanyLockEnabled() {
    const lock = this.state.personal.security.companyModeLock;
    return isCompanyMode(this.state) && !isPolicyManaged(this.state) && lock.enabled && Boolean(lock.passcodeHash);
  }
  setDialogVariant(variant = "default") {
    if (!this.dialog) {
      return;
    }
    this.dialog.className = `deckduck-dialog${variant === "wide" ? " deckduck-dialog--wide" : variant === "compact" ? " deckduck-dialog--compact" : ""}`;
  }
  showOnboardingDialog() {
    if (!this.dialog) {
      return;
    }
    this.setDialogVariant("wide");
    replaceHtml(this.dialog, renderOnboardingDialog());
    this.dialog.showModal();
  }
  showCompanyLockDialog(mode) {
    if (!this.dialog) {
      return;
    }
    this.setDialogVariant();
    const hint = this.state.personal.security.companyModeLock.hint || "";
    const title = mode === "enable" ? "Lock company mode" : "Change company passcode";
    const body = mode === "enable" ? "Use a local admin passcode for pilot rollouts so people cannot switch back to Individual mode or change the company source accidentally." : "Update the local admin passcode that protects company mode changes on this browser.";
    replaceHtml(this.dialog, `
      <form id="company-lock-form" data-mode="${mode}">
        <div class="dialog-shell">
          <header class="dialog-shell__header">
            <div>
              <p class="eyebrow">Company mode lock</p>
              <h2>${escapeHtml(title)}</h2>
              <p>${escapeHtml(body)}</p>
            </div>
          </header>
          <div class="field-grid">
            ${mode === "change" ? `
                  <div class="field">
                    <label for="company-lock-current-passcode">Current passcode</label>
                    <input id="company-lock-current-passcode" name="currentPasscode" type="password" autocomplete="current-password" required />
                  </div>
                ` : ""}
            <div class="field">
              <label for="company-lock-passcode">${escapeHtml(mode === "enable" ? "Passcode" : "New passcode")}</label>
              <input id="company-lock-passcode" name="passcode" type="password" autocomplete="new-password" minlength="4" required />
            </div>
            <div class="field">
              <label for="company-lock-passcode-confirm">Confirm passcode</label>
              <input id="company-lock-passcode-confirm" name="confirmPasscode" type="password" autocomplete="new-password" minlength="4" required />
            </div>
            <div class="field field--wide">
              <label for="company-lock-hint">Hint (optional)</label>
              <input id="company-lock-hint" name="hint" type="text" maxlength="80" value="${escapeHtml(hint)}" placeholder="Shown only when someone tries to unlock company mode" />
            </div>
          </div>
          <footer class="dialog-shell__actions">
            <button type="button" class="ghost-button" data-action="close-dialog">Cancel</button>
            <button type="submit" class="primary-button">${escapeHtml(mode === "enable" ? "Turn on lock" : "Save passcode")}</button>
          </footer>
        </div>
      </form>
    `);
    this.dialog.showModal();
    this.dialog.querySelector(mode === "change" ? "#company-lock-current-passcode" : "#company-lock-passcode")?.focus();
  }
  requestCompanyUnlock(action, title, body) {
    if (!this.dialog) {
      return;
    }
    this.setDialogVariant("compact");
    const hint = this.state.personal.security.companyModeLock.hint;
    this.pendingProtectedAction = action;
    replaceHtml(this.dialog, `
      <form id="company-unlock-form">
        <div class="dialog-shell">
          <header class="dialog-shell__header">
            <div>
              <p class="eyebrow">Company mode lock</p>
              <h2>${escapeHtml(title)}</h2>
              <p>${escapeHtml(body)}</p>
            </div>
          </header>
          <div class="field-grid">
            <div class="field">
              <label for="company-unlock-passcode">Admin passcode</label>
              <input id="company-unlock-passcode" name="passcode" type="password" autocomplete="current-password" required />
            </div>
            ${hint ? `
                  <div class="field field--wide">
                    <label>Hint</label>
                    <div class="status-chip">${escapeHtml(hint)}</div>
                  </div>
                ` : ""}
          </div>
          <footer class="dialog-shell__actions">
            <button type="button" class="ghost-button" data-action="close-dialog">Cancel</button>
            <button type="submit" class="primary-button">Unlock</button>
          </footer>
        </div>
      </form>
    `);
    this.dialog.showModal();
    this.dialog.querySelector("#company-unlock-passcode")?.focus();
  }
  async executeProtectedAction(action) {
    switch (action.type) {
      case "switch-workspace-mode":
        await this.service.setPreferences({ workspaceMode: action.mode });
        this.setStatus("Individual mode enabled. Company setup is tucked away and only personal content is shown.", "success");
        return;
      case "save-managed-source":
        await this.service.updateManagedSettings(
          {
            endpointUrl: action.endpointUrl,
            allowedOrigins: action.allowedOrigins,
            enabled: true
          },
          {
            clearPayloadWhenDisabled: false
          }
        );
        await this.handleManagedRefresh();
        return;
      case "clear-managed-source":
        await this.service.updateManagedSettings({
          endpointUrl: "",
          allowedOrigins: [],
          enabled: false
        });
        this.setStatus("Company source cleared. DeckDuck is back to personal-only behavior until a new source is saved.", "warning");
        return;
      case "load-sample-company":
        try {
          const result = await this.service.loadBundledManagedSample();
          this.setStatus(
            `Loaded the sample company workspace. Previewing ${result.payload.groups.length} group(s) and ${result.payload.cards.length} card(s).`,
            "success"
          );
        } catch (error) {
          this.setStatus(error instanceof Error ? error.message : "Unable to load the sample company workspace.", "danger");
        }
        return;
      case "disable-company-lock":
        await this.service.clearCompanyModeLock();
        this.setStatus("Company mode lock turned off for this browser.", "warning");
        return;
      case "reset-defaults":
        await this.service.resetToDefaults();
        await this.loadBookmarkFolders();
        this.setStatus("DeckDuck returned to its default starter workspace.", "warning");
        return;
      case "import-backup":
        await this.service.importBackup(action.personalState, action.label);
        this.setStatus(`Imported backup from ${action.label}.`, "success");
        return;
    }
  }
  clearGroupDragState() {
    this.draggingGroupId = void 0;
    document.querySelectorAll(".settings-list__row--dragging, .settings-list__row--drop-target").forEach((element) => {
      element.classList.remove("settings-list__row--dragging", "settings-list__row--drop-target");
    });
  }
  getSettingsSections() {
    const sections = SETTINGS_SECTIONS.filter((section) => section.id !== "managed").map((section) => ({
      id: section.id,
      title: section.title
    }));
    if (isCompanyMode(this.state)) {
      const syncIndex = sections.findIndex((section) => section.id === "sync");
      sections.splice(syncIndex >= 0 ? syncIndex + 1 : sections.length - 1, 0, { id: "company", title: "Company" }, { id: "managed", title: "Company source" });
    }
    return sections;
  }
  renderNav() {
    if (!this.nav) {
      return;
    }
    replaceHtml(
      this.nav,
      this.getSettingsSections().map((section) => `<a href="#${section.id}" class="settings-nav__link">${escapeHtml(section.title)}</a>`).join("")
    );
  }
  renderPanels() {
    if (!this.panels) {
      return;
    }
    const state = this.state;
    const prefs = state.personal.preferences;
    const personalGroups = state.personal.groups;
    const companyMode = isCompanyMode(state);
    const policyManaged = isPolicyManaged(state);
    const policyForceCompanyMode = state.managed.policy.forceCompanyMode;
    const policySource = state.managed.policy.source;
    const managedPayload = companyMode ? getEffectiveManagedPayload(state) : void 0;
    const managedSettings = companyMode ? getEffectiveManagedSettings(state) : state.managed.settings;
    const allowedOriginsSummary = managedSettings.allowedOrigins.length ? managedSettings.allowedOrigins.join(", ") : "Internal/private host only";
    const managedContentVisible = shouldShowManagedContent(state);
    const companySourceConfigured = Boolean(managedSettings.endpointUrl || managedPayload);
    const canRefreshCompanySource = Boolean(managedSettings.endpointUrl);
    const bundledOrigin = new URL(chrome.runtime.getURL("")).origin;
    const usingBundledCompanySample = !policyManaged && Boolean(managedPayload) && managedPayload?.sourceOrigin === bundledOrigin && !managedSettings.endpointUrl;
    const managedTheme = managedPayload?.themeOverrides;
    const managedBranding = managedPayload?.branding;
    const effectiveAccent = getEffectiveAccentColor(state);
    const effectiveCardShape = getEffectiveCardShape(state);
    const effectiveCardSize = getEffectiveCardSize(state);
    const effectiveDensity = getEffectiveDensity(state);
    const effectiveWorkspaceMode = companyMode ? "company" : "individual";
    const managedAccentActive = managedContentVisible && Boolean(managedTheme?.accentColor);
    const managedCardShapeActive = managedContentVisible && Boolean(managedTheme?.cardShape);
    const managedCardSizeActive = managedContentVisible && Boolean(managedTheme?.cardSize);
    const managedDensityActive = managedContentVisible && Boolean(managedTheme?.density);
    const managedWallpaperActive = managedContentVisible && Boolean(managedPayload?.wallpaper?.imageUrl);
    const effectiveWallpaperFit = managedWallpaperActive ? managedPayload?.wallpaper?.fit || "cover" : prefs.wallpaper.fit;
    const effectiveWallpaperBlur = managedWallpaperActive ? managedPayload?.wallpaper?.blur ?? 8 : prefs.wallpaper.blur;
    const effectiveWallpaperDimness = managedWallpaperActive ? managedPayload?.wallpaper?.dimness ?? 18 : prefs.wallpaper.dimness;
    const effectiveWallpaperOverlay = managedWallpaperActive ? Math.round((managedPayload?.wallpaper?.overlayOpacity ?? 0.22) * 100) : Math.round(prefs.wallpaper.overlayOpacity * 100);
    const groupCounts = new Map(personalGroups.map((group) => [group.id, state.personal.cards.filter((card) => card.groupId === group.id).length]));
    const onboardingCompleted = state.personal.onboarding.completed;
    const companyModeLock = state.personal.security.companyModeLock;
    const localCompanyLockActive = companyModeLock.enabled && Boolean(companyModeLock.passcodeHash) && !policyManaged;
    const brandMonogram = getMonogram(managedBranding?.shortName || managedBranding?.companyName, "DD");
    const brandName = managedBranding?.companyName || "DeckDuck company brand";
    const brandSubtitle = managedBranding?.companyName ? `Shown as the main workspace title, with a smaller Powered by DeckDuck line beneath it.` : "Add an optional company name or logo in the managed JSON to brand the workspace header.";
    const companyStatusHeading = policyManaged ? policySource === "policy-config" ? "Organization content is managed by policy" : policySource === "policy-endpoint" ? managedPayload ? "Organization source is connected" : "Organization source is ready" : "Company mode is managed by policy" : usingBundledCompanySample ? "Sample company preview is active" : managedPayload ? "Company mode is active" : companySourceConfigured ? "Company mode is ready to connect" : "Company mode is waiting for a source";
    const companyStatusBody = policyManaged ? policySource === "policy-config" ? "DeckDuck is receiving approved company branding and read-only resources directly from browser policy. Personal groups remain local and editable." : policySource === "policy-endpoint" ? managedPayload ? "DeckDuck is using the policy-managed company endpoint to layer approved branding and read-only resources on top of the local personal workspace." : "Your organization has already supplied the company endpoint. Refresh below when you want DeckDuck to load the latest managed workspace." : "Your organization is locking DeckDuck into Company mode. Managed content will appear here when policy later supplies either a config payload or an approved company endpoint." : usingBundledCompanySample ? "DeckDuck is showing the bundled sample company workspace so you can preview the rollout experience without a live endpoint." : managedPayload ? "DeckDuck is layering approved company branding and read-only managed content on top of the local personal workspace." : companySourceConfigured ? "A company source is saved. Refresh it below when you want DeckDuck to load or update the company workspace." : "Add your organization's DeckDuck setup URL below when you want branding and managed groups to appear.";
    const companyConnectionLabel = policyManaged ? policySource === "policy-config" ? "Managed by policy" : policySource === "policy-endpoint" ? managedPayload ? "Connected" : "Policy endpoint ready" : "Policy lock only" : usingBundledCompanySample ? "Sample loaded" : managedPayload ? "Connected" : companySourceConfigured ? "Source saved" : "Not connected yet";
    const appearanceControls = companyMode ? "" : `
        <div class="field-grid">
          <div class="field">
            <label for="accent-color">Accent color</label>
            <div class="accent-control">
              <input id="accent-color" type="color" value="${escapeHtml(prefs.accentColor)}" />
              <span class="status-chip accent-preview">
                <span class="accent-preview__dot" style="background:${escapeHtml(prefs.accentColor)}"></span>
                ${escapeHtml(prefs.accentColor.toUpperCase())}
              </span>
            </div>
          </div>
          <div class="field field--wide">
            <label>Quick picks</label>
            <div class="accent-swatches">
              ${ACCENT_SWATCHES.map(
      (color) => `
                  <button
                    type="button"
                    class="accent-swatch ${prefs.accentColor === color ? "accent-swatch--active" : ""}"
                    data-action="set-accent-color"
                    data-accent-color="${color}"
                    aria-label="Use accent color ${color}"
                    title="${color.toUpperCase()}"
                    style="--swatch:${color}"
                  ></button>
                `
    ).join("")}
            </div>
            <p class="settings-panel__note">Applies to buttons, highlights, tabs, and the overall accent treatment.</p>
          </div>
        </div>
      `;
    const appearanceTitle = companyMode ? "Workspace mode, theme, and wallpaper" : "Workspace mode, theme, and accent";
    const appearanceNote = companyMode ? `<p class="settings-panel__note">${policyForceCompanyMode ? "Your organization is locking DeckDuck into Company mode. Theme and wallpaper controls stay here, while company delivery details live below." : policyManaged ? "Organization policy is available for Company mode. Theme and wallpaper controls stay here, while company delivery details live below." : "Company mode keeps theme and wallpaper controls here. Branding preview and the company source live in the sections below."}</p>` : `<p class="settings-panel__note">DeckDuck starts as a personal product. Company setup stays hidden unless you deliberately switch Workspace mode to Company.</p>`;
    const wallpaperControls = companyMode ? `
        <p class="settings-panel__note">
          ${managedWallpaperActive ? `Wallpaper is currently managed from ${escapeHtml(managedPayload?.sourceOrigin || "the approved company origin")}. Switch back to Individual mode when you want to edit your personal wallpaper settings directly.` : managedPayload?.wallpaper ? "No managed wallpaper is taking over right now, so your personal wallpaper settings still define the background." : "No managed wallpaper is loaded yet. If one is supplied later, it will override the personal image while Company mode is active."}
        </p>
      ` : `
        <div class="inline-row">
          <button type="button" class="primary-button" data-action="upload-wallpaper">Upload wallpaper</button>
          <button type="button" class="ghost-button" data-action="clear-wallpaper">Clear wallpaper</button>
          ${managedPayload?.wallpaper ? `<span class="status-chip">Managed wallpaper available from ${escapeHtml(managedPayload.sourceOrigin)}</span>` : ""}
        </div>
      `;
    const companyLayoutNote = companyMode ? `
        <p class="settings-panel__note">
          ${managedCardSizeActive || managedDensityActive ? "Company mode is applying managed layout overrides where they are provided." : "Company mode is on, but layout is still using your personal sizing preferences because no managed override is loaded yet."}
        </p>
      ` : "";
    const managedSectionIntro = companyMode ? `<p class="settings-panel__note">${policyManaged ? "This company source is being delivered by browser policy, so the controls below are read-only for end users." : "Most people only need this once. If your organization gave you a DeckDuck setup URL, save it here and DeckDuck can load the approved brand, groups, and optional layout overrides."}</p>` : "";
    const gettingStartedSection = `
      <section id="getting-started" class="settings-panel" data-section="getting-started">
        <div class="settings-panel__header">
          <div>
            <p class="eyebrow">Getting started</p>
            <h2>Learn the board workflow</h2>
          </div>
          <span class="status-chip ${onboardingCompleted ? "status-chip--accent" : ""}">
            ${escapeHtml(onboardingCompleted ? `Tutorial completed ${shortDate(state.personal.onboarding.completedAt)}` : "Tutorial still available")}
          </span>
        </div>
        <div class="status-box">
          <strong>${escapeHtml(
      companyMode ? "Company mode is active, but DeckDuck still behaves like personal boards first." : "DeckDuck starts in Individual mode so people can begin using it immediately."
    )}</strong>
          <p>${escapeHtml(
      companyMode ? "Managed groups can layer on top, but your own groups, cards, and layout preferences remain local to this browser." : "Create groups for contexts, add cards into each group, and tune the layout once the board shape feels right."
    )}</p>
        </div>
        <div class="getting-started-grid">
          <article class="settings-subpanel">
            <div class="settings-subpanel__header">
              <p class="eyebrow">Step 1</p>
              <h3>Create groups</h3>
              <p>Groups become the tabs across the top of the new tab page. Use them for contexts like Daily, Clients, Admin, or Reference.</p>
            </div>
            <button type="button" class="ghost-button" data-action="new-group">Create group</button>
          </article>
          <article class="settings-subpanel">
            <div class="settings-subpanel__header">
              <p class="eyebrow">Step 2</p>
              <h3>Add or import bookmarks</h3>
              <p>Use the quick-add tile for fresh links, or import a browser bookmark folder when you already have starter links.</p>
            </div>
            <button type="button" class="ghost-button" data-action="jump-section" data-section-id="data">Go to imports</button>
          </article>
          <article class="settings-subpanel">
            <div class="settings-subpanel__header">
              <p class="eyebrow">Step 3</p>
              <h3>Tune how the board feels</h3>
              <p>Card size, density, wallpaper, and accent all shape how calm or information-dense the board feels day to day.</p>
            </div>
            <button type="button" class="ghost-button" data-action="jump-section" data-section-id="layout">Open layout controls</button>
          </article>
          <article class="settings-subpanel">
            <div class="settings-subpanel__header">
              <p class="eyebrow">Step 4</p>
              <h3>Use company mode only when needed</h3>
              <p>${escapeHtml(
      companyMode ? "Your workspace can now show approved company groups, branding, and announcements without replacing your personal setup." : "Most personal users never need this. Turn it on only if your organization gives you a DeckDuck rollout or policy install."
    )}</p>
            </div>
            <button type="button" class="ghost-button" data-action="jump-section" data-section-id="${companyMode ? "company" : "appearance"}">
              ${escapeHtml(companyMode ? "Review company setup" : "See workspace mode")}
            </button>
          </article>
        </div>
        <div class="inline-row">
          <button type="button" class="primary-button" data-action="show-onboarding">Open tutorial</button>
          <button type="button" class="ghost-button" data-action="open-newtab">Open new tab</button>
          <button type="button" class="ghost-button" data-action="jump-section" data-section-id="groups">Manage group order</button>
        </div>
      </section>
    `;
    const companySection = companyMode ? `
        <section id="company" class="settings-panel" data-section="company">
          <div class="settings-panel__header">
            <div>
              <p class="eyebrow">Company</p>
              <h2>Company setup</h2>
            </div>
          </div>
          <div class="status-box">
            <strong>${escapeHtml(companyStatusHeading)}</strong>
            <p>${escapeHtml(companyStatusBody)}</p>
          </div>
          <div class="company-preview">
            <div class="company-preview__badge ${managedBranding?.logoUrl ? "company-preview__badge--image" : ""}">
              ${managedBranding?.logoUrl ? `<img src="${escapeHtml(managedBranding.logoUrl)}" alt="" />` : escapeHtml(brandMonogram)}
            </div>
            <div class="company-preview__body">
              <p class="eyebrow">Header preview</p>
              <h3>${escapeHtml(brandName)}</h3>
              <p>${escapeHtml(brandSubtitle)}</p>
            </div>
          </div>
          <div class="settings-summary-grid">
            <article class="settings-summary-card">
              <p class="eyebrow">Brand</p>
              <strong>${escapeHtml(managedBranding ? "Managed brand loaded" : "DeckDuck fallback")}</strong>
              <p>${escapeHtml(managedBranding ? brandName : "No company logo or name is loaded yet, so DeckDuck branding remains in place.")}</p>
            </article>
            <article class="settings-summary-card">
              <p class="eyebrow">Accent</p>
              <strong>${escapeHtml(managedAccentActive ? `Managed ${effectiveAccent.toUpperCase()}` : `Personal ${prefs.accentColor.toUpperCase()}`)}</strong>
              <p>${escapeHtml(managedAccentActive ? "The managed theme is supplying the live accent color." : "Accent is still coming from personal settings because no managed brand color is loaded.")}</p>
            </article>
            <article class="settings-summary-card">
              <p class="eyebrow">Connection</p>
              <strong>${escapeHtml(companyConnectionLabel)}</strong>
              <p>${escapeHtml(
      policyManaged ? policySource === "policy-config" ? "Managed groups and branding are coming from browser policy, so there is no URL for end users to edit here." : policySource === "policy-endpoint" ? managedPayload ? "Managed groups appear on the new-tab page as read-only company resources from the organization endpoint." : "The organization endpoint is present, but the managed payload has not been loaded yet." : "Browser policy is controlling Company mode, but no managed company payload has been delivered yet." : usingBundledCompanySample ? "The bundled sample company config is loaded locally so you can preview the managed workspace." : managedPayload ? "Managed groups appear on the new-tab page as read-only company resources." : companySourceConfigured ? "The source is saved, but the company payload has not been loaded yet." : "Company source controls stay below, ready for a setup URL when you need one."
    )}</p>
            </article>
          </div>
          <p class="settings-panel__note">
            ${policyManaged ? "Company mode never replaces personal data. It layers approved branding and managed resources on top while browser policy controls the company delivery details." : "Company mode never replaces personal data. It layers approved branding and managed resources on top, and the Company source section below is where admins or pilot users connect the rollout."}
          </p>
        </section>
      ` : "";
    replaceHtml(this.panels, `
      ${gettingStartedSection}

      <section id="appearance" class="settings-panel" data-section="appearance">
        <div class="settings-panel__header">
          <div>
            <p class="eyebrow">Appearance</p>
            <h2>${appearanceTitle}</h2>
          </div>
        </div>
        ${appearanceNote}
        <div class="settings-choice-grid settings-choice-grid--balanced">
          ${this.renderSegmentedPicker({
      label: "Theme",
      action: "set-theme-mode",
      currentValue: prefs.themeMode,
      note: "Match the browser or pin DeckDuck to one theme.",
      options: THEME_OPTIONS.map((option) => ({
        value: option,
        title: this.getThemeModeMeta(option).title,
        summary: this.getThemeModeMeta(option).summary
      }))
    })}
          ${this.renderSegmentedPicker({
      label: "Workspace mode",
      action: "set-workspace-mode",
      currentValue: effectiveWorkspaceMode,
      disabled: policyForceCompanyMode,
      note: policyForceCompanyMode ? "Your organization is locking DeckDuck into Company mode." : policyManaged ? "Organization policy is available. Switch to Company when you want the managed workspace to appear." : "Switch between a personal setup and company-managed branding.",
      options: WORKSPACE_MODE_OPTIONS.map((option) => ({
        value: option,
        title: this.getWorkspaceModeMeta(option).title,
        summary: this.getWorkspaceModeMeta(option).summary
      }))
    })}
          ${this.renderSegmentedPicker({
      label: "Wallpaper fit",
      action: "set-wallpaper-fit",
      currentValue: effectiveWallpaperFit,
      disabled: managedWallpaperActive,
      note: managedWallpaperActive ? "This is currently managed by company settings." : "Choose how uploaded wallpapers scale behind the interface.",
      options: WALLPAPER_FIT_OPTIONS.map((option) => ({
        value: option,
        title: this.getWallpaperFitMeta(option).title,
        summary: this.getWallpaperFitMeta(option).summary
      }))
    })}
        </div>
        <div class="field-grid field-grid--status">
          <div class="field">
            <label>Wallpaper source</label>
            <div class="status-chip ${managedWallpaperActive ? "status-chip--accent" : ""}">
              ${escapeHtml(managedWallpaperActive ? "Managed wallpaper" : describeWallpaper(prefs.wallpaper))}
            </div>
          </div>
        </div>
        ${appearanceControls}
        <div class="field-grid field-grid--sliders">
          <div class="field">
            <label for="wallpaper-blur">Background blur (${effectiveWallpaperBlur}px)</label>
            <input id="wallpaper-blur" type="range" min="0" max="24" value="${effectiveWallpaperBlur}" ${managedWallpaperActive ? "disabled" : ""} />
          </div>
          <div class="field">
            <label for="wallpaper-dimness">Dimness (${effectiveWallpaperDimness}%)</label>
            <input id="wallpaper-dimness" type="range" min="0" max="60" value="${effectiveWallpaperDimness}" ${managedWallpaperActive ? "disabled" : ""} />
          </div>
          <div class="field">
            <label for="wallpaper-overlay">Overlay (${effectiveWallpaperOverlay}%)</label>
            <input id="wallpaper-overlay" type="range" min="0" max="80" value="${effectiveWallpaperOverlay}" ${managedWallpaperActive ? "disabled" : ""} />
          </div>
        </div>
        ${wallpaperControls}
        <p class="settings-panel__note">Busy wallpapers automatically get extra veil strength and stronger panel backgrounds on the new-tab page so headings, tabs, and cards stay readable.</p>
      </section>

      <section id="layout" class="settings-panel" data-section="layout">
        <div class="settings-panel__header">
          <div>
            <p class="eyebrow">Layout</p>
            <h2>Card sizing and interaction density</h2>
          </div>
        </div>
        <p class="settings-panel__note">Tune the core card feel first, then use the supporting controls below to adjust how much context sits around the grid.</p>
        <div class="settings-layout-showcase">
          <div class="settings-layout-showcase__controls">
          ${this.renderSegmentedPicker({
      label: "Card size",
      action: "set-card-size",
      currentValue: effectiveCardSize,
      disabled: managedCardSizeActive,
      note: managedCardSizeActive ? "This is currently managed by company settings." : "Pick how wide and visually prominent each bookmark card should feel.",
      options: CARD_SIZE_OPTIONS.map((option) => ({
        value: option,
        title: this.getCardSizeMeta(option).title,
        summary: this.getCardSizeMeta(option).summary
      }))
    })}
          ${this.renderSegmentedPicker({
      label: "Thumbnail emphasis",
      action: "set-card-shape",
      currentValue: effectiveCardShape,
      disabled: managedCardShapeActive,
      note: managedCardShapeActive ? "This is currently managed by company settings." : "Choose how much thumbnail presence each bookmark card should carry, or turn it off for text-first cards.",
      options: CARD_SHAPE_OPTIONS.map((option) => ({
        value: option,
        title: this.getCardShapeMeta(option).title,
        summary: this.getCardShapeMeta(option).summary
      }))
    })}
          ${this.renderSegmentedPicker({
      label: "Layout density",
      action: "set-density",
      currentValue: effectiveDensity,
      disabled: managedDensityActive,
      note: managedDensityActive ? "This is currently managed by company settings." : "Controls how tightly cards and interface elements are spaced.",
      options: DENSITY_OPTIONS.map((option) => ({
        value: option,
        title: this.getDensityMeta(option).title,
        summary: this.getDensityMeta(option).summary
      }))
    })}
          </div>
          <div class="settings-layout-showcase__preview">
            ${this.renderLayoutPreview(
      effectiveCardShape,
      effectiveCardSize,
      effectiveDensity,
      prefs.maxCardsPerRow,
      prefs.showNotes,
      prefs.showUrls,
      managedCardShapeActive,
      managedCardSizeActive,
      managedDensityActive
    )}
          </div>
        </div>
        <div class="settings-choice-grid settings-choice-grid--balanced">
          ${this.renderSegmentedPicker({
      label: "Max cards per row",
      action: "set-max-cards-per-row",
      currentValue: prefs.maxCardsPerRow,
      note: "Leave this on Auto for a fluid grid, or cap wide screens so cards do not stretch too far.",
      options: CARD_ROW_LIMIT_OPTIONS.map((option) => ({
        value: option,
        title: this.getRowLimitMeta(option).title,
        summary: this.getRowLimitMeta(option).summary
      }))
    })}
          ${this.renderSegmentedPicker({
      label: "Sort mode",
      action: "set-smart-sort",
      currentValue: prefs.smartSort,
      note: "Keep a hand-ordered deck, or let usage push frequently opened items upward.",
      options: SORT_MODE_OPTIONS.map((option) => ({
        value: option,
        title: this.getSortModeMeta(option).title,
        summary: this.getSortModeMeta(option).summary
      }))
    })}
          ${this.renderSegmentedPicker({
      label: "Recent strip",
      action: "set-recent-strip-style",
      currentValue: prefs.recentStripStyle,
      note: "Choose whether recents feel rich, compact, or stay out of the way entirely.",
      options: RECENT_STRIP_STYLE_OPTIONS.map((option) => ({
        value: option,
        title: this.getRecentStripStyleMeta(option).title,
        summary: this.getRecentStripStyleMeta(option).summary
      }))
    })}
        </div>
        ${companyLayoutNote}
        <div class="toggle-stack">
          ${this.renderToggle("show-notes", "Show notes beneath card titles", prefs.showNotes)}
          ${this.renderToggle("show-urls", "Show host labels on cards", prefs.showUrls)}
          ${this.renderToggle("palette-tips", "Show command palette keyboard tips", prefs.commandPaletteTips)}
          ${this.renderToggle("focus-mode", "Enable focus mode immediately on the new-tab page", prefs.focusMode)}
        </div>
      </section>

      <section id="search" class="settings-panel" data-section="search">
        <div class="settings-panel__header">
          <div>
            <p class="eyebrow">Search</p>
            <h2>Blend deck search with web search</h2>
          </div>
        </div>
        <div class="settings-choice-grid settings-choice-grid--balanced">
          ${this.renderSegmentedPicker({
      label: "Default web engine",
      action: "set-default-search-engine",
      currentValue: prefs.defaultSearchEngine,
      note: "Press Enter in the top search bar to open this engine in a new tab while DeckDuck stays open.",
      options: SEARCH_ENGINE_OPTIONS.map((option) => ({
        value: option,
        title: this.getSearchEngineMeta(option).title,
        summary: this.getSearchEngineMeta(option).summary
      }))
    })}
          ${this.renderSearchEngineToggleGrid()}
        </div>
        <p class="settings-panel__note">DeckDuck still filters your groups, cards, notes, and tags live as you type. The web launcher row only appears when there is a query and at least one engine is enabled.</p>
      </section>

      <section id="groups" class="settings-panel" data-section="groups">
        <div class="settings-panel__header">
          <div>
            <p class="eyebrow">Groups</p>
            <h2>Manage personal tabs</h2>
          </div>
          <button type="button" class="primary-button" data-action="new-group">New group</button>
        </div>
        <p class="settings-panel__note">This order drives the group tabs on the new-tab page. Drag rows into place, or use the move buttons for precise nudges.</p>
        <div class="settings-list">
          ${personalGroups.map(
      (group, index) => `
                <article class="settings-list__row" data-group-id="${group.id}" draggable="true">
                  <div class="settings-list__body">
                    <h3>${escapeHtml(group.name)}</h3>
                    <p>Position ${index + 1} &middot; ${groupCounts.get(group.id) || 0} bookmark${groupCounts.get(group.id) === 1 ? "" : "s"} &middot; ${group.pinned ? "Pinned" : "Standard"}</p>
                  </div>
                  <div class="settings-list__actions">
                    <span class="settings-list__drag" aria-hidden="true" title="Drag to reorder">::</span>
                    <span class="status-chip" style="border-left:8px solid ${group.accentColor}">${escapeHtml(group.accentColor)}</span>
                    <button type="button" class="ghost-button" data-action="move-group-up" data-group-id="${group.id}" ${index === 0 ? "disabled" : ""}>Move up</button>
                    <button type="button" class="ghost-button" data-action="move-group-down" data-group-id="${group.id}" ${index === personalGroups.length - 1 ? "disabled" : ""}>Move down</button>
                    <button type="button" class="ghost-button" data-action="edit-group" data-group-id="${group.id}">Edit</button>
                  </div>
                </article>
              `
    ).join("")}
        </div>
      </section>

      <section id="data" class="settings-panel" data-section="data">
        <div class="settings-panel__header">
          <div>
            <p class="eyebrow">Data</p>
            <h2>Backups and imports</h2>
          </div>
        </div>
        <div class="settings-subgrid">
          <article class="settings-subpanel settings-subpanel--export">
            <div class="settings-subpanel__header">
              <p class="eyebrow">Export</p>
              <h3>Save a backup file</h3>
              <p>Create a portable JSON backup of your personal DeckDuck workspace and choose exactly where to save it.</p>
            </div>
            <button type="button" class="primary-button" data-action="export-json">Export backup</button>
            <div class="field-grid field-grid--tight">
              <div class="field">
                <label>Last export</label>
                <div class="status-chip">${escapeHtml(shortDate(state.personal.metadata.lastExportedAt))}</div>
              </div>
            </div>
          </article>

          <article class="settings-subpanel settings-subpanel--import">
            <div class="settings-subpanel__header">
              <p class="eyebrow">Import</p>
              <h3>Restore from backup</h3>
              <p>Bring back a previous DeckDuck backup file. This replaces your current personal groups, cards, and preferences.</p>
            </div>
            <button type="button" class="ghost-button" data-action="import-json">Import backup</button>
            <div class="field-grid field-grid--tight">
              <div class="field">
                <label>Last import</label>
                <div class="status-chip">${escapeHtml(shortDate(state.personal.metadata.lastImportedAt))}</div>
              </div>
              <div class="field">
                <label>Imported from</label>
                <div class="status-chip">${escapeHtml(state.personal.metadata.lastImportedFrom || "Never")}</div>
              </div>
            </div>
          </article>

          <article class="settings-subpanel">
            <div class="settings-subpanel__header">
              <p class="eyebrow">Browser Import</p>
              <h3>Bring in browser bookmarks</h3>
              <p>Pull an existing browser bookmark folder into one of your personal DeckDuck groups.</p>
            </div>
            <form id="bookmark-import-form" class="bookmark-import">
              <div class="field-grid">
                <div class="field">
                  <label for="bookmark-folder">Browser bookmark folder</label>
                  <select id="bookmark-folder" name="folderId">
                    ${this.bookmarkFolders.map(
      (folder) => `<option value="${folder.id}">${escapeHtml(folder.path)} (${folder.itemCount})</option>`
    ).join("")}
                  </select>
                </div>
                <div class="field">
                  <label for="bookmark-target">Import into</label>
                  <select id="bookmark-target" name="targetGroupId">
                    ${personalGroups.map((group) => `<option value="${group.id}">${escapeHtml(group.name)}</option>`).join("")}
                    <option value="__new__">Create a new group</option>
                  </select>
                </div>
                <div class="field">
                  <label for="bookmark-new-group">New group name</label>
                  <input id="bookmark-new-group" name="newGroupName" placeholder="Imported Bookmarks" />
                </div>
              </div>
              <button type="submit" class="primary-button">Import browser bookmarks</button>
            </form>
          </article>

          <article class="settings-subpanel settings-subpanel--danger">
            <div class="settings-subpanel__header">
              <p class="eyebrow">Reset</p>
              <h3>Start over</h3>
              <p>Reset DeckDuck to the starter workspace if you want to wipe the current personal setup and begin again.</p>
            </div>
            <button type="button" class="ghost-button" data-action="reset-defaults">Reset to defaults</button>
          </article>
        </div>
      </section>

      ${this.renderPersonalSyncSection()}

      ${companySection}

      ${companyMode ? `
      <section id="managed" class="settings-panel" data-section="managed">
        <div class="settings-panel__header">
          <div>
            <p class="eyebrow">Company source</p>
            <h2>Connect your organization</h2>
          </div>
        </div>
        ${managedSectionIntro}
        ${policyManaged ? `
              <div class="status-box">
                <strong>${escapeHtml(
      policySource === "policy-config" ? "Managed directly by your organization" : policySource === "policy-endpoint" ? managedPayload ? "Organization endpoint connected" : "Organization endpoint configured" : "Company mode is locked by policy"
    )}</strong>
                <p>${escapeHtml(
      policySource === "policy-config" ? "DeckDuck is reading company branding and managed groups directly from browser policy. End users do not need to paste a setup URL." : policySource === "policy-endpoint" ? managedPayload ? "DeckDuck is using the organization-managed endpoint supplied by browser policy. Refresh is available, but the URL itself is read-only." : "Your organization has supplied the company endpoint through browser policy. Refresh it when you want to pull the latest company workspace." : "DeckDuck is being held in Company mode by browser policy, but no company config payload or endpoint is present yet."
    )}</p>
              </div>
              <div class="field-grid">
                <div class="field">
                  <label>Delivery</label>
                  <div class="status-chip">${escapeHtml(
      policySource === "policy-config" ? "Inline policy config" : policySource === "policy-endpoint" ? "Policy-managed endpoint" : "Policy-managed mode"
    )}</div>
                </div>
                <div class="field field--wide">
                  <label>Organization source</label>
                  <div class="status-chip">${escapeHtml(managedSettings.endpointUrl || "Provided directly by browser policy")}</div>
                </div>
                <div class="field field--wide">
                  <label>Approved origins</label>
                  <div class="status-chip">${escapeHtml(allowedOriginsSummary)}</div>
                </div>
                <div class="field">
                  <label>Status</label>
                  <div class="status-chip status-chip--${managedSettings.status === "error" ? "danger" : "accent"}">
                    ${escapeHtml(managedSettings.status)}
                  </div>
                </div>
              </div>
              <div class="inline-row">
                <button type="button" class="ghost-button" data-action="refresh-managed" ${canRefreshCompanySource ? "" : "disabled"}>Refresh now</button>
              </div>
            ` : `
              <form id="managed-settings-form" class="managed-form">
                <div class="status-box">
                  <strong>${escapeHtml(
      usingBundledCompanySample ? "Sample company loaded" : managedPayload ? "Connected to a company source" : companySourceConfigured ? "Company source saved" : "No company source saved yet"
    )}</strong>
                  <p>${escapeHtml(
      usingBundledCompanySample ? "DeckDuck is using the bundled sample company config for testing. Save a real organization URL when you are ready to connect a live rollout." : managedPayload ? "DeckDuck is using the saved source to show managed groups and branding in Company mode." : companySourceConfigured ? "The source is saved. Use Refresh now to pull the latest company workspace." : "Only add a source here if your organization gave you a DeckDuck setup URL, or load the sample company below to test the managed experience."
    )}</p>
                </div>
                <div class="field">
                  <label for="managed-endpoint">Organization setup URL</label>
                  <input
                    id="managed-endpoint"
                    name="endpointUrl"
                    type="url"
                    value="${escapeHtml(state.managed.settings.endpointUrl)}"
                    placeholder="https://internal.company.local/deckduck/config.json"
                  />
                </div>
                <div class="field field--wide">
                  <label for="managed-allowed-origins">Approved origins</label>
                  <textarea
                    id="managed-allowed-origins"
                    name="allowedOrigins"
                    rows="3"
                    placeholder="https://internal.company.local"
                  >${escapeHtml(state.managed.settings.allowedOrigins.join("\n"))}</textarea>
                  <p class="settings-panel__note">Enter one HTTPS origin per line. Leave this blank only for private or internal hosts such as .local names, single-label intranet names, or RFC1918 IPs.</p>
                </div>
                <div class="inline-row">
                  <button type="submit" class="primary-button">Save company source</button>
                  <button type="button" class="ghost-button" data-action="refresh-managed" ${canRefreshCompanySource ? "" : "disabled"}>Refresh now</button>
                  <button type="button" class="ghost-button" data-action="load-sample-company">Load sample company</button>
                  ${companySourceConfigured ? `<button type="button" class="ghost-button" data-action="clear-managed-source">Clear source</button>` : ""}
                  <span class="status-chip status-chip--${managedSettings.status === "error" ? "danger" : "accent"}">
                    Status: ${escapeHtml(managedSettings.status)}
                  </span>
                </div>
              </form>
            `}
        <div class="field-grid">
          <div class="field">
            <label>Last fetch</label>
            <div class="status-chip">${escapeHtml(shortDate(managedSettings.lastFetchedAt))}</div>
          </div>
          <div class="field">
            <label>Error</label>
            <div class="status-chip ${managedSettings.lastError ? "status-chip--danger" : ""}">
              ${escapeHtml(managedSettings.lastError || "None")}
            </div>
          </div>
          <div class="field">
            <label>Loaded content</label>
            <div class="status-chip">
              ${managedPayload ? `${managedPayload.groups.length} group(s), ${managedPayload.cards.length} card(s)` : "No managed payload loaded"}
            </div>
          </div>
        </div>
        <p class="settings-panel__note">
          ${policyManaged ? "This company source is centrally managed. End users do not need to paste or edit a company URL here." : "This URL should use HTTPS and come from your organization. In Individual mode this section disappears and no company content is shown."}
        </p>
      </section>
      ` : ""}

      <section id="security" class="settings-panel" data-section="security">
        <div class="settings-panel__header">
          <div>
            <p class="eyebrow">Security</p>
            <h2>Local-first guarantees and admin guardrails</h2>
          </div>
        </div>
        <div class="settings-subgrid">
          <article class="settings-subpanel">
            <div class="settings-subpanel__header">
              <p class="eyebrow">Local-first</p>
              <h3>Your personal workspace stays here</h3>
              <p>Personal DeckDuck data stays in <span class="mono">chrome.storage.local</span> and is never sent to a server by this extension.</p>
            </div>
            <div class="settings-copy">
              <p>Allowed network behavior is limited to websites you open, browser-native favicon retrieval, and optional managed JSON plus managed media hosted on the approved internal origin.</p>
              <p>Browser-managed policy delivery can also provide company config without a network fetch.</p>
              <p>Personal sync is opt-in and manual. When enabled, DeckDuck only talks to Microsoft sign-in and Graph endpoints during explicit OneDrive actions that you trigger.</p>
            </div>
          </article>
          <article class="settings-subpanel settings-subpanel--security">
            <div class="settings-subpanel__header">
              <p class="eyebrow">Company mode lock</p>
              <h3>Protect pilot company setups</h3>
              <p>${policyManaged ? "Browser policy is already stronger than a local passcode, so end users do not need an extra company-mode lock here." : companyMode ? "Use a local admin passcode if you do not want people switching back to Individual mode or changing the company source casually." : "Switch to Company mode first if you want to add a local admin passcode for pilot setups."}</p>
            </div>
            <div class="field-grid field-grid--tight">
              <div class="field">
                <label>Status</label>
                <div class="status-chip ${localCompanyLockActive ? "status-chip--accent" : ""}">
                  ${escapeHtml(
      policyManaged ? "Policy managed" : localCompanyLockActive ? "Local lock on" : "No local lock"
    )}
                </div>
              </div>
              <div class="field">
                <label>Hint</label>
                <div class="status-chip">${escapeHtml(companyModeLock.hint || "None")}</div>
              </div>
            </div>
            <div class="inline-row">
              ${policyManaged ? `<span class="status-chip">Policy already controls company mode</span>` : companyMode ? localCompanyLockActive ? `
                        <button type="button" class="ghost-button" data-action="change-company-lock">Change passcode</button>
                        <button type="button" class="ghost-button" data-action="disable-company-lock">Turn off lock</button>
                      ` : `<button type="button" class="primary-button" data-action="enable-company-lock">Turn on lock</button>` : `<button type="button" class="ghost-button" data-action="jump-section" data-section-id="appearance">Enable Company mode first</button>`}
            </div>
          </article>
        </div>
      </section>
    `);
  }
  renderToggle(id, label, checked) {
    return `
      <label class="settings-toggle" for="${id}">
        <span>${escapeHtml(label)}</span>
        <input id="${id}" type="checkbox" ${checked ? "checked" : ""} />
      </label>
    `;
  }
  async moveGroup(groupId, direction) {
    const groups = [...this.state.personal.groups];
    const currentIndex = groups.findIndex((group2) => group2.id === groupId);
    if (currentIndex < 0) {
      return;
    }
    const nextIndex = currentIndex + direction;
    if (nextIndex < 0 || nextIndex >= groups.length) {
      return;
    }
    const [group] = groups.splice(currentIndex, 1);
    groups.splice(nextIndex, 0, group);
    await this.service.reorderGroups(groups.map((item) => item.id));
    this.setStatus(
      direction < 0 ? `${group.name} moved earlier in the tab order.` : `${group.name} moved later in the tab order.`,
      "success"
    );
  }
  renderSegmentedPicker(params) {
    return `
      <section class="segmented-picker ${params.disabled ? "segmented-picker--disabled" : ""}">
        <div class="segmented-picker__header">
          <p class="segmented-picker__label">${escapeHtml(params.label)}</p>
          ${params.note ? `<p>${escapeHtml(params.note)}</p>` : ""}
        </div>
        <div class="segmented-picker__options" role="group" aria-label="${escapeHtml(params.label)}">
          ${params.options.map(
      (option) => `
                <button
                  type="button"
                  class="segmented-picker__option ${option.value === params.currentValue ? "segmented-picker__option--active" : ""}"
                  data-action="${params.action}"
                  data-value="${escapeHtml(option.value)}"
                  aria-pressed="${option.value === params.currentValue}"
                  ${params.disabled ? "disabled" : ""}
                >
                  <strong>
                    ${escapeHtml(option.title)}
                    ${option.badge ? `<span class="segmented-picker__badge">${escapeHtml(option.badge)}</span>` : ""}
                    ${option.value === params.currentValue ? `<span class="segmented-picker__current">Current</span>` : ""}
                  </strong>
                  <span>${escapeHtml(option.summary)}</span>
                </button>
              `
    ).join("")}
        </div>
      </section>
    `;
  }
  getThemeModeMeta(mode) {
    switch (mode) {
      case "light":
        return {
          title: "Light",
          summary: "Uses the brighter DeckDuck surface treatment all the time."
        };
      case "dark":
        return {
          title: "Dark",
          summary: "Locks DeckDuck into the darker, lower-glare theme."
        };
      default:
        return {
          title: "System",
          summary: "Matches the browser or operating system color preference."
        };
    }
  }
  getWorkspaceModeMeta(mode) {
    switch (mode) {
      case "company":
        return {
          title: "Company",
          summary: "Uses managed branding and optional read-only company content when available."
        };
      default:
        return {
          title: "Individual",
          summary: "Keeps the workspace fully personal and locally styled."
        };
    }
  }
  getSearchEngineMeta(engineId) {
    const engine = getSearchEngineDefinition(engineId);
    return {
      title: engine.title,
      summary: engine.summary
    };
  }
  getSyncStatusMeta(status) {
    switch (status) {
      case "not-configured":
        return {
          label: "Setup needed",
          summary: "This build does not have a ready OneDrive app setup yet. Use the advanced override, or add the bundled DeckDuck app ID before sign-in.",
          chipClass: ""
        };
      case "signed-out":
        return {
          label: "Signed out",
          summary: "OneDrive is configured, but no Microsoft account is connected on this browser yet.",
          chipClass: ""
        };
      case "connecting":
        return {
          label: "Signing in",
          summary: "DeckDuck is waiting for Microsoft sign-in to finish.",
          chipClass: "status-chip--accent"
        };
      case "ready":
        return {
          label: "Ready",
          summary: "OneDrive is connected. Sync stays manual, so nothing uploads unless you ask.",
          chipClass: "status-chip--accent"
        };
      case "syncing":
        return {
          label: "Syncing",
          summary: "DeckDuck is comparing or transferring your personal snapshot with OneDrive.",
          chipClass: "status-chip--accent"
        };
      case "conflict":
        return {
          label: "Conflict",
          summary: "Local and cloud data both changed. Choose whether to keep local, use cloud, or save a backup first.",
          chipClass: "status-chip--warning"
        };
      case "error":
        return {
          label: "Needs attention",
          summary: "The last OneDrive action failed. Review the message below, then try again when you are ready.",
          chipClass: "status-chip--danger"
        };
      default:
        return {
          label: "Off",
          summary: "Personal sync is off. DeckDuck stays local-first until you turn sync on or export a backup manually.",
          chipClass: ""
        };
    }
  }
  getSyncDirectionLabel(direction) {
    switch (direction) {
      case "push":
        return "Uploaded";
      case "pull":
        return "Pulled";
      case "sync":
        return "Checked";
      default:
        return "None yet";
    }
  }
  renderPersonalSyncSection() {
    const sync = this.state.sync;
    const providerValue = sync.enabled && sync.provider === "onedrive" ? "onedrive" : "none";
    const onedriveConfig = getResolvedOneDriveConfig(sync);
    const builtInOneDriveReady = hasBuiltInOneDriveClientId();
    const showAdvancedOneDriveOverride = shouldExposeAdvancedOneDriveOverride();
    const usingBuiltInConfig = onedriveConfig.source === "built-in";
    const usingCustomConfig = onedriveConfig.source === "custom";
    const syncBusy = sync.status === "syncing" || sync.status === "connecting";
    const syncConnected = Boolean(sync.onedrive.refreshToken);
    const syncConfigured = Boolean(onedriveConfig.clientId);
    const statusMeta = this.getSyncStatusMeta(sync.status);
    const redirectUrl = this.service.getPersonalSyncRedirectUrl("onedrive");
    const remoteFileLabel = sync.onedrive.remoteFileName || "deckduck-personal.json";
    const setupToneTitle = usingCustomConfig ? "Connected with a local override" : usingBuiltInConfig ? "OneDrive preview is ready" : "OneDrive sign-in needs configuration";
    const setupToneSummary = usingCustomConfig ? "This browser is using a locally saved Microsoft app ID. Personal sync still writes only to your private OneDrive app folder." : usingBuiltInConfig ? "Connect your Microsoft account when you want a manual personal backup. This preview stays manual and writes only to DeckDuck's private app folder in OneDrive." : "Add a built-in DeckDuck Microsoft app ID, or use a local override in a development build.";
    const statusDetail = sync.lastError || (providerValue === "none" ? "Personal sync is optional and off by default." : providerValue === "onedrive" && !syncConfigured ? showAdvancedOneDriveOverride ? "This build still needs a DeckDuck Microsoft app ID. A local override is available if you want to use your own app registration." : "This build still needs a bundled DeckDuck Microsoft app ID before users can connect OneDrive." : providerValue === "onedrive" && !syncConnected ? "The preview is configured. Sign in when you want to start using manual sync." : statusMeta.summary);
    return `
      <section id="sync" class="settings-panel" data-section="sync">
        <div class="settings-panel__header">
          <div class="settings-panel__title-block">
            <p class="eyebrow">Personal sync</p>
            <div class="settings-panel__title-row">
              <h2>Optional cloud backup for your personal deck</h2>
              <span class="status-chip status-chip--accent settings-preview-chip">Preview</span>
            </div>
          </div>
        </div>
        <p class="settings-panel__note">This lane is for your own editable DeckDuck workspace. Company source content stays separate, read-only, and never syncs through OneDrive.</p>
        <div class="settings-subgrid">
          <article class="settings-subpanel">
            ${this.renderSegmentedPicker({
      label: "Provider",
      action: "set-sync-provider",
      currentValue: providerValue,
      note: "Keep sync off by default, or connect OneDrive when you want an explicit personal backup and roamable deck.",
      options: [
        {
          value: "none",
          title: "Off",
          summary: "Keep personal data only on this browser until you export a backup manually."
        },
        {
          value: "onedrive",
          title: "OneDrive",
          summary: "Preview: connect a Microsoft account and manually sync your personal deck through a private app folder.",
          badge: "Preview"
        }
      ]
    })}
            <div class="status-box">
              <strong>${escapeHtml(statusMeta.label)}</strong>
              <p>${escapeHtml(statusDetail)}</p>
            </div>
            <div class="field-grid field-grid--tight">
              <div class="field">
                <label>Status</label>
                <div class="status-chip ${statusMeta.chipClass}">${escapeHtml(statusMeta.label)}</div>
              </div>
              <div class="field">
                <label>Signed in as</label>
                <div class="status-chip">${escapeHtml(sync.onedrive.accountLabel || sync.onedrive.accountEmail || "Not connected")}</div>
              </div>
              <div class="field">
                <label>Last sync</label>
                <div class="status-chip">${escapeHtml(shortDate(sync.lastSyncedAt))}</div>
              </div>
              <div class="field">
                <label>Last sync action</label>
                <div class="status-chip">${escapeHtml(this.getSyncDirectionLabel(sync.lastSyncDirection))}</div>
              </div>
              <div class="field">
                <label>Cloud file</label>
                <div class="status-chip">${escapeHtml(sync.onedrive.remoteFileId ? remoteFileLabel : "Not created yet")}</div>
              </div>
              <div class="field">
                <label>Conflict detected</label>
                <div class="status-chip ${sync.conflict ? "status-chip--warning" : ""}">${escapeHtml(sync.conflict ? shortDate(sync.conflict.detectedAt) : "None")}</div>
              </div>
            </div>
          </article>

          <article class="settings-subpanel">
            <div class="settings-subpanel__header">
              <p class="eyebrow">OneDrive setup</p>
              <div class="settings-subpanel__title-row">
                <h3>Connect OneDrive</h3>
                <span class="status-chip status-chip--accent settings-preview-chip">Preview</span>
              </div>
              <p>${escapeHtml(
      showAdvancedOneDriveOverride ? "Connect your Microsoft account below. OneDrive sync is an early preview, and advanced app details stay tucked away unless you intentionally expose them for testing or custom enterprise wiring." : "Connect your Microsoft account below. OneDrive sync is an early preview that stays manual, local-first, and limited to DeckDuck's private app folder."
    )}</p>
            </div>
            <div class="status-box">
              <strong>${escapeHtml(setupToneTitle)}</strong>
              <p>${escapeHtml(setupToneSummary)}</p>
            </div>
            <div class="inline-row sync-actions">
              <button
                type="button"
                class="primary-button"
                data-action="connect-onedrive-sync"
                ${providerValue !== "onedrive" || !syncConfigured || syncBusy ? "disabled" : ""}
              >
                ${escapeHtml(syncConnected ? "Reconnect Microsoft account" : "Connect OneDrive")}
              </button>
              ${syncConnected ? `<button type="button" class="ghost-button" data-action="sync-signout" ${syncBusy ? "disabled" : ""}>Sign out</button>` : ""}
              ${sync.onedrive.remoteFileWebUrl ? `<a class="ghost-button sync-link-button" href="${escapeHtml(sync.onedrive.remoteFileWebUrl)}" target="_blank" rel="noreferrer">Open cloud file</a>` : ""}
            </div>
            ${showAdvancedOneDriveOverride ? `
                  <details id="sync-advanced-details" class="sync-advanced">
                    <summary>${escapeHtml(usingCustomConfig ? "Advanced app override (active on this browser)" : builtInOneDriveReady ? "Advanced app override" : "Advanced OneDrive setup")}</summary>
                    <form id="personal-sync-form" class="managed-form">
                      <div class="field-grid">
                        <div class="field">
                          <label for="personal-sync-client-id">Override client ID</label>
                          <input
                            id="personal-sync-client-id"
                            name="clientId"
                            type="text"
                            value="${escapeHtml(sync.onedrive.clientId)}"
                            placeholder="00000000-0000-0000-0000-000000000000"
                            autocomplete="off"
                          />
                        </div>
                        <div class="field">
                          <label for="personal-sync-tenant">Tenant</label>
                          <input
                            id="personal-sync-tenant"
                            name="tenant"
                            type="text"
                            value="${escapeHtml(sync.onedrive.tenant || "common")}"
                            placeholder="common"
                            autocomplete="off"
                          />
                        </div>
                        <div class="field field--wide">
                          <label for="personal-sync-redirect">Redirect URI</label>
                          <div class="sync-redirect">
                            <input id="personal-sync-redirect" class="mono" type="text" readonly value="${escapeHtml(redirectUrl)}" />
                            <button type="button" class="ghost-button" data-action="copy-sync-redirect">Copy</button>
                          </div>
                          <p class="settings-panel__note">Use this only if you want to test with your own Microsoft app registration. Leave override client ID empty to fall back to the bundled DeckDuck app when this build has one.</p>
                        </div>
                      </div>
                      <div class="inline-row sync-actions">
                        <button type="submit" class="ghost-button">Save override</button>
                        <button type="button" class="ghost-button" data-action="clear-sync-override" ${usingCustomConfig ? "" : "disabled"}>Use DeckDuck default</button>
                        <span class="status-chip ${usingCustomConfig ? "status-chip--accent" : ""}">${escapeHtml(usingCustomConfig ? "Local test app active" : usingBuiltInConfig ? "Using DeckDuck default" : "No app configured yet")}</span>
                      </div>
                    </form>
                  </details>
                ` : ""}
          </article>
        </div>

        <div class="settings-subgrid">
          <article class="settings-subpanel settings-subpanel--export">
            <div class="settings-subpanel__header">
              <p class="eyebrow">Manual actions</p>
              <h3>Sync only when you choose to</h3>
              <p>Nothing syncs in the background. Use these actions explicitly when you want to compare, upload, or pull your personal DeckDuck workspace.</p>
            </div>
            <div class="inline-row sync-actions">
              <button type="button" class="primary-button" data-action="sync-now" ${!syncConnected || syncBusy ? "disabled" : ""}>Sync now</button>
              <button type="button" class="ghost-button" data-action="sync-pull" ${!syncConnected || syncBusy ? "disabled" : ""}>Pull latest</button>
              <button type="button" class="ghost-button" data-action="sync-push" ${!syncConnected || syncBusy ? "disabled" : ""}>Push local</button>
              <button type="button" class="ghost-button" data-action="sync-save-local-backup" ${syncBusy ? "disabled" : ""}>Save local backup</button>
            </div>
            <div class="field-grid field-grid--tight field-grid--sync-contract">
              <div class="field">
                <label>Provider</label>
                <div class="status-chip">${escapeHtml(providerValue === "onedrive" ? "OneDrive" : "Off")}</div>
              </div>
              <div class="field">
                <label>Storage</label>
                <div class="status-chip status-chip--wrap">Private OneDrive app folder</div>
              </div>
              <div class="field">
                <label>Personal data synced</label>
                <div class="status-chip status-chip--wrap">Groups, cards, notes, order, preferences</div>
              </div>
              <div class="field">
                <label>Not synced</label>
                <div class="status-chip status-chip--wrap">Managed content, recent history, device state</div>
              </div>
            </div>
            ${sync.onedrive.remoteFileWebUrl ? `<p class="settings-panel__note">Latest remote file: <a class="mono" href="${escapeHtml(sync.onedrive.remoteFileWebUrl)}" target="_blank" rel="noreferrer">${escapeHtml(remoteFileLabel)}</a></p>` : `<p class="settings-panel__note">The first successful push creates <span class="mono">${escapeHtml(remoteFileLabel)}</span> in your OneDrive app folder.</p>`}
          </article>

          ${sync.conflict ? `
                <article class="settings-subpanel sync-conflict-card">
                  <div class="settings-subpanel__header">
                    <p class="eyebrow">Conflict</p>
                    <h3>Choose how to resolve local vs cloud changes</h3>
                    <p>Both local and cloud snapshots changed since the last agreed sync point. DeckDuck will not merge silently.</p>
                  </div>
                  <div class="field-grid field-grid--tight">
                    <div class="field">
                      <label>Detected</label>
                      <div class="status-chip status-chip--warning">${escapeHtml(shortDate(sync.conflict.detectedAt))}</div>
                    </div>
                    <div class="field">
                      <label>Remote updated</label>
                      <div class="status-chip">${escapeHtml(shortDate(sync.conflict.remoteUpdatedAt))}</div>
                    </div>
                  </div>
                  <div class="inline-row sync-actions">
                    <button type="button" class="primary-button" data-action="sync-keep-local" ${syncBusy ? "disabled" : ""}>Keep local</button>
                    <button type="button" class="ghost-button" data-action="sync-use-cloud" ${syncBusy ? "disabled" : ""}>Use cloud</button>
                    <button type="button" class="ghost-button" data-action="sync-save-local-backup" ${syncBusy ? "disabled" : ""}>Save local copy as backup</button>
                  </div>
                </article>
              ` : `
                <article class="settings-subpanel">
                  <div class="settings-subpanel__header">
                    <p class="eyebrow">Scope</p>
                    <h3>What personal sync covers</h3>
                    <p>v1 keeps the sync contract small and predictable so local-first trust stays intact.</p>
                  </div>
                  <div class="settings-copy">
                    <p>Included: personal groups, cards, notes, tags, pin state, order, default open mode, wallpaper, and personal preferences.</p>
                    <p>Excluded: company source content, policy state, recent usage history, company lock state, and device-local UI details like your last active tab.</p>
                    <p>Large thumbnails and wallpapers are synced inside the same JSON snapshot in v1, so very media-heavy decks can produce bigger uploads.</p>
                  </div>
                </article>
              `}
        </div>
      </section>
    `;
  }
  getWallpaperFitMeta(fit) {
    switch (fit) {
      case "contain":
        return {
          title: "Contain",
          summary: "Shows the whole image and preserves its proportions."
        };
      case "fill":
        return {
          title: "Fill",
          summary: "Stretches the image to cover the background area."
        };
      default:
        return {
          title: "Cover",
          summary: "Fills the canvas while keeping the image proportions intact."
        };
    }
  }
  getCardShapeMeta(shape) {
    switch (shape) {
      case "off":
        return {
          title: "Off",
          summary: "Removes the image band for a clean, text-first bookmark grid.",
          emphasisLabel: "Text-first",
          emphasisSummary: "No thumbnail band. The title, tag, and host become the main visual anchors."
        };
      case "compact":
        return {
          title: "Compact",
          summary: "Keeps thumbnails present, but shallow and space-efficient.",
          emphasisLabel: "Shallow",
          emphasisSummary: "Keeps a slim thumbnail band so more cards fit on screen without losing imagery."
        };
      case "rich":
        return {
          title: "Rich",
          summary: "Gives preview images more visual weight for a more editorial look.",
          emphasisLabel: "Tall",
          emphasisSummary: "Uses a taller thumbnail band so preview imagery carries more of the card."
        };
      default:
        return {
          title: "Balanced",
          summary: "Keeps a strong visual card without spending too much vertical space.",
          emphasisLabel: "Standard",
          emphasisSummary: "Uses a middle-ground thumbnail band that feels tidy, familiar, and easy to scan."
        };
    }
  }
  getCardSizeMeta(size) {
    switch (size) {
      case "compact":
        return {
          title: "Compact",
          summary: "Fits more cards across the page and keeps the layout denser."
        };
      case "large":
        return {
          title: "Large",
          summary: "Gives each bookmark more room for imagery and longer titles."
        };
      default:
        return {
          title: "Normal",
          summary: "Balances card count, preview image size, and readability."
        };
    }
  }
  getDensityMeta(density) {
    switch (density) {
      case "comfortable":
        return {
          title: "Comfortable",
          summary: "Adds extra breathing room between cards and controls."
        };
      case "compact":
        return {
          title: "Compact",
          summary: "Tightens spacing so more content fits on screen at once."
        };
      default:
        return {
          title: "Cozy",
          summary: "Keeps spacing tidy without feeling cramped."
        };
    }
  }
  getRecentStripStyleMeta(style) {
    switch (style) {
      case "slim":
        return {
          title: "Slim",
          summary: "Keeps recents visible in a tighter, lower-profile row."
        };
      case "hidden":
        return {
          title: "Hidden",
          summary: "Removes the recent strip entirely for a cleaner top of page."
        };
      default:
        return {
          title: "Full",
          summary: "Shows the richer recent strip with thumbnails and more breathing room."
        };
    }
  }
  getRowLimitMeta(limit) {
    switch (limit) {
      case "4":
        return {
          title: "4 cards",
          summary: "Caps extra-wide screens at four cards across."
        };
      case "5":
        return {
          title: "5 cards",
          summary: "Keeps wide layouts spacious without feeling sparse."
        };
      case "6":
        return {
          title: "6 cards",
          summary: "Allows a broader grid while still preventing over-stretching."
        };
      default:
        return {
          title: "Auto",
          summary: "Lets DeckDuck decide how many cards fit naturally."
        };
    }
  }
  renderSearchEngineToggleGrid() {
    const prefs = this.state.personal.preferences;
    const allEnginesHidden = !prefs.enabledSearchEngines.length;
    return `
      <section class="search-engine-panel">
        <div class="segmented-picker__header">
          <p class="segmented-picker__label">Visible web engines</p>
          <p>Choose which engines appear under the top search bar when you type a query. Turn them all off if you want local-only search.</p>
        </div>
        <div class="search-engine-grid">
          ${SEARCH_ENGINE_DEFINITIONS.map((engine) => {
      const enabled = prefs.enabledSearchEngines.includes(engine.id);
      const isDefault = prefs.defaultSearchEngine === engine.id;
      return `
                <button
                  type="button"
                  class="search-engine-card ${enabled ? "search-engine-card--enabled" : ""} ${isDefault ? "search-engine-card--default" : ""}"
                  data-action="toggle-search-engine"
                  data-engine-id="${engine.id}"
                  aria-pressed="${enabled}"
                >
                  <strong>${escapeHtml(engine.title)}</strong>
                  <span>${escapeHtml(engine.summary)}</span>
                  <div class="search-engine-card__meta">
                    <span class="status-chip ${enabled ? "status-chip--accent" : ""}">${escapeHtml(enabled ? "Shown" : "Hidden")}</span>
                    ${isDefault ? `<span class="status-chip">Default</span>` : ""}
                  </div>
                </button>
              `;
    }).join("")}
        </div>
        <p class="search-engine-panel__note">
          ${allEnginesHidden ? "Web launchers are currently off. The top search bar will stay local-only until you turn an engine back on." : "DeckDuck keeps filtering your local cards instantly. The web launchers only appear when a query is present."}
        </p>
      </section>
    `;
  }
  getSortModeMeta(mode) {
    switch (mode) {
      case "recent":
        return {
          title: "Recently used",
          summary: "Surfaces bookmarks based on actual use instead of your manual order."
        };
      default:
        return {
          title: "Manual",
          summary: "Keeps cards exactly where you place them in each group."
        };
    }
  }
  renderLayoutPreview(cardShape, cardSize, density, rowLimit, showNotes, showUrls, managedCardShapeActive, managedCardSizeActive, managedDensityActive) {
    const shapeMeta = this.getCardShapeMeta(cardShape);
    const sizeMeta = this.getCardSizeMeta(cardSize);
    const densityMeta = this.getDensityMeta(density);
    const rowLimitMeta = this.getRowLimitMeta(rowLimit);
    const previewCards = [
      {
        title: "Employee Portal",
        note: "Policies, requests, and shared internal tools.",
        host: "portal.example.com",
        accent: "#0f9fa8",
        label: "Current",
        secondaryLabel: "Pinned"
      },
      {
        title: "Design Board",
        note: "Specs, mockups, and handoff links.",
        host: "figma.com",
        accent: "#c14d88",
        label: "Design",
        secondaryLabel: ""
      },
      {
        title: "Team Chat",
        note: "Standups, approvals, and quick asks.",
        host: "slack.com",
        accent: "#2f7cf6",
        label: "Daily",
        secondaryLabel: ""
      }
    ];
    return `
      <section class="layout-preview-panel" aria-label="Layout preview">
        <div class="layout-preview-panel__header">
          <div>
            <p class="eyebrow">Live preview</p>
            <h3>${escapeHtml(shapeMeta.title)} thumbnail emphasis with ${escapeHtml(densityMeta.title.toLowerCase())} spacing</h3>
            <p>${escapeHtml(shapeMeta.summary)} ${escapeHtml(sizeMeta.summary)} ${escapeHtml(densityMeta.summary)}</p>
          </div>
          <div class="layout-preview-panel__chips">
            <span class="status-chip ${managedCardShapeActive ? "status-chip--accent" : ""}">
              ${escapeHtml(managedCardShapeActive ? `Emphasis managed: ${shapeMeta.title}` : `Emphasis: ${shapeMeta.title}`)}
            </span>
            <span class="status-chip ${managedCardSizeActive ? "status-chip--accent" : ""}">
              ${escapeHtml(managedCardSizeActive ? `Size managed: ${sizeMeta.title}` : `Size: ${sizeMeta.title}`)}
            </span>
            <span class="status-chip ${managedDensityActive ? "status-chip--accent" : ""}">
              ${escapeHtml(managedDensityActive ? `Density managed: ${densityMeta.title}` : `Density: ${densityMeta.title}`)}
            </span>
            <span class="status-chip">
              ${escapeHtml(`Row cap: ${rowLimitMeta.title}`)}
            </span>
          </div>
        </div>
        <div class="layout-preview-emphasis" aria-label="Thumbnail emphasis preview">
          <div class="layout-preview-emphasis__copy">
            <p class="eyebrow">Thumbnail emphasis</p>
            <strong>${escapeHtml(shapeMeta.emphasisLabel)} media band</strong>
            <p>${escapeHtml(shapeMeta.emphasisSummary)}</p>
          </div>
          <div class="layout-preview-emphasis__scale" role="list">
            ${CARD_SHAPE_OPTIONS.map((option) => {
      const optionMeta = this.getCardShapeMeta(option);
      return `
                <span class="layout-preview-emphasis__step ${option === cardShape ? "layout-preview-emphasis__step--active" : ""}" role="listitem">
                  <strong>${escapeHtml(optionMeta.title)}</strong>
                  <span>${escapeHtml(optionMeta.emphasisLabel)}</span>
                </span>
              `;
    }).join("")}
          </div>
        </div>
        <div class="layout-preview-stage layout-preview-stage--shape-${cardShape}">
          <div class="layout-preview-canvas layout-preview-canvas--shape-${cardShape} layout-preview-canvas--size-${cardSize} layout-preview-canvas--density-${density}">
            ${previewCards.map(
      (card) => `
                  <article class="layout-preview-card layout-preview-card--shape-${cardShape}" style="--preview-accent:${card.accent}">
                    <div class="layout-preview-card__media"></div>
                    <div class="layout-preview-card__body">
                      <div class="layout-preview-card__badges">
                        <span class="layout-preview-card__badge">${escapeHtml(card.label)}</span>
                        ${card.secondaryLabel ? `<span class="layout-preview-card__badge layout-preview-card__badge--soft">${escapeHtml(card.secondaryLabel)}</span>` : ""}
                      </div>
                      <h4>${escapeHtml(card.title)}</h4>
                      ${showNotes ? `<p>${escapeHtml(card.note)}</p>` : ""}
                    </div>
                    ${showUrls ? `
                          <div class="layout-preview-card__footer">
                            <span class="layout-preview-card__meta">
                              <span class="layout-preview-card__favicon"></span>
                              <span class="layout-preview-card__host">${escapeHtml(card.host)}</span>
                            </span>
                            <span class="layout-preview-card__actions" aria-hidden="true">
                              <span class="layout-preview-card__action-dot"></span>
                              <span class="layout-preview-card__action-dot"></span>
                            </span>
                          </div>
                        ` : ""}
                  </article>
                `
    ).join("")}
          </div>
        </div>
      </section>
    `;
  }
  handleDragStart(event) {
    const target = event.target;
    const row = target?.closest(".settings-list__row[data-group-id]");
    if (!row?.dataset.groupId || !event.dataTransfer) {
      return;
    }
    this.draggingGroupId = row.dataset.groupId;
    row.classList.add("settings-list__row--dragging");
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", row.dataset.groupId);
  }
  handleDragOver(event) {
    const target = event.target;
    const row = target?.closest(".settings-list__row[data-group-id]");
    if (!row?.dataset.groupId || !this.draggingGroupId || row.dataset.groupId === this.draggingGroupId) {
      return;
    }
    event.preventDefault();
    document.querySelectorAll(".settings-list__row--drop-target").forEach((element) => {
      if (element !== row) {
        element.classList.remove("settings-list__row--drop-target");
      }
    });
    row.classList.add("settings-list__row--drop-target");
  }
  async handleDrop(event) {
    const target = event.target;
    const row = target?.closest(".settings-list__row[data-group-id]");
    const targetGroupId = row?.dataset.groupId;
    const draggingGroupId = this.draggingGroupId;
    this.clearGroupDragState();
    if (!targetGroupId || !draggingGroupId || targetGroupId === draggingGroupId) {
      return;
    }
    event.preventDefault();
    const groups = [...this.state.personal.groups];
    const fromIndex = groups.findIndex((group2) => group2.id === draggingGroupId);
    const toIndex = groups.findIndex((group2) => group2.id === targetGroupId);
    if (fromIndex < 0 || toIndex < 0) {
      return;
    }
    const [group] = groups.splice(fromIndex, 1);
    groups.splice(toIndex, 0, group);
    await this.service.reorderGroups(groups.map((item) => item.id));
    this.setStatus(`${group.name} moved to position ${toIndex + 1}.`, "success");
  }
  async handleClick(event) {
    const target = event.target;
    if (!target) {
      return;
    }
    const button = target.closest("[data-action]");
    if (!button) {
      return;
    }
    this.rememberRenderAnchorFromElement(button);
    const action = button.dataset.action;
    switch (action) {
      case "open-newtab":
        await chrome.tabs.create({ url: "chrome://newtab/" });
        return;
      case "show-onboarding":
        this.showOnboardingDialog();
        return;
      case "jump-section":
        if (button.dataset.sectionId) {
          this.jumpToSection(button.dataset.sectionId);
          this.dialog?.close();
        }
        return;
      case "copy-sync-redirect":
        try {
          await this.copyText(this.service.getPersonalSyncRedirectUrl("onedrive"));
          this.setStatus("The OneDrive redirect URI was copied. Paste it into your Microsoft app registration.", "success");
        } catch (error) {
          this.setStatus(error instanceof Error ? error.message : "Unable to copy the redirect URI.", "danger");
        }
        return;
      case "export-json": {
        const backup = createBackupPayload(this.state);
        const filename = `deckduck-backup-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.json`;
        try {
          await downloadJson(filename, JSON.stringify(backup, null, 2));
          await this.service.markExported(filename);
          this.setStatus("Backup export started. Choose where to save the file in the browser dialog.", "success");
        } catch (error) {
          const message = error instanceof Error ? error.message : "Backup export failed.";
          this.setStatus(/cancel/i.test(message) ? "Backup export was cancelled." : message, /cancel/i.test(message) ? "warning" : "danger");
        }
        return;
      }
      case "import-json":
        this.importFileInput?.click();
        return;
      case "set-sync-provider":
        if (button.dataset.value === "none") {
          await this.service.updatePersonalSyncSettings({
            provider: "none",
            enabled: false
          });
          this.setStatus("Personal sync turned off. DeckDuck is back to local-only behavior unless you export a backup manually.", "warning");
          return;
        }
        if (button.dataset.value === "onedrive") {
          await this.service.updatePersonalSyncSettings({
            provider: "onedrive",
            enabled: true
          });
          this.setStatus(
            getResolvedOneDriveConfig(this.state.sync).clientId ? "OneDrive selected for personal sync. You can connect your Microsoft account whenever you are ready." : "OneDrive selected, but this build still needs a DeckDuck Microsoft sign-in setup before users can connect.",
            getResolvedOneDriveConfig(this.state.sync).clientId ? "success" : "warning"
          );
        }
        return;
      case "clear-sync-override":
        await this.service.updatePersonalSyncSettings({
          onedrive: {
            clientId: "",
            tenant: "common"
          }
        });
        this.setStatus(
          hasBuiltInOneDriveClientId() ? "Custom OneDrive override cleared. DeckDuck will use its built-in Microsoft sign-in again." : "Custom OneDrive override cleared. This build still needs a bundled DeckDuck Microsoft sign-in before the standard connect flow can work.",
          hasBuiltInOneDriveClientId() ? "success" : "warning"
        );
        return;
      case "connect-onedrive-sync":
        if (!getResolvedOneDriveConfig(this.state.sync).clientId) {
          this.setStatus("This build does not have a bundled DeckDuck Microsoft sign-in yet.", "warning");
          return;
        }
        if (!(this.state.sync.enabled && this.state.sync.provider === "onedrive")) {
          await this.service.updatePersonalSyncSettings({
            provider: "onedrive",
            enabled: true
          });
        }
        try {
          await this.service.connectOneDrive();
          this.setStatus(
            `Connected OneDrive personal sync${this.state.sync.onedrive.accountLabel ? ` for ${this.state.sync.onedrive.accountLabel}` : ""}. Sync stays manual until you choose an action below.`,
            "success"
          );
        } catch (error) {
          this.setStatus(error instanceof Error ? error.message : "Microsoft sign-in failed.", "danger");
        }
        return;
      case "sync-signout":
        try {
          await this.service.signOutPersonalSync();
          this.setStatus("Signed out of OneDrive personal sync on this browser. Local DeckDuck data stayed in place.", "warning");
        } catch (error) {
          this.setStatus(error instanceof Error ? error.message : "Unable to sign out of OneDrive sync.", "danger");
        }
        return;
      case "sync-now":
        try {
          this.setStatus("Checking OneDrive and creating the private DeckDuck app folder if needed...", "info");
          const result = await this.service.syncNow();
          this.setStatus(
            result.message,
            result.outcome === "conflict" ? "warning" : result.outcome === "synced" ? "success" : "info"
          );
        } catch (error) {
          this.setStatus(error instanceof Error ? error.message : "OneDrive sync failed.", "danger");
        }
        return;
      case "sync-push":
      case "sync-keep-local":
        try {
          this.setStatus("Uploading your local DeckDuck workspace to OneDrive...", "info");
          await this.service.pushLocalSnapshotToCloud();
          this.setStatus(
            action === "sync-keep-local" ? "Local DeckDuck data was pushed to OneDrive and the conflict was resolved in favor of this browser." : "Local DeckDuck data was pushed to OneDrive.",
            "success"
          );
        } catch (error) {
          this.setStatus(error instanceof Error ? error.message : "Unable to push local DeckDuck data to OneDrive.", "danger");
        }
        return;
      case "sync-pull":
      case "sync-use-cloud":
        try {
          this.setStatus("Pulling the latest DeckDuck snapshot from OneDrive...", "info");
          await this.service.pullCloudSnapshot();
          this.setStatus(
            action === "sync-use-cloud" ? "The OneDrive copy replaced local DeckDuck data on this browser." : "The latest OneDrive DeckDuck snapshot was pulled into this browser.",
            "success"
          );
        } catch (error) {
          this.setStatus(error instanceof Error ? error.message : "Unable to pull the latest OneDrive DeckDuck snapshot.", "danger");
        }
        return;
      case "sync-save-local-backup":
        try {
          const backup = await this.service.buildLocalSyncBackup();
          await downloadJson(backup.filename, backup.json);
          this.setStatus("Local DeckDuck backup download started so you can keep a safety copy before changing sync state.", "success");
        } catch (error) {
          const message = error instanceof Error ? error.message : "Unable to save a local DeckDuck backup.";
          this.setStatus(/cancel/i.test(message) ? "Local backup download was cancelled." : message, /cancel/i.test(message) ? "warning" : "danger");
        }
        return;
      case "upload-wallpaper":
        this.wallpaperFileInput?.click();
        return;
      case "clear-wallpaper":
        await this.service.setPreferences({
          wallpaper: {
            ...this.state.personal.preferences.wallpaper,
            mode: "none",
            imageUrl: ""
          }
        });
        this.setStatus("Wallpaper cleared. DeckDuck will use the built-in mesh background.", "success");
        return;
      case "set-accent-color":
        if (button.dataset.accentColor) {
          await this.service.setPreferences({
            accentColor: normalizeHexColor(button.dataset.accentColor, DEFAULT_ACCENT)
          });
          this.setStatus("Accent color updated across DeckDuck.", "success");
        }
        return;
      case "set-theme-mode":
        if (button.dataset.value) {
          await this.service.setPreferences({
            themeMode: button.dataset.value
          });
          this.setStatus(
            button.dataset.value === "system" ? "Theme mode set to System. DeckDuck will follow the browser or OS preference." : `Theme mode set to ${button.dataset.value[0].toUpperCase()}${button.dataset.value.slice(1)}.`,
            "success"
          );
        }
        return;
      case "set-workspace-mode":
        if (button.dataset.value) {
          if (this.state.managed.policy.forceCompanyMode) {
            this.setStatus("Your organization is locking DeckDuck into Company mode.", "info");
            return;
          }
          const nextMode = button.dataset.value;
          if (nextMode === "individual" && this.isLocalCompanyLockEnabled()) {
            this.requestCompanyUnlock(
              { type: "switch-workspace-mode", mode: "individual" },
              "Switch back to Individual mode?",
              "Company mode is locally locked on this browser. Enter the admin passcode to switch back."
            );
            return;
          }
          await this.service.setPreferences({
            workspaceMode: nextMode
          });
          if (nextMode === "company" && this.state.managed.settings.endpointUrl && !this.state.managed.settings.enabled) {
            await this.service.updateManagedSettings({ enabled: true }, { clearPayloadWhenDisabled: false });
          }
          const effectiveManagedSettings = getEffectiveManagedSettings(this.state);
          const policyManaged = isPolicyManaged(this.state);
          this.setStatus(
            nextMode === "company" ? effectiveManagedSettings.endpointUrl ? policyManaged ? "Company mode enabled. DeckDuck can now use the organization-managed company source." : "Company mode enabled. DeckDuck can now use your saved organization source." : policyManaged ? "Company mode enabled. Organization-managed company content will appear when policy delivers it." : "Company mode enabled. Add your organization's setup URL or load the sample company when you are ready to connect company content." : "Individual mode enabled. Company setup is tucked away and only personal content is shown.",
            nextMode === "company" ? "warning" : "success"
          );
        }
        return;
      case "set-wallpaper-fit":
        if (button.dataset.value) {
          await this.service.setPreferences({
            wallpaper: {
              ...this.state.personal.preferences.wallpaper,
              fit: button.dataset.value
            }
          });
          this.setStatus("Wallpaper fit updated.", "success");
        }
        return;
      case "set-card-shape":
        if (button.dataset.value) {
          await this.service.setPreferences({ cardShape: button.dataset.value });
          this.setStatus(
            button.dataset.value === "off" ? "Thumbnail emphasis set to Off. Bookmark cards are now text-first with no image band." : button.dataset.value === "compact" ? "Thumbnail emphasis set to Compact. Thumbnails stay visible but take up less vertical space." : button.dataset.value === "rich" ? "Thumbnail emphasis set to Rich. Preview imagery now carries more visual weight." : "Thumbnail emphasis set to Balanced. Bookmark cards keep a clean visual rhythm without growing too tall.",
            "success"
          );
        }
        return;
      case "set-card-size":
        if (button.dataset.value) {
          await this.service.setPreferences({ cardSize: button.dataset.value });
          this.setStatus(
            button.dataset.value === "compact" ? "Card size set to Compact. More bookmarks will fit across the page." : button.dataset.value === "large" ? "Card size set to Large. Bookmarks now have more room for imagery and copy." : "Card size set to Normal. DeckDuck is using the balanced default layout.",
            "success"
          );
        }
        return;
      case "set-smart-sort":
        if (button.dataset.value) {
          await this.service.setPreferences({ smartSort: button.dataset.value });
          this.setStatus(
            button.dataset.value === "recent" ? "Sort mode set to Recently used. Cards can rise based on use." : "Sort mode set to Manual. Your ordering remains in control.",
            "success"
          );
        }
        return;
      case "set-recent-strip-style":
        if (button.dataset.value) {
          const style = button.dataset.value;
          await this.service.setPreferences({
            recentStripStyle: style,
            recentSectionEnabled: style !== "hidden"
          });
          this.setStatus(
            style === "slim" ? "Recent strip set to Slim. Recent items stay visible with less vertical weight." : style === "hidden" ? "Recent strip hidden. The top of the page is now cleaner and more compact." : "Recent strip set to Full. Recent items use the richer visual layout again.",
            "success"
          );
        }
        return;
      case "set-density":
        if (button.dataset.value) {
          await this.service.setPreferences({ density: button.dataset.value });
          this.setStatus(
            button.dataset.value === "comfortable" ? "Density set to Comfortable. Spacing has been opened up across the layout." : button.dataset.value === "compact" ? "Density set to Compact. Spacing is tighter so more content fits at once." : "Density set to Cozy. Spacing stays tidy without feeling cramped.",
            "success"
          );
        }
        return;
      case "set-max-cards-per-row":
        if (button.dataset.value) {
          await this.service.setPreferences({ maxCardsPerRow: button.dataset.value });
          this.setStatus(
            button.dataset.value === "auto" ? "Cards per row set to Auto. DeckDuck will adapt the grid naturally to the available width." : `Cards per row capped at ${button.dataset.value}. Wide screens will stop stretching beyond that layout.`,
            "success"
          );
        }
        return;
      case "set-default-search-engine":
        if (button.dataset.value && isSearchEngineId(button.dataset.value)) {
          const nextDefault = button.dataset.value;
          const nextEnabled = SEARCH_ENGINE_OPTIONS.filter(
            (engineId) => this.state.personal.preferences.enabledSearchEngines.includes(engineId) || engineId === nextDefault
          );
          await this.service.setPreferences({
            defaultSearchEngine: nextDefault,
            enabledSearchEngines: nextEnabled
          });
          this.setStatus(`${getSearchEngineDefinition(nextDefault).title} is now the default web engine for the top search bar.`, "success");
        }
        return;
      case "toggle-search-engine":
        if (button.dataset.engineId && isSearchEngineId(button.dataset.engineId)) {
          const engineId = button.dataset.engineId;
          const prefs = this.state.personal.preferences;
          const currentlyEnabled = prefs.enabledSearchEngines.includes(engineId);
          const nextEnabled = SEARCH_ENGINE_OPTIONS.filter(
            (candidate) => currentlyEnabled ? candidate !== engineId && prefs.enabledSearchEngines.includes(candidate) : prefs.enabledSearchEngines.includes(candidate) || candidate === engineId
          );
          const nextDefault = nextEnabled.length ? nextEnabled.includes(prefs.defaultSearchEngine) ? prefs.defaultSearchEngine : nextEnabled[0] : prefs.defaultSearchEngine;
          await this.service.setPreferences({
            enabledSearchEngines: nextEnabled,
            defaultSearchEngine: nextDefault
          });
          this.setStatus(
            currentlyEnabled ? `${getSearchEngineDefinition(engineId).title} removed from the top search launcher.` : `${getSearchEngineDefinition(engineId).title} added to the top search launcher.`,
            nextEnabled.length ? "success" : "warning"
          );
        }
        return;
      case "new-group":
        this.showGroupDialog();
        return;
      case "move-group-up":
        if (button.dataset.groupId) {
          await this.moveGroup(button.dataset.groupId, -1);
        }
        return;
      case "move-group-down":
        if (button.dataset.groupId) {
          await this.moveGroup(button.dataset.groupId, 1);
        }
        return;
      case "edit-group":
        if (button.dataset.groupId) {
          const group = this.state.personal.groups.find((candidate) => candidate.id === button.dataset.groupId);
          if (group) {
            this.showGroupDialog(group);
          }
        }
        return;
      case "delete-group":
        if (button.dataset.groupId) {
          this.setDialogVariant("compact");
          replaceHtml(this.dialog, renderConfirmDialog({
            title: "Delete this group?",
            body: "Its cards will move into your first remaining personal group.",
            confirmLabel: "Delete group",
            confirmAction: "confirm-delete-group",
            data: { groupId: button.dataset.groupId },
            tone: "danger"
          }));
          this.dialog?.showModal();
        }
        return;
      case "confirm-delete-group":
        if (button.dataset.groupId) {
          await this.service.deleteGroup(button.dataset.groupId);
          this.dialog?.close();
          this.setStatus("Group removed and cards moved safely.", "success");
        }
        return;
      case "reset-defaults":
        this.setDialogVariant("compact");
        replaceHtml(this.dialog, renderConfirmDialog({
          title: "Reset DeckDuck to defaults?",
          body: "This replaces personal groups, cards, and preferences with the starter workspace.",
          confirmLabel: "Reset DeckDuck",
          confirmAction: "confirm-reset-defaults",
          tone: "danger"
        }));
        this.dialog?.showModal();
        return;
      case "confirm-reset-defaults":
        if (this.isLocalCompanyLockEnabled()) {
          this.dialog?.close();
          this.requestCompanyUnlock(
            { type: "reset-defaults" },
            "Reset DeckDuck to defaults?",
            "Company mode is locally locked on this browser. Enter the admin passcode before resetting the workspace."
          );
          return;
        }
        await this.executeProtectedAction({ type: "reset-defaults" });
        this.dialog?.close();
        return;
      case "enable-company-lock":
        this.showCompanyLockDialog("enable");
        return;
      case "change-company-lock":
        this.showCompanyLockDialog("change");
        return;
      case "disable-company-lock":
        if (isPolicyManaged(this.state)) {
          this.setStatus("Company mode is already controlled by browser policy here.", "info");
          return;
        }
        if (!this.state.personal.security.companyModeLock.enabled) {
          this.setStatus("Company mode lock is already off.", "info");
          return;
        }
        this.requestCompanyUnlock(
          { type: "disable-company-lock" },
          "Turn off the company mode lock?",
          "Enter the admin passcode to remove the local pilot lock from this browser."
        );
        return;
      case "complete-onboarding":
        await this.service.completeOnboarding();
        this.dialog?.close();
        this.setStatus("Tutorial completed. You can reopen it any time from Getting started.", "success");
        return;
      case "refresh-managed":
        await this.handleManagedRefresh();
        return;
      case "load-sample-company": {
        if (this.isLocalCompanyLockEnabled()) {
          this.requestCompanyUnlock(
            { type: "load-sample-company" },
            "Replace the current company source?",
            "Company mode is locally locked on this browser. Enter the admin passcode to load the sample company workspace."
          );
          return;
        }
        await this.executeProtectedAction({ type: "load-sample-company" });
        return;
      }
      case "clear-managed-source":
        if (isPolicyManaged(this.state)) {
          this.setStatus("This company source is controlled by your organization and cannot be cleared here.", "info");
          return;
        }
        if (this.isLocalCompanyLockEnabled()) {
          this.requestCompanyUnlock(
            { type: "clear-managed-source" },
            "Clear the company source?",
            "Company mode is locally locked on this browser. Enter the admin passcode to remove the current company source."
          );
          return;
        }
        await this.executeProtectedAction({ type: "clear-managed-source" });
        return;
      case "close-dialog":
        this.pendingProtectedAction = void 0;
        this.dialog?.close();
        return;
    }
  }
  async handleChange(event) {
    const target = event.target;
    if (!target) {
      return;
    }
    this.rememberRenderAnchorFromElement(target);
    if (target === this.importFileInput && this.importFileInput?.files?.[0]) {
      const file = this.importFileInput.files[0];
      const text = await file.text();
      const personal = parseBackupJson(text);
      if (this.isLocalCompanyLockEnabled()) {
        this.requestCompanyUnlock(
          { type: "import-backup", personalState: personal, label: file.name },
          "Import this backup?",
          "Company mode is locally locked on this browser. Enter the admin passcode before replacing the current personal workspace."
        );
      } else {
        await this.executeProtectedAction({ type: "import-backup", personalState: personal, label: file.name });
      }
      this.importFileInput.value = "";
      return;
    }
    if (target === this.wallpaperFileInput && this.wallpaperFileInput?.files?.[0]) {
      const file = this.wallpaperFileInput.files[0];
      const imageUrl = await this.fileToDataUrl(file);
      await this.service.setPreferences({
        wallpaper: {
          ...this.state.personal.preferences.wallpaper,
          mode: "upload",
          imageUrl
        }
      });
      this.setStatus("Wallpaper uploaded locally and stored in extension storage.", "success");
      this.wallpaperFileInput.value = "";
      return;
    }
    switch (target.id) {
      case "accent-color":
        await this.service.setPreferences({ accentColor: normalizeHexColor(target.value, DEFAULT_ACCENT) });
        break;
      case "show-notes": {
        const checkbox = target;
        await this.service.setPreferences({ showNotes: checkbox.checked });
        break;
      }
      case "show-urls": {
        const checkbox = target;
        await this.service.setPreferences({ showUrls: checkbox.checked });
        break;
      }
      case "recent-section": {
        const checkbox = target;
        await this.service.setPreferences({
          recentSectionEnabled: checkbox.checked,
          recentStripStyle: checkbox.checked ? "full" : "hidden"
        });
        break;
      }
      case "palette-tips": {
        const checkbox = target;
        await this.service.setPreferences({ commandPaletteTips: checkbox.checked });
        break;
      }
      case "focus-mode": {
        const checkbox = target;
        await this.service.setPreferences({ focusMode: checkbox.checked });
        break;
        break;
      }
    }
  }
  async handleInput(event) {
    const target = event.target;
    if (!target) {
      return;
    }
    this.rememberRenderAnchorFromElement(target);
    if (target.id === "wallpaper-blur") {
      await this.service.setPreferences({
        wallpaper: {
          ...this.state.personal.preferences.wallpaper,
          blur: Number(target.value)
        }
      });
      return;
    }
    if (target.id === "wallpaper-dimness") {
      await this.service.setPreferences({
        wallpaper: {
          ...this.state.personal.preferences.wallpaper,
          dimness: Number(target.value)
        }
      });
      return;
    }
    if (target.id === "wallpaper-overlay") {
      await this.service.setPreferences({
        wallpaper: {
          ...this.state.personal.preferences.wallpaper,
          overlayOpacity: Number(target.value) / 100
        }
      });
    }
  }
  async handleSubmit(event) {
    const target = event.target;
    if (!target) {
      return;
    }
    this.rememberRenderAnchorFromElement(target);
    if (target.id === "group-editor-form") {
      event.preventDefault();
      const formData = new FormData(target);
      const payload = {
        name: String(formData.get("name") || ""),
        accentColor: String(formData.get("accentColor") || this.state.personal.preferences.accentColor || DEFAULT_ACCENT),
        pinned: formData.get("pinned") === "on"
      };
      if (this.dialog?.dataset.groupId) {
        await this.service.updateGroup(this.dialog.dataset.groupId, payload);
        this.setStatus("Group updated.", "success");
      } else {
        await this.service.createGroup(payload);
        this.setStatus("Group created.", "success");
      }
      this.dialog?.close();
      return;
    }
    if (target.id === "company-lock-form") {
      event.preventDefault();
      const formData = new FormData(target);
      const mode = target.dataset.mode === "change" ? "change" : "enable";
      const currentPasscode = String(formData.get("currentPasscode") || "");
      const passcode = String(formData.get("passcode") || "").trim();
      const confirmPasscode = String(formData.get("confirmPasscode") || "").trim();
      const hint = String(formData.get("hint") || "").trim();
      if (passcode.length < 4) {
        this.setStatus("Use a passcode with at least 4 characters.", "warning");
        return;
      }
      if (passcode !== confirmPasscode) {
        this.setStatus("The new passcode and confirmation do not match.", "warning");
        return;
      }
      if (mode === "change" && !await verifyPasscode(currentPasscode, this.state.personal.security.companyModeLock.passcodeHash)) {
        this.setStatus("The current company passcode did not match.", "danger");
        return;
      }
      const passcodeHash = await hashPasscode(passcode);
      await this.service.setCompanyModeLock(passcodeHash, hint || void 0);
      this.dialog?.close();
      this.setStatus(
        mode === "enable" ? "Company mode lock turned on for this browser." : "Company mode passcode updated.",
        "success"
      );
      return;
    }
    if (target.id === "company-unlock-form") {
      event.preventDefault();
      const formData = new FormData(target);
      const passcode = String(formData.get("passcode") || "");
      const isValid = await verifyPasscode(passcode, this.state.personal.security.companyModeLock.passcodeHash);
      if (!isValid) {
        this.setStatus("That admin passcode did not match.", "danger");
        return;
      }
      const pendingAction = this.pendingProtectedAction;
      this.pendingProtectedAction = void 0;
      this.dialog?.close();
      if (pendingAction) {
        await this.executeProtectedAction(pendingAction);
      }
      return;
    }
    if (target.id === "bookmark-import-form") {
      event.preventDefault();
      const formData = new FormData(target);
      const folderId = String(formData.get("folderId") || "");
      const targetGroupId = String(formData.get("targetGroupId") || "");
      const newGroupName = String(formData.get("newGroupName") || "");
      await this.service.importBrowserBookmarks(
        folderId,
        targetGroupId === "__new__" ? void 0 : targetGroupId,
        newGroupName
      );
      this.setStatus("Browser bookmarks imported into DeckDuck.", "success");
      return;
    }
    if (target.id === "personal-sync-form") {
      event.preventDefault();
      const formData = new FormData(target);
      const clientId = String(formData.get("clientId") || "").trim();
      const tenant = String(formData.get("tenant") || "common").trim() || "common";
      await this.service.updatePersonalSyncSettings({
        onedrive: {
          clientId,
          tenant
        }
      });
      this.setStatus(
        clientId ? "OneDrive app override saved. This browser will use your custom Microsoft app registration for sync." : hasBuiltInOneDriveClientId() ? "OneDrive app override cleared. DeckDuck will use its built-in Microsoft sign-in." : "OneDrive override cleared. This build still needs a bundled DeckDuck Microsoft sign-in before standard sign-in can work.",
        clientId ? "success" : "warning"
      );
      return;
    }
    if (target.id === "managed-settings-form") {
      event.preventDefault();
      if (isPolicyManaged(this.state)) {
        this.setStatus("This company source is controlled by your organization and cannot be edited here.", "info");
        return;
      }
      const formData = new FormData(target);
      const endpointUrl = String(formData.get("endpointUrl") || "").trim();
      let allowedOrigins = [];
      try {
        allowedOrigins = parseManagedAllowedOriginsInput(String(formData.get("allowedOrigins") || ""));
      } catch (error) {
        this.setStatus(error instanceof Error ? error.message : "Approved company origins were invalid.", "danger");
        return;
      }
      if (!endpointUrl) {
        if (this.isLocalCompanyLockEnabled()) {
          this.requestCompanyUnlock(
            { type: "clear-managed-source" },
            "Clear the company source?",
            "Company mode is locally locked on this browser. Enter the admin passcode to remove the current company source."
          );
          return;
        }
        await this.executeProtectedAction({ type: "clear-managed-source" });
        return;
      }
      try {
        validateManagedEndpoint(endpointUrl, allowedOrigins);
      } catch (error) {
        this.setStatus(error instanceof Error ? error.message : "Company source validation failed.", "danger");
        return;
      }
      if (this.isLocalCompanyLockEnabled() && endpointUrl !== this.state.managed.settings.endpointUrl) {
        this.requestCompanyUnlock(
          { type: "save-managed-source", endpointUrl, allowedOrigins },
          "Update the company source?",
          "Company mode is locally locked on this browser. Enter the admin passcode to save a different company source."
        );
        return;
      }
      await this.executeProtectedAction({ type: "save-managed-source", endpointUrl, allowedOrigins });
    }
  }
  async handleManagedRefresh() {
    if (!isCompanyMode(this.state)) {
      this.setStatus("Switch to Company mode before connecting an organization source.", "info");
      return;
    }
    const policyManaged = isPolicyManaged(this.state);
    const effectiveManagedSettings = getEffectiveManagedSettings(this.state);
    if (!effectiveManagedSettings.endpointUrl) {
      this.setStatus(
        policyManaged ? "This organization config is delivered directly by policy, so there is nothing to refresh here." : this.state.managed.payload ? "The bundled sample company is loaded locally. Save a real organization URL if you want refresh support." : "Add your organization's setup URL first.",
        policyManaged || this.state.managed.payload ? "info" : "warning"
      );
      return;
    }
    if (!policyManaged && !this.state.managed.settings.enabled) {
      await this.service.updateManagedSettings({ enabled: true }, { clearPayloadWhenDisabled: false });
    }
    try {
      const result = await this.service.refreshManagedConfig(true);
      if (result) {
        const warningSuffix = result.warnings.length ? ` ${result.warnings.length} warning${result.warnings.length === 1 ? "" : "s"} skipped invalid items.` : "";
        this.setStatus(
          `${policyManaged ? "Organization source refreshed" : "Company source refreshed"}. Loaded ${result.payload.groups.length} group(s) and ${result.payload.cards.length} card(s).${warningSuffix}`,
          result.warnings.length ? "warning" : "success"
        );
        return;
      }
      this.setStatus(policyManaged ? "Organization source is ready." : "Company source is saved and ready.", "success");
    } catch (error) {
      this.setStatus(error instanceof Error ? error.message : policyManaged ? "Organization source refresh failed." : "Company source refresh failed.", "danger");
    }
  }
  showGroupDialog(group) {
    if (!this.dialog) {
      return;
    }
    this.setDialogVariant();
    this.dialog.dataset.groupId = group?.id || "";
    replaceHtml(this.dialog, renderGroupEditorDialog({
      mode: group ? "edit" : "create",
      group,
      initial: group ? void 0 : {
        accentColor: this.state.personal.preferences.accentColor
      }
    }));
    this.dialog.showModal();
  }
  async copyText(value) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return;
    }
    const input = document.createElement("textarea");
    input.value = value;
    input.setAttribute("readonly", "true");
    input.style.position = "fixed";
    input.style.opacity = "0";
    document.body.appendChild(input);
    input.focus();
    input.select();
    try {
      document.execCommand("copy");
    } finally {
      input.remove();
    }
  }
  async fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Unable to read file."));
      reader.onload = () => resolve(String(reader.result || ""));
      reader.readAsDataURL(file);
    });
  }
};
var app = new DeckDuckOptionsApp();
void app.init();
