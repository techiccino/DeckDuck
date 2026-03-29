// src/shared/constants.ts
var STORAGE_KEY = "deckduck.appState";
var SCHEMA_VERSION = 1;
var MANAGED_REFRESH_MS = 1e3 * 60 * 15;
var MAX_RECENT_IDS = 10;
var MAX_NOTES_LENGTH = 400;
var MAX_TITLE_LENGTH = 90;
var MAX_TAG_LENGTH = 36;
var MAX_GROUP_NAME_LENGTH = 44;
var DEFAULT_ACCENT = "#2f7cf6";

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
function resolveAssetUrl(value) {
  if (!value) {
    return void 0;
  }
  if (value.startsWith("data:") || value.startsWith("http") || value.startsWith("chrome-extension://")) {
    return value;
  }
  return chrome.runtime.getURL(value.replace(/^\.\//, ""));
}
function getFaviconUrl(pageUrl, size = 64) {
  const lookupPageUrl = (() => {
    try {
      const parsed = new URL(pageUrl);
      const normalized = new URL("/", parsed);
      if (normalized.protocol === "http:") {
        normalized.protocol = "https:";
      }
      return normalized.toString();
    } catch {
      return pageUrl;
    }
  })();
  const faviconUrl = new URL("/_favicon/", chrome.runtime.getURL(""));
  faviconUrl.searchParams.set("pageUrl", lookupPageUrl);
  faviconUrl.searchParams.set("size", String(size));
  return faviconUrl.toString();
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
function moveItem(items, fromIndex, toIndex) {
  const next = [...items];
  const [item] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, item);
  return next;
}
function pickGroupColor(group) {
  return group?.accentColor || DEFAULT_ACCENT;
}
function computeCardAccent(card, group) {
  return card.accentColor || pickGroupColor(group);
}
function isCompanyMode(state) {
  return state.managed.policy.forceCompanyMode || state.personal.preferences.workspaceMode === "company";
}
function shouldShowManagedContent(state) {
  return isCompanyMode(state) && Boolean(getEffectiveManagedPayload(state));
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
function compactUrlLabel(url) {
  try {
    const parsed = new URL(url);
    return parsed.host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

// src/shared/preview-fetch.ts
function getOriginPattern(url) {
  return `${url.origin}/*`;
}
async function ensureOriginPermission(url) {
  const origins = [getOriginPattern(url)];
  const hasPermission = await chrome.permissions.contains({ origins });
  if (hasPermission) {
    return true;
  }
  return chrome.permissions.request({ origins });
}
function readMeta(doc, selectors) {
  for (const selector of selectors) {
    const value = doc.querySelector(selector)?.getAttribute("content") || doc.querySelector(selector)?.getAttribute("href");
    if (value?.trim()) {
      return value.trim();
    }
  }
  return void 0;
}
async function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Unable to read preview image."));
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsDataURL(blob);
  });
}
async function loadImageElement(blob) {
  const objectUrl = URL.createObjectURL(blob);
  const image = new Image();
  image.decoding = "async";
  await new Promise((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("Preview image could not be decoded."));
    image.src = objectUrl;
  });
  return {
    image,
    objectUrl
  };
}
async function optimizeImageBlob(blob) {
  const { image, objectUrl } = await loadImageElement(blob);
  const isSvg = blob.type.toLowerCase() === "image/svg+xml";
  try {
    const maxWidth = 1280;
    const maxHeight = 720;
    const scale = Math.min(1, maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      if (isSvg) {
        throw new Error("SVG thumbnails could not be rasterized. Use PNG, JPG, WEBP, or upload a local image instead.");
      }
      return blobToDataUrl(blob);
    }
    context.drawImage(image, 0, 0, width, height);
    return canvas.toDataURL("image/webp", 0.82);
  } catch (error) {
    if (isSvg) {
      throw new Error("SVG thumbnails are not supported for remote import. Use PNG, JPG, WEBP, or upload a local image instead.");
    }
    throw error;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
async function fetchPreviewImageDataUrl(imageUrl) {
  if (imageUrl.protocol !== "https:") {
    return void 0;
  }
  const allowed = await ensureOriginPermission(imageUrl);
  if (!allowed) {
    return void 0;
  }
  const response = await fetch(imageUrl.toString(), {
    cache: "no-store",
    credentials: "omit",
    redirect: "follow"
  });
  if (!response.ok) {
    throw new Error(`Preview image request failed with ${response.status}.`);
  }
  const blob = await response.blob();
  return optimizeImageBlob(blob);
}
async function importImageUrlAsDataUrl(rawUrl) {
  const normalized = normalizeUrl(rawUrl);
  const imageUrl = new URL(normalized);
  if (imageUrl.protocol !== "https:") {
    throw new Error("Manual image import works for HTTPS images only.");
  }
  const dataUrl = await fetchPreviewImageDataUrl(imageUrl);
  if (!dataUrl) {
    throw new Error(`Site access for ${imageUrl.origin} was not granted.`);
  }
  return dataUrl;
}
async function fetchUrlPreview(rawUrl) {
  const normalized = normalizeUrl(rawUrl);
  const pageUrl = new URL(normalized);
  if (pageUrl.protocol !== "https:") {
    throw new Error("Preview fetch works for HTTPS pages only.");
  }
  const allowed = await ensureOriginPermission(pageUrl);
  if (!allowed) {
    throw new Error(`Site access for ${pageUrl.origin} was not granted.`);
  }
  const response = await fetch(pageUrl.toString(), {
    cache: "no-store",
    credentials: "omit",
    redirect: "follow",
    headers: {
      accept: "text/html,application/xhtml+xml"
    }
  });
  if (!response.ok) {
    throw new Error(`Preview request failed with ${response.status}.`);
  }
  const html = await response.text();
  const resolvedUrl = response.url || pageUrl.toString();
  const resolvedPageUrl = new URL(resolvedUrl);
  const doc = new DOMParser().parseFromString(html, "text/html");
  const imageCandidate = readMeta(doc, [
    'meta[property="og:image:secure_url"]',
    'meta[property="og:image"]',
    'meta[name="twitter:image"]',
    'link[rel="apple-touch-icon"]',
    'link[rel="icon"]'
  ]);
  let thumbnailDataUrl;
  let imageSourceUrl;
  if (imageCandidate) {
    try {
      const resolvedImageUrl = new URL(imageCandidate, resolvedPageUrl.toString());
      imageSourceUrl = resolvedImageUrl.toString();
      thumbnailDataUrl = await fetchPreviewImageDataUrl(resolvedImageUrl);
    } catch {
      thumbnailDataUrl = void 0;
    }
  }
  return {
    resolvedUrl: resolvedPageUrl.toString(),
    title: readMeta(doc, ['meta[property="og:title"]', 'meta[name="twitter:title"]']) || doc.querySelector("title")?.textContent?.trim() || void 0,
    description: readMeta(doc, ['meta[property="og:description"]', 'meta[name="description"]', 'meta[name="twitter:description"]']) || void 0,
    thumbnailDataUrl,
    imageSourceUrl
  };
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
function buildSearchEngineUrl(engineId, query) {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) {
    throw new Error("Enter a search query first.");
  }
  return getSearchEngineDefinition(engineId).buildUrl(normalizedQuery);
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

// src/shared/bookmarks.ts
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
async function importBookmarkFolderToCards(folderId, targetGroupId) {
  const tree = await chrome.bookmarks.getSubTree(folderId);
  const cards = [];
  flattenBookmarks(tree, targetGroupId, cards, []);
  return cards;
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
function getGroupById(state, groupId) {
  if (!groupId) {
    return void 0;
  }
  return getAllGroups(state).find((group) => group.id === groupId);
}
function getCardById(state, cardId) {
  return getAllCards(state).find((card) => card.id === cardId);
}
function getCardsForGroup(state, groupId) {
  return orderCards(
    getAllCards(state).filter((card) => card.groupId === groupId),
    state.personal.preferences.smartSort
  );
}
function getRecentCards(state) {
  return state.recent.cardIds.map((cardId) => getCardById(state, cardId)).filter(Boolean);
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
function renderIcon(name) {
  if (name === "external-link") {
    return `
      <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <path
          d="M8 5h7v7M15 5l-8 8"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.7"
        />
        <path
          d="M13 10.5v3a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 5 13.5v-5A1.5 1.5 0 0 1 6.5 7h3"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.7"
        />
      </svg>
    `;
  }
  if (name === "pin") {
    return `
      <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <path
          d="M6.5 4.8h7l-1.9 4v2.2l1.9 1.8v.7h-7v-.7l1.9-1.8V8.8z"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.6"
        />
        <path
          d="M10 13.5v2.7"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-width="1.6"
        />
      </svg>
    `;
  }
  if (name === "managed") {
    return `
      <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <path
          d="M5.5 15.2V8.1L10 5.4l4.5 2.7v7.1"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.6"
        />
        <path
          d="M4.6 15.2h10.8M8.2 15.2V11h3.6v4.2"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.6"
        />
      </svg>
    `;
  }
  if (name === "lock") {
    return `
      <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <path
          d="M6.7 9.2V7.7a3.3 3.3 0 1 1 6.6 0v1.5"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.7"
        />
        <rect
          x="5.3"
          y="9.2"
          width="9.4"
          height="7"
          rx="2"
          fill="none"
          stroke="currentColor"
          stroke-linejoin="round"
          stroke-width="1.7"
        />
      </svg>
    `;
  }
  if (name === "cards") {
    return `
      <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <rect x="4.8" y="5.6" width="7.8" height="9.2" rx="1.9" fill="none" stroke="currentColor" stroke-width="1.6" />
        <path d="M9.2 4.2h4a2 2 0 0 1 2 2v6.1" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.6" />
      </svg>
    `;
  }
  return `
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <circle cx="5" cy="10" r="1.5" fill="currentColor" />
      <circle cx="10" cy="10" r="1.5" fill="currentColor" />
      <circle cx="15" cy="10" r="1.5" fill="currentColor" />
    </svg>
  `;
}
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
function renderBadge(label, modifier = "", extraAttributes = "") {
  return `<span class="card-badge ${modifier}" ${extraAttributes}>${escapeHtml(label)}</span>`;
}
function renderCardStatusIcon(icon, label, modifier = "") {
  return `
    <span class="bookmark-card__status ${modifier}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">
      ${renderIcon(icon)}
    </span>
  `;
}
function renderMetaStat(value, label, icon, options) {
  return `
    <div class="group-meta__stat ${options?.subdued ? "group-meta__stat--subdued" : ""}" aria-label="${escapeHtml(
    `${value} ${label}`
  )}" title="${escapeHtml(`${value} ${label}`)}">
      <span class="group-meta__stat-icon" aria-hidden="true">${renderIcon(icon)}</span>
      <strong>${value}</strong>
    </div>
  `;
}
function renderCard(card, group, canDrag, showNotes, showUrls, options) {
  const accent = computeCardAccent(card, group);
  const thumbnailUrl = resolveAssetUrl(card.thumbnailUrl);
  const host = compactUrlLabel(card.url);
  const favicon = card.url.startsWith("http") ? getFaviconUrl(card.url, 32) : "";
  const groupBadge = options?.showSearchContext && group ? renderBadge(group.name, "card-badge--group") : "";
  const tagBadge = card.tag ? options?.enableTagFilters ? renderBadge(
    card.tag,
    "card-badge--interactive",
    `data-action="filter-tag" data-tag="${escapeHtml(card.tag)}" title="Filter this group by ${escapeHtml(card.tag)}"`
  ) : renderBadge(card.tag) : "";
  const badgesHtml = [groupBadge, tagBadge].filter(Boolean).join("");
  const statusIconsHtml = [
    card.pinned ? renderCardStatusIcon("pin", "Pinned bookmark", "bookmark-card__status--pinned") : "",
    card.source === "managed" ? renderCardStatusIcon("managed", "Managed bookmark", "bookmark-card__status--managed") : "",
    card.locked ? renderCardStatusIcon("lock", "Locked bookmark", "bookmark-card__status--locked") : ""
  ].filter(Boolean).join("");
  const dragHandle = canDrag ? `<span class="card-handle" aria-hidden="true">::</span>` : "";
  const isReadOnly = card.source === "managed";
  const menuHtml = `
    <details class="card-menu" ${isReadOnly ? "data-locked='true'" : ""}>
      <summary class="card-menu__toggle" aria-label="Card actions" data-tooltip="More">${renderIcon("overflow")}</summary>
      <div class="card-menu__panel">
        ${isReadOnly ? `<p class="card-menu__note">This company card is read-only here. Open it or copy it into your personal deck.</p>` : ""}
        <button type="button" data-action="open-card-new" data-card-id="${card.id}">Open in new tab</button>
        <button type="button" data-action="duplicate-card" data-card-id="${card.id}">${isReadOnly ? "Copy to personal" : "Duplicate"}</button>
        <button type="button" data-action="edit-card" data-card-id="${card.id}" ${isReadOnly ? "disabled" : ""}>Edit</button>
        <button type="button" data-action="delete-card" data-card-id="${card.id}" ${isReadOnly ? "disabled" : ""}>Delete</button>
      </div>
    </details>
  `;
  return `
    <article
      class="bookmark-card ${card.pinned ? "bookmark-card--pinned" : ""} ${isReadOnly ? "bookmark-card--locked" : ""}"
      data-card-id="${card.id}"
      data-group-id="${card.groupId}"
      draggable="${canDrag}"
      style="--card-accent:${accent}"
    >
      <button type="button" class="bookmark-card__surface" data-action="open-card" data-card-id="${card.id}">
        ${statusIconsHtml ? `<div class="bookmark-card__status-stack">${statusIconsHtml}</div>` : ""}
        <div class="bookmark-card__media ${thumbnailUrl ? "" : "bookmark-card__media--fallback"}">
          <div class="bookmark-card__media-stage">
            ${thumbnailUrl ? `<img src="${escapeHtml(thumbnailUrl)}" alt="" loading="lazy" />` : `
                  <div class="bookmark-card__fallback">
                    <div class="bookmark-card__fallback-mark">${escapeHtml(card.title.slice(0, 1).toUpperCase())}</div>
                    <div class="bookmark-card__fallback-bars"></div>
                  </div>
                `}
          </div>
        </div>
        <div class="bookmark-card__body">
          ${badgesHtml ? `<div class="bookmark-card__badges">${badgesHtml}</div>` : ""}
          <h3>${escapeHtml(card.title)}</h3>
          ${showNotes && card.note ? `<p class="bookmark-card__note">${escapeHtml(card.note)}</p>` : ""}
        </div>
      </button>
      <footer class="bookmark-card__footer">
        <div class="bookmark-card__meta ${showUrls ? "" : "bookmark-card__meta--minimal"}">
          ${showUrls ? `${favicon ? `<img class="bookmark-card__favicon" src="${favicon}" alt="" />` : ""}<span class="bookmark-card__host">${escapeHtml(host)}</span>` : ""}
        </div>
        <div class="bookmark-card__actions">
          ${dragHandle}
          <button
            type="button"
            class="card-open-alt"
            data-action="open-card-new"
            data-card-id="${card.id}"
            aria-label="Open in new tab"
            title="Open in new tab"
            data-tooltip="New tab"
          >
            ${renderIcon("external-link")}
          </button>
          ${menuHtml}
        </div>
      </footer>
    </article>
  `;
}
function renderQuickAddTile(activeGroup) {
  const activeGroupLabel = activeGroup?.name || "Current group";
  return `
    <button
      type="button"
      class="bookmark-card bookmark-card--composer"
      data-action="new-card"
      aria-label="Add a bookmark to ${escapeHtml(activeGroupLabel)}"
      ${activeGroup ? `style="--card-accent:${activeGroup.accentColor}"` : ""}
    >
      <div class="bookmark-card__composer-head">
        <div class="bookmark-card__composer-mark">+</div>
        <div class="bookmark-card__composer-group">
          <p class="eyebrow">Quick add</p>
          <strong>${escapeHtml(activeGroupLabel)}</strong>
        </div>
      </div>
      <div class="bookmark-card__composer-copy">
        <h3>Add a bookmark</h3>
        <p>Paste a link, add a note, or attach an image without leaving your current group.</p>
      </div>
      <div class="bookmark-card__composer-footer">
        <span>Paste a link anywhere</span>
        <span>Press N</span>
      </div>
    </button>
  `;
}
function renderAnnouncement(banner) {
  if (!banner) {
    return "";
  }
  return `
    <div class="announcement-banner announcement-banner--${banner.tone}">
      <div>
        <p class="eyebrow">Announcement</p>
        <p class="announcement-banner__text">${escapeHtml(banner.text)}</p>
      </div>
      <div class="announcement-banner__actions">
        ${banner.ctaUrl && banner.ctaLabel ? `<button type="button" class="ghost-button" data-action="open-banner-link" data-url="${escapeHtml(
    banner.ctaUrl
  )}">${escapeHtml(banner.ctaLabel)}</button>` : ""}
        ${banner.dismissible ? `<button type="button" class="ghost-button" data-action="dismiss-banner" data-banner-id="${banner.id}">Dismiss</button>` : ""}
      </div>
    </div>
  `;
}
function renderWorkspaceNoticeAction(action, emphasis) {
  const attributes = action.sectionId ? ` data-section-id="${escapeHtml(action.sectionId)}"` : "";
  const className = emphasis === "primary" ? "primary-button" : "ghost-button";
  return `<button type="button" class="${className}" data-action="${escapeHtml(action.action)}"${attributes}>${escapeHtml(action.label)}</button>`;
}
function renderWorkspaceNotice(notice) {
  if (!notice) {
    return "";
  }
  return `
    <div class="announcement-banner announcement-banner--${notice.tone} announcement-banner--system">
      <div class="announcement-banner__content">
        <p class="eyebrow">${escapeHtml(notice.eyebrow)}</p>
        <p class="announcement-banner__title">${escapeHtml(notice.title)}</p>
        <p class="announcement-banner__text">${escapeHtml(notice.text)}</p>
      </div>
      <div class="announcement-banner__actions">
        ${notice.primaryAction ? renderWorkspaceNoticeAction(notice.primaryAction, "primary") : ""}
        ${notice.secondaryAction ? renderWorkspaceNoticeAction(notice.secondaryAction, "secondary") : ""}
      </div>
    </div>
  `;
}
function renderSearchLaunchers(query, matchCount, launchers, topMatch) {
  if (!query.trim() || !launchers.length) {
    return "";
  }
  const defaultLauncher = launchers.find((item) => item.isDefault) || launchers[0];
  const secondaryLaunchers = launchers.filter((item) => item.id !== defaultLauncher.id);
  const summary = matchCount > 0 ? `${matchCount} deck match${matchCount === 1 ? "" : "es"}` : "No deck matches yet";
  return `
    <div class="search-launcher-shell">
      <div class="search-launcher-shell__summary">
        <span class="status-chip">${escapeHtml(summary)}</span>
        <p>Keep filtering locally, open the strongest deck hit, or send the same query to the web without leaving this board.</p>
      </div>
      <div class="search-launcher-shell__primary" role="group" aria-label="Search actions">
        ${topMatch ? `
              <button
                type="button"
                class="search-launcher-button search-launcher-button--result"
                data-action="open-card"
                data-card-id="${topMatch.cardId}"
              >
                <strong>Open top match</strong>
                <span>${escapeHtml(topMatch.title)}</span>
                <span class="search-launcher-button__meta">${escapeHtml(topMatch.subtitle)}</span>
              </button>
            ` : ""}
        <button
          type="button"
          class="search-launcher-button search-launcher-button--default"
          data-action="search-web"
          data-engine-id="${defaultLauncher.id}"
        >
          <strong>Search ${escapeHtml(defaultLauncher.title)}</strong>
          <span>${escapeHtml(defaultLauncher.host)}</span>
          <span class="search-launcher-button__meta">Press Enter to search the web for "${escapeHtml(query)}"</span>
        </button>
      </div>
      ${secondaryLaunchers.length ? `
            <div class="search-launcher-shell__actions" role="group" aria-label="Other web search engines">
              ${secondaryLaunchers.map(
    (launcher) => `
                    <button
                      type="button"
                      class="search-launcher-chip"
                      data-action="search-web"
                      data-engine-id="${launcher.id}"
                    >
                      ${escapeHtml(launcher.title)}
                    </button>
                  `
  ).join("")}
            </div>
          ` : ""}
    </div>
  `;
}
function renderGroupMeta(activeGroup, _visibleCards, searchQuery) {
  if (!activeGroup && !searchQuery) {
    return "";
  }
  if (searchQuery) {
    return `
      <div class="group-meta__primary">
        <div class="group-meta__title-wrap">
          <p class="eyebrow">Search results</p>
          <h2 class="group-meta__title">${escapeHtml(searchQuery)}</h2>
        </div>
        <p class="group-meta__copy">Search narrows across every personal and managed bookmark without leaving the current tab.</p>
      </div>
    `;
  }
  return "";
}
function renderGroupStats(visibleCards, searchQuery) {
  const visibleCardCount = visibleCards.length;
  const pinnedCount = visibleCards.filter((card) => card.pinned).length;
  const countLabel = searchQuery ? visibleCardCount === 1 ? "match" : "matches" : visibleCardCount === 1 ? "link" : "links";
  if (!visibleCardCount && !searchQuery) {
    return "";
  }
  return `
    ${renderMetaStat(visibleCardCount, countLabel, "cards")}
    ${renderMetaStat(pinnedCount, "pinned", "pin", {
    subdued: pinnedCount === 0
  })}
  `;
}
function renderGroupToolbar(activeGroup, visibleCards, searchQuery) {
  if (!activeGroup && !searchQuery) {
    return "";
  }
  if (searchQuery) {
    return `
      <div class="group-actions">
        <div class="group-actions__row group-actions__row--single">
          <button type="button" class="ghost-button group-actions__button" data-action="clear-search">Clear search</button>
        </div>
        <div class="group-actions__row group-actions__row--single">
          <button type="button" class="ghost-button group-actions__button group-actions__button--accent" data-action="new-group">New group</button>
        </div>
      </div>
    `;
  }
  const editButton = activeGroup.source === "personal" ? `
        <button
          type="button"
          class="ghost-button group-actions__button"
          data-action="edit-group"
          data-group-id="${activeGroup.id}"
        >
          Edit group
        </button>
      ` : "";
  const actionRowClass = editButton ? "group-actions__row" : "group-actions__row group-actions__row--single";
  return `
    <div class="group-actions">
      <div class="${actionRowClass}">
        <button type="button" class="ghost-button group-actions__button group-actions__button--accent" data-action="new-group">
          New group
        </button>
        ${editButton}
      </div>
      <div class="group-actions__row group-actions__row--single">
        <button type="button" class="ghost-button group-actions__button" data-action="open-group-all" data-group-id="${activeGroup.id}">
          Open all
        </button>
      </div>
    </div>
  `;
}
function renderGroupTabs(groups, activeGroupId, highlightedDropGroupId, options) {
  const tabs = groups.map((group) => {
    const classes = [
      "group-tab",
      group.id === activeGroupId ? "group-tab--active" : "",
      highlightedDropGroupId === group.id ? "group-tab--drop-target" : ""
    ].filter(Boolean).join(" ");
    return `
        <button
          type="button"
          class="${classes}"
          data-group-id="${group.id}"
          style="--group-accent:${group.accentColor};--group-accent-ink:${getAccentInk(group.accentColor)}"
          role="tab"
          aria-selected="${group.id === activeGroupId}"
          aria-label="${escapeHtml(
      `${group.name}${group.pinned ? ", pinned" : ""}${group.source === "managed" ? ", company managed" : ""}${group.locked ? ", locked" : ""}`
    )}"
        >
          <span class="group-tab__swatch" style="background:${group.accentColor}"></span>
          <span class="group-tab__label">${escapeHtml(group.name)}</span>
          ${group.pinned ? `<span class="group-tab__meta group-tab__meta--icon group-tab__meta--pin" title="Pinned">${renderIcon("pin")}</span>` : ""}
          ${group.source === "managed" ? `<span class="group-tab__meta group-tab__meta--icon group-tab__meta--managed" title="Company managed">${renderIcon("managed")}</span>` : ""}
          ${group.locked ? `<span class="group-tab__meta group-tab__meta--icon group-tab__meta--locked" title="Locked">${renderIcon("lock")}</span>` : ""}
        </button>
      `;
  }).join("");
  return tabs;
}
function renderRecentStrip(cards, groups, style = "full", options) {
  const tags = options?.tags || [];
  if (!cards.length && !tags.length) {
    return "";
  }
  const groupById = new Map(groups.map((group) => [group.id, group]));
  return `
    <div class="recent-strip__rail recent-strip__rail--${style} ${tags.length ? "recent-strip__rail--with-filters" : ""}">
      <div class="recent-strip__intro">
        <p class="eyebrow">Recently used</p>
        <h2>Pick up where you left off</h2>
      </div>
      ${cards.map((card) => {
    const group = groupById.get(card.groupId);
    const accent = computeCardAccent(card, group);
    const thumbnailUrl = resolveAssetUrl(card.thumbnailUrl);
    const favicon = card.url.startsWith("http") ? getFaviconUrl(card.url, 32) : "";
    const mediaMarkup = thumbnailUrl ? `<img src="${escapeHtml(thumbnailUrl)}" alt="" loading="lazy" />` : favicon ? `<img class="recent-card__favicon" src="${favicon}" alt="" />` : `<span class="recent-card__thumb-mark">${escapeHtml(card.title.slice(0, 1).toUpperCase())}</span>`;
    return `
            <button
              type="button"
              class="recent-card"
              data-action="open-card"
              data-card-id="${card.id}"
              style="--recent-accent:${accent}"
            >
              <span class="recent-card__thumb ${thumbnailUrl ? "" : "recent-card__thumb--fallback"}">
                ${mediaMarkup}
              </span>
              <span class="recent-card__content">
                <span class="recent-card__title">${escapeHtml(card.title)}</span>
                <span class="recent-card__meta">${escapeHtml(group?.name || "Group")} &middot; ${escapeHtml(compactUrlLabel(card.url))}</span>
              </span>
            </button>
          `;
  }).join("")}
      ${tags.length ? `
            <aside
              class="recent-strip__filters ${options?.activeTag ? "recent-strip__filters--active" : ""}"
              aria-label="Tag filters for the active group"
              title="Filter ${escapeHtml(options?.activeGroupName || "this group")} by tag"
            >
              <div
                class="recent-strip__chips"
                role="group"
                aria-label="Filter ${escapeHtml(options?.activeGroupName || "this group")} by tag"
              >
                <button
                  type="button"
                  class="recent-strip__chip ${options?.activeTag ? "" : "recent-strip__chip--active"}"
                  data-action="clear-tag-filter"
                >
                  All
                </button>
                ${tags.map(
    (tag) => `
                      <button
                        type="button"
                        class="recent-strip__chip ${options?.activeTag === tag.label ? "recent-strip__chip--active" : ""}"
                        data-action="filter-tag"
                        data-tag="${escapeHtml(tag.label)}"
                      >
                        <span>${escapeHtml(tag.label)}</span>
                        <strong>${tag.count}</strong>
                      </button>
                    `
  ).join("")}
              </div>
            </aside>
          ` : ""}
    </div>
  `;
}
function renderCardGrid(cards, groups, options) {
  const groupById = new Map(groups.map((group) => [group.id, group]));
  if (!cards.length && !options.showQuickAddTile) {
    return "";
  }
  const cardsHtml = cards.map(
    (card) => renderCard(
      card,
      groupById.get(card.groupId),
      options.canDragCards && card.source === "personal",
      options.showNotes,
      options.showUrls,
      {
        showSearchContext: Boolean(options.searchQuery),
        enableTagFilters: options.enableTagFilters
      }
    )
  ).join("");
  return options.showQuickAddTile ? `${cardsHtml}${renderQuickAddTile(options.activeGroup)}` : cardsHtml;
}
function renderEmptyState(activeGroup, searchQuery, activeTagFilter) {
  if (searchQuery) {
    return `
      <div class="empty-panel">
        <p class="eyebrow">No matches</p>
        <h2>Nothing matched "${escapeHtml(searchQuery)}"</h2>
        <p>Try another keyword, clear the current search, or open the command palette to jump straight to a group or action.</p>
        <div class="empty-panel__actions">
          <button type="button" class="ghost-button" data-action="clear-search">Clear search</button>
          <button type="button" class="ghost-button" data-action="show-palette">Open command palette</button>
        </div>
      </div>
    `;
  }
  if (activeTagFilter) {
    return `
      <div class="empty-panel">
        <p class="eyebrow">No cards for this tag</p>
        <h2>${escapeHtml(activeGroup?.name || "This group")} has no visible cards tagged "${escapeHtml(activeTagFilter)}"</h2>
        <p>Try another tag, clear the current filter, or add a fresh bookmark with this tag to keep the group tidy.</p>
        <div class="empty-panel__actions">
          <button type="button" class="ghost-button" data-action="clear-tag-filter">Show all cards</button>
          ${activeGroup?.source === "personal" ? `<button type="button" class="primary-button" data-action="new-card">Add bookmark</button>` : ""}
        </div>
      </div>
    `;
  }
  return `
    <div class="empty-panel">
      <p class="eyebrow">${activeGroup?.source === "managed" ? "Managed group" : "Empty group"}</p>
      <h2>${escapeHtml(activeGroup?.name || "This group")} is ready for bookmarks</h2>
      <p>Add your first card, import browser bookmarks, or keep the space intentionally clean for focus work.</p>
      <div class="empty-panel__actions">
        ${activeGroup?.source === "personal" ? `<button type="button" class="primary-button" data-action="new-card">Add bookmark</button>` : ""}
        <button type="button" class="ghost-button" data-action="jump-section" data-section-id="data">Import bookmarks</button>
      </div>
    </div>
  `;
}
function renderCommandPalette(items, query, selectedIndex, showTips) {
  const typeLabel = (type) => {
    switch (type) {
      case "bookmark":
        return "Bookmark";
      case "group":
        return "Group";
      default:
        return "Action";
    }
  };
  return `
    <div class="palette-shell">
      <div class="palette-shell__search">
        <input id="command-palette-input" type="search" value="${escapeHtml(query)}" placeholder="Search bookmarks, groups, and commands" />
      </div>
      <div class="palette-shell__results" role="listbox">
        ${items.length ? items.map((item, index) => {
    const selected = index === selectedIndex;
    return `
                    <button
                      type="button"
                      class="palette-item ${selected ? "palette-item--selected" : ""}"
                      data-action="palette-select"
                      data-palette-index="${index}"
                      role="option"
                      aria-selected="${selected}"
                    >
                      <span class="palette-item__type">${escapeHtml(typeLabel(item.type))}</span>
                      <span class="palette-item__body">
                        <strong>${escapeHtml(item.title)}</strong>
                        ${item.subtitle ? `<span>${escapeHtml(item.subtitle)}</span>` : ""}
                      </span>
                    </button>
                  `;
  }).join("") : `<div class="palette-empty">Nothing matched. Try a different keyword.</div>`}
      </div>
      ${showTips ? `
            <div class="palette-shell__footer">
              <span>Enter to launch</span>
              <span>Up and Down to move</span>
              <span>Esc to close</span>
              <span>Paste a URL to quick-add</span>
            </div>
          ` : ""}
    </div>
  `;
}
function renderCardEditorDialog(params) {
  const card = params.card;
  const initial = params.initial || {};
  const title = card?.title || initial.title || "";
  const url = card?.url || initial.url || "";
  const note = card?.note || initial.note || "";
  const tag = card?.tag || initial.tag || "";
  const accentColor = card?.accentColor || initial.accentColor || params.groups[0]?.accentColor || DEFAULT_ACCENT;
  const thumbnailUrl = card?.thumbnailUrl || initial.thumbnailUrl || "";
  const thumbnailMode = card?.thumbnailMode || initial.thumbnailMode || "none";
  const groupId = card?.groupId || initial.groupId || params.groups[0]?.id || "";
  const openMode = card?.openMode || initial.openMode || "current";
  const pinned = card?.pinned || initial.pinned || false;
  return `
    <form method="dialog" class="dialog-shell" id="card-editor-form">
      <header class="dialog-shell__header">
        <div>
          <p class="eyebrow">Bookmark ${params.mode}</p>
          <h2>${params.mode === "create" ? "Add a new bookmark" : "Edit bookmark"}</h2>
          <p>Keep cards rich and local-first. Leave the title blank for a faster save, or fetch metadata from the URL when you want a fuller card.</p>
        </div>
        <button type="button" class="ghost-button" data-action="close-dialog">Close</button>
      </header>

      <div class="field-grid">
        <div class="field">
          <label for="card-title">Title</label>
          <input
            id="card-title"
            name="title"
            maxlength="90"
            value="${escapeHtml(title)}"
            placeholder="Optional title. Leave blank to use the site name."
          />
        </div>
        <div class="field">
          <label for="card-url">URL</label>
          <input id="card-url" name="url" type="url" required value="${escapeHtml(url)}" placeholder="https://example.com" />
        </div>
      </div>

      <div class="field-grid">
        <div class="field">
          <label for="card-group">Group</label>
          <select id="card-group" name="groupId">
            ${params.groups.map(
    (group) => `<option value="${group.id}" ${group.id === groupId ? "selected" : ""}>${escapeHtml(group.name)}</option>`
  ).join("")}
          </select>
        </div>
        <div class="field">
          <label for="card-tag">Tag</label>
          <input id="card-tag" name="tag" maxlength="36" value="${escapeHtml(tag)}" placeholder="Optional tag" />
        </div>
        <div class="field">
          <label for="card-color">Accent color</label>
          <input id="card-color" name="accentColor" type="color" value="${escapeHtml(accentColor)}" />
        </div>
      </div>

      <div class="field-grid">
        <div class="field">
          <label for="card-thumbnail-url">Thumbnail URL</label>
          <input
            id="card-thumbnail-url"
            name="thumbnailUrl"
            value="${escapeHtml(thumbnailUrl)}"
            placeholder="data:image/... or approved internal URL"
          />
        </div>
        <div class="field">
          <label for="card-thumbnail-file">Thumbnail upload</label>
          <input id="card-thumbnail-file" name="thumbnailFile" type="file" accept="image/*" />
        </div>
        <div class="field">
          <label for="card-open-mode">Default open mode</label>
          <select id="card-open-mode" name="openMode">
            <option value="current" ${openMode === "current" ? "selected" : ""}>Open in current tab</option>
            <option value="new" ${openMode === "new" ? "selected" : ""}>Open in new tab</option>
          </select>
        </div>
      </div>

      <div class="field--wide">
        <label for="card-note">Note</label>
        <textarea id="card-note" name="note" maxlength="400" placeholder="Optional note for context or reminders">${escapeHtml(
    note
  )}</textarea>
      </div>

      <section class="preview-fetch-panel">
        <div class="preview-fetch-panel__copy">
          <p class="eyebrow">Preview assist</p>
          <h3>Fetch page metadata</h3>
          <p>Use the entered URL to fill missing title, note, and preview image. The image is stored locally after fetch.</p>
        </div>
        <div class="preview-fetch-panel__actions">
          <button type="button" id="fetch-url-preview-button" class="ghost-button" data-action="fetch-url-preview">Fetch preview from URL</button>
          <button type="button" class="ghost-button" data-action="clear-thumbnail">Clear image</button>
        </div>
        <div class="preview-fetch-panel__preview" id="card-thumbnail-preview">
          ${thumbnailUrl ? `<img src="${escapeHtml(thumbnailUrl)}" alt="" />` : `<div class="preview-fetch-panel__placeholder">No thumbnail stored yet</div>`}
        </div>
        <div id="preview-fetch-status" class="dialog-note">
          This is explicit and user-triggered only. Remote image URLs are imported locally when you save, so DeckDuck does not keep hotlinking them afterward.
        </div>
      </section>

      <div class="inline-row">
        <label class="toggle-row">
          <input type="checkbox" name="pinned" ${pinned ? "checked" : ""} />
          Pin to the top of the group
        </label>
        <input type="hidden" name="thumbnailMode" value="${escapeHtml(thumbnailMode)}" />
      </div>

      <div id="duplicate-warning" class="dialog-note ${params.duplicateMessage ? "dialog-note--warning" : ""}">
        ${params.duplicateMessage ? escapeHtml(params.duplicateMessage) : "No duplicate links detected."}
      </div>

      <footer class="dialog-shell__actions">
        <button type="button" class="ghost-button" data-action="close-dialog">Cancel</button>
        <button type="submit" class="primary-button">${params.mode === "create" ? "Create bookmark" : "Save bookmark"}</button>
      </footer>
    </form>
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

// src/newtab/main.ts
var viewTransitionDocument = document;
var OPEN_ALL_CONFIRM_THRESHOLD = 5;
var DeckDuckNewTabApp = class {
  service = new DeckDuckDataService();
  ui = {
    searchQuery: "",
    paletteQuery: "",
    paletteSelectedIndex: 0,
    groupsExpanded: false
  };
  toastStack;
  toastHost;
  recentVisibleCount = -1;
  thumbnailPreviewRequestId = 0;
  topFrame = document.querySelector(".top-frame");
  groupRail = document.querySelector(".group-rail");
  brandMark = document.querySelector(".brand-mark");
  searchInput = document.querySelector("#quick-search-input");
  searchLaunchers = document.querySelector("#search-launchers");
  announcementSlot = document.querySelector("#announcement-slot");
  brandBadge = document.querySelector("#brand-badge");
  brandCopy = document.querySelector(".brand-mark__copy");
  brandEyebrow = document.querySelector("#brand-eyebrow");
  brandTitle = document.querySelector("#brand-title");
  brandSubcopy = document.querySelector("#brand-subcopy");
  groupMeta = document.querySelector("#group-meta");
  groupStats = document.querySelector("#group-stats");
  groupToolbar = document.querySelector("#group-toolbar");
  groupTabs = document.querySelector("#group-tabs");
  recentStrip = document.querySelector("#recent-strip");
  emptyState = document.querySelector("#grid-empty-state");
  cardGrid = document.querySelector("#card-grid");
  backgroundImage = document.querySelector("#background-image");
  backgroundVeil = document.querySelector("#background-veil");
  cardDialog = document.querySelector("#card-editor");
  groupDialog = document.querySelector("#group-editor");
  confirmDialog = document.querySelector("#confirm-dialog");
  paletteDialog = document.querySelector("#command-palette");
  onboardingDialog = document.querySelector("#onboarding-dialog");
  async init() {
    this.renderLoadingState();
    await this.service.init();
    this.service.subscribe(() => this.render());
    this.bindEvents();
    this.render();
    if (!this.service.getState().personal.onboarding.completed) {
      this.showOnboarding();
    }
    void this.refreshManagedContent(false);
  }
  bindEvents() {
    document.addEventListener("click", (event) => void this.handleClick(event));
    document.addEventListener("input", (event) => void this.handleInput(event));
    document.addEventListener("change", (event) => void this.handleChange(event));
    document.addEventListener("submit", (event) => void this.handleSubmit(event));
    document.addEventListener("keydown", (event) => void this.handleKeydown(event));
    document.addEventListener("paste", (event) => void this.handlePaste(event));
    document.addEventListener("dragstart", (event) => this.handleDragStart(event));
    document.addEventListener("dragover", (event) => this.handleDragOver(event));
    document.addEventListener("drop", (event) => void this.handleDrop(event));
    document.addEventListener("dragend", () => this.resetDragState());
    window.addEventListener("resize", () => this.handleResize());
  }
  get state() {
    return this.service.getState();
  }
  get activeGroupId() {
    const groups = getAllGroups(this.state);
    const preferredGroupId = this.ui.overrideActiveGroupId || this.state.personal.preferences.lastActiveGroupId;
    if (preferredGroupId && groups.some((group) => group.id === preferredGroupId)) {
      return preferredGroupId;
    }
    return groups[0]?.id;
  }
  get activeGroup() {
    return getGroupById(this.state, this.activeGroupId);
  }
  renderLoadingState() {
    const template = document.querySelector("#loading-template");
    if (this.emptyState && template) {
      this.emptyState.replaceChildren(template.content.cloneNode(true));
    }
  }
  transition(callback) {
    if (typeof viewTransitionDocument.startViewTransition === "function") {
      viewTransitionDocument.startViewTransition(callback);
      return;
    }
    callback();
  }
  render() {
    const state = this.state;
    const managedPayload = getEffectiveManagedPayload(state);
    const groups = getAllGroups(state);
    const groupTabLayout = this.getVisibleGroupTabs(groups);
    const activeGroup = this.activeGroup;
    const searchQuery = this.ui.searchQuery.trim();
    const recentStripStyle = state.personal.preferences.recentStripStyle;
    const isFocusMode = state.personal.preferences.focusMode;
    const searchLauncherItems = this.getSearchLauncherItems();
    const searchResults = searchQuery ? this.service.search(searchQuery) : [];
    const allActiveGroupCards = !searchQuery && activeGroup ? getCardsForGroup(state, activeGroup.id) : [];
    const tagFilters = !searchQuery && !isFocusMode && recentStripStyle !== "hidden" && state.personal.preferences.recentSectionEnabled && activeGroup ? this.getTagFiltersForGroup(activeGroup.id) : [];
    const normalizedActiveTagFilter = tagFilters.length && this.ui.activeTagFilter ? tagFilters.find((tag) => this.tagsMatch(tag.label, this.ui.activeTagFilter))?.label : void 0;
    if (this.ui.activeTagFilter && !normalizedActiveTagFilter) {
      this.ui.activeTagFilter = void 0;
    } else if (normalizedActiveTagFilter && this.ui.activeTagFilter !== normalizedActiveTagFilter) {
      this.ui.activeTagFilter = normalizedActiveTagFilter;
    }
    const activeTagFilter = this.ui.activeTagFilter;
    const visibleCards = searchQuery ? searchResults.map((result) => result.card) : activeTagFilter ? allActiveGroupCards.filter((card) => this.cardMatchesTag(card, activeTagFilter)) : allActiveGroupCards;
    const topSearchMatch = searchResults[0] ? {
      cardId: searchResults[0].card.id,
      title: searchResults[0].card.title,
      subtitle: `${searchResults[0].group?.name || "Group"} - ${compactUrlLabel(searchResults[0].card.url)}`
    } : void 0;
    const allRecentCards = !searchQuery && recentStripStyle !== "hidden" && state.personal.preferences.recentSectionEnabled && !isFocusMode ? getRecentCards(state) : [];
    const recentCards = allRecentCards.slice(
      0,
      this.resolveVisibleRecentCardCount(allRecentCards.length, recentStripStyle, Boolean(tagFilters.length))
    );
    const visibleBanner = shouldShowManagedContent(state) && managedPayload?.banner && (!managedPayload.banner.expiresAt || Date.parse(managedPayload.banner.expiresAt) > Date.now()) && !state.personal.preferences.dismissedBannerIds.includes(managedPayload.banner.id) ? managedPayload.banner : void 0;
    const workspaceNotice = isFocusMode ? void 0 : this.getWorkspaceNotice();
    const canDragCards = !searchQuery && activeGroup?.source === "personal";
    const showQuickAddTile = !searchQuery && activeGroup?.source === "personal" && !isFocusMode;
    const effectiveCardShape = getEffectiveCardShape(state);
    const effectiveCardSize = getEffectiveCardSize(state);
    const effectiveDensity = getEffectiveDensity(state);
    this.applyTheme();
    this.applyBranding();
    this.applyBackground();
    this.groupRail?.classList.toggle("group-rail--search", Boolean(searchQuery));
    document.body.dataset.cardShape = effectiveCardShape;
    document.body.dataset.cardSize = effectiveCardSize;
    document.body.dataset.density = effectiveDensity;
    document.body.dataset.maxCardsPerRow = state.personal.preferences.maxCardsPerRow;
    if (this.searchInput && this.searchInput.value !== this.ui.searchQuery && document.activeElement !== this.searchInput) {
      this.searchInput.value = this.ui.searchQuery;
    }
    if (this.searchLaunchers) {
      replaceHtml(this.searchLaunchers, renderSearchLaunchers(searchQuery, visibleCards.length, searchLauncherItems, topSearchMatch));
    }
    if (this.announcementSlot) {
      replaceHtml(
        this.announcementSlot,
        isFocusMode ? "" : `${renderWorkspaceNotice(workspaceNotice)}${renderAnnouncement(visibleBanner)}`
      );
    }
    if (this.groupMeta) {
      replaceHtml(this.groupMeta, renderGroupMeta(activeGroup, visibleCards, searchQuery));
    }
    if (this.groupStats) {
      replaceHtml(this.groupStats, renderGroupStats(visibleCards, searchQuery));
    }
    if (this.groupToolbar) {
      replaceHtml(this.groupToolbar, renderGroupToolbar(activeGroup, visibleCards, searchQuery));
    }
    if (this.groupTabs) {
      replaceHtml(
        this.groupTabs,
        renderGroupTabs(
          groupTabLayout.visibleGroups,
          this.activeGroupId,
          this.ui.highlightedDropGroupId,
          {
            canToggleOverflow: groupTabLayout.canToggleOverflow,
            groupsExpanded: this.ui.groupsExpanded,
            hiddenCount: groupTabLayout.hiddenCount
          }
        )
      );
    }
    if (this.recentStrip) {
      replaceHtml(
        this.recentStrip,
        recentCards.length || tagFilters.length ? renderRecentStrip(recentCards, groups, recentStripStyle === "slim" ? "slim" : "full", {
          tags: tagFilters,
          activeTag: activeTagFilter,
          activeGroupName: activeGroup?.name,
          filteredCount: visibleCards.length,
          totalGroupCardCount: allActiveGroupCards.length
        }) : ""
      );
    }
    if (this.cardGrid) {
      replaceHtml(
        this.cardGrid,
        visibleCards.length || showQuickAddTile ? renderCardGrid(visibleCards, groups, {
          activeGroup,
          searchQuery,
          canDragCards,
          showNotes: !isFocusMode && state.personal.preferences.showNotes,
          showUrls: state.personal.preferences.showUrls,
          showQuickAddTile,
          enableTagFilters: Boolean(tagFilters.length) && !searchQuery && !isFocusMode
        }) : ""
      );
    }
    if (this.emptyState) {
      replaceHtml(this.emptyState, visibleCards.length ? "" : renderEmptyState(activeGroup, searchQuery, activeTagFilter));
    }
    this.applyCardGridLayout(effectiveCardSize, effectiveDensity);
    this.recentVisibleCount = recentCards.length;
    document.body.classList.toggle("focus-mode", state.personal.preferences.focusMode);
  }
  handleResize() {
    const state = this.state;
    const searchQuery = this.ui.searchQuery.trim();
    const recentStripStyle = state.personal.preferences.recentStripStyle;
    const allRecentCards = !searchQuery && recentStripStyle !== "hidden" && state.personal.preferences.recentSectionEnabled && !state.personal.preferences.focusMode ? getRecentCards(state) : [];
    const hasTagFilters = Boolean(
      !searchQuery && !state.personal.preferences.focusMode && recentStripStyle !== "hidden" && state.personal.preferences.recentSectionEnabled && this.activeGroup && this.getTagFiltersForGroup(this.activeGroup.id).length
    );
    const nextRecentVisibleCount = this.resolveVisibleRecentCardCount(
      allRecentCards.length,
      recentStripStyle,
      hasTagFilters
    );
    if (nextRecentVisibleCount !== this.recentVisibleCount || hasTagFilters) {
      this.render();
      return;
    }
    if (getAllGroups(state).length > 7) {
      this.render();
      return;
    }
    this.applyCardGridLayout(getEffectiveCardSize(state), getEffectiveDensity(state));
  }
  resolveCardGridMinWidth(cardSize) {
    switch (cardSize) {
      case "compact":
        return 240;
      case "large":
        return 320;
      default:
        return 280;
    }
  }
  resolveCardGridGap(density) {
    switch (density) {
      case "comfortable":
        return 18;
      case "compact":
        return 12;
      default:
        return 14;
    }
  }
  applyCardGridLayout(cardSize, density) {
    if (!this.cardGrid) {
      return;
    }
    const rowLimit = this.state.personal.preferences.maxCardsPerRow;
    this.cardGrid.style.removeProperty("--card-grid-columns");
    if (rowLimit === "auto") {
      return;
    }
    if (window.matchMedia("(max-width: 760px)").matches) {
      this.cardGrid.style.setProperty("--card-grid-columns", "1");
      return;
    }
    const width = this.cardGrid.clientWidth;
    if (!width) {
      return;
    }
    const minWidth = this.resolveCardGridMinWidth(cardSize);
    const gap = this.resolveCardGridGap(density);
    const limit = Number(rowLimit);
    const fittedColumns = Math.floor((width + gap) / (minWidth + gap));
    const columns = Math.max(1, Math.min(limit, fittedColumns || 1));
    this.cardGrid.style.setProperty("--card-grid-columns", String(columns));
  }
  resolveVisibleRecentCardCount(totalCards, style, hasTagFilters = false) {
    if (!totalCards) {
      return 0;
    }
    if (style === "hidden") {
      return 0;
    }
    const railWidth = this.recentStrip?.clientWidth || 0;
    if (!railWidth) {
      return Math.min(totalCards, 4);
    }
    const gap = style === "slim" ? 10 : 12;
    const introWidth = style === "slim" ? window.matchMedia("(max-width: 760px)").matches ? Math.min(220, railWidth) : 224 : window.matchMedia("(max-width: 760px)").matches ? Math.min(280, railWidth) : 272;
    const filterWidth = hasTagFilters ? window.matchMedia("(max-width: 920px)").matches ? Math.min(railWidth, 268) : 236 : 0;
    const preferredCardWidth = style === "slim" ? Math.max(184, Math.min(220, window.innerWidth * 0.18)) : Math.max(220, Math.min(248, window.innerWidth * 0.21));
    const safetyBuffer = 8;
    const availableWidth = Math.max(0, railWidth - introWidth - gap - filterWidth - (filterWidth ? gap : 0) - safetyBuffer);
    const visibleCount = Math.floor((availableWidth + gap) / (preferredCardWidth + gap));
    return Math.max(0, Math.min(totalCards, visibleCount));
  }
  applyTheme() {
    const themeMode = this.state.personal.preferences.themeMode;
    const resolvedTheme = themeMode === "system" ? window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light" : themeMode;
    const accentColor = normalizeHexColor(getEffectiveAccentColor(this.state) || DEFAULT_ACCENT);
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.style.setProperty("--accent", accentColor);
    document.documentElement.style.setProperty("--accent-ink", getAccentInk(accentColor));
  }
  applyBranding() {
    if (!this.brandBadge || !this.brandCopy || !this.brandEyebrow || !this.brandTitle || !this.brandSubcopy) {
      return;
    }
    const branding = shouldShowManagedContent(this.state) ? getEffectiveManagedPayload(this.state)?.branding : void 0;
    const companyName = branding?.companyName?.trim();
    const companyLedBranding = Boolean(companyName);
    const usingDefaultDeckDuckLogo = !branding?.logoUrl;
    const brandLogoUrl = resolveAssetUrl(branding?.logoUrl || "assets/DeckDuckLogo.png");
    const collapseBrandCopy = !branding && usingDefaultDeckDuckLogo;
    this.brandEyebrow.hidden = companyLedBranding;
    this.brandEyebrow.textContent = branding ? "Company workspace" : "Work launchpad";
    this.brandTitle.textContent = companyLedBranding ? companyName : "DeckDuck";
    this.brandSubcopy.hidden = !companyLedBranding;
    this.brandSubcopy.textContent = companyLedBranding ? "Powered by DeckDuck" : "";
    this.brandCopy.classList.toggle("brand-mark__copy--visually-hidden", collapseBrandCopy);
    this.brandMark?.classList.toggle("brand-mark--logo-only", collapseBrandCopy);
    this.topFrame?.classList.toggle("top-frame--compact-brand", collapseBrandCopy);
    this.brandBadge.classList.toggle("brand-mark__badge--image", Boolean(brandLogoUrl));
    this.brandBadge.classList.toggle("brand-mark__badge--deckduck", Boolean(brandLogoUrl) && usingDefaultDeckDuckLogo);
    this.brandBadge.replaceChildren();
    if (brandLogoUrl) {
      const image = document.createElement("img");
      image.src = brandLogoUrl;
      image.alt = "";
      this.brandBadge.append(image);
      return;
    }
    this.brandBadge.textContent = branding ? getMonogram(branding.shortName || branding.companyName, "DD") : "DD";
  }
  applyBackground() {
    if (!this.backgroundImage || !this.backgroundVeil) {
      return;
    }
    const isDarkTheme = document.documentElement.dataset.theme === "dark";
    const personalWallpaper = this.state.personal.preferences.wallpaper;
    const managedWallpaper = getEffectiveManagedPayload(this.state)?.wallpaper;
    const prefersCompanyBranding = shouldShowManagedContent(this.state);
    const managedWallpaperConfig = managedWallpaper ? {
      mode: "managed",
      imageUrl: managedWallpaper.imageUrl,
      fit: managedWallpaper.fit || "cover",
      blur: managedWallpaper.blur ?? 8,
      dimness: managedWallpaper.dimness ?? 18,
      overlayOpacity: managedWallpaper.overlayOpacity ?? 0.22
    } : void 0;
    const wallpaper = prefersCompanyBranding && managedWallpaperConfig ? managedWallpaperConfig : personalWallpaper.imageUrl ? personalWallpaper : managedWallpaperConfig || personalWallpaper;
    if (wallpaper.imageUrl) {
      this.backgroundImage.style.backgroundImage = `url("${wallpaper.imageUrl}")`;
      this.backgroundImage.style.backgroundSize = wallpaper.fit;
      this.backgroundImage.style.filter = `blur(${wallpaper.blur}px) saturate(0.96)`;
      this.backgroundVeil.style.opacity = String(
        Math.min(
          0.94,
          Math.max(isDarkTheme ? 0.4 : 0.26, wallpaper.overlayOpacity + wallpaper.dimness / 100 + 0.04 + (isDarkTheme ? 0.1 : 0))
        )
      );
      document.body.dataset.hasWallpaper = "true";
    } else {
      this.backgroundImage.style.backgroundImage = "none";
      this.backgroundImage.style.filter = "none";
      this.backgroundVeil.style.opacity = isDarkTheme ? "0.42" : "0.18";
      document.body.dataset.hasWallpaper = "false";
    }
  }
  showPalette() {
    this.ui.paletteQuery = "";
    this.ui.paletteSelectedIndex = 0;
    this.renderPalette();
    this.paletteDialog?.showModal();
    this.paletteDialog?.querySelector("#command-palette-input")?.focus();
  }
  renderPalette() {
    if (!this.paletteDialog) {
      return;
    }
    const items = this.service.getPaletteItems(this.ui.paletteQuery);
    this.ui.paletteSelectedIndex = Math.max(0, Math.min(this.ui.paletteSelectedIndex, Math.max(items.length - 1, 0)));
    replaceHtml(
      this.paletteDialog,
      renderCommandPalette(
        items,
        this.ui.paletteQuery,
        this.ui.paletteSelectedIndex,
        this.state.personal.preferences.commandPaletteTips
      )
    );
  }
  closeDialog(dialog) {
    dialog?.close();
  }
  closeOpenCardMenus(except) {
    let closed = false;
    document.querySelectorAll(".card-menu[open]").forEach((menu) => {
      if (except && menu === except) {
        return;
      }
      menu.open = false;
      closed = true;
    });
    return closed;
  }
  async toggleFocusMode() {
    const nextFocusMode = !this.state.personal.preferences.focusMode;
    if (nextFocusMode) {
      this.ui.activeTagFilter = void 0;
    }
    await this.service.setPreferences({
      focusMode: nextFocusMode
    });
    this.showToast(
      nextFocusMode ? "Focus mode on" : "Focus mode off",
      nextFocusMode ? "Recents, group tools, notes, and quick add are tucked away. Press Esc to exit." : "Full context is visible again.",
      "success"
    );
  }
  openOptions(hash = "") {
    void chrome.tabs.create({
      url: chrome.runtime.getURL(`options.html${hash}`)
    });
  }
  getVisibleGroupTabs(groups) {
    return {
      visibleGroups: groups,
      hiddenCount: 0,
      canToggleOverflow: false
    };
  }
  normalizeTagValue(tag) {
    return tag.trim().toLocaleLowerCase();
  }
  tagsMatch(left, right) {
    if (!right) {
      return false;
    }
    return this.normalizeTagValue(left) === this.normalizeTagValue(right);
  }
  cardMatchesTag(card, tag) {
    if (!card.tag?.trim()) {
      return false;
    }
    return this.tagsMatch(card.tag, tag);
  }
  getTagFiltersForGroup(groupId) {
    const buckets = /* @__PURE__ */ new Map();
    getCardsForGroup(this.state, groupId).forEach((card) => {
      const label = card.tag?.trim();
      if (!label) {
        return;
      }
      const key = this.normalizeTagValue(label);
      const existing = buckets.get(key);
      if (existing) {
        existing.count += 1;
        return;
      }
      buckets.set(key, {
        label,
        count: 1
      });
    });
    return [...buckets.values()].sort((left, right) => {
      if (right.count !== left.count) {
        return right.count - left.count;
      }
      return left.label.localeCompare(right.label, void 0, { sensitivity: "base" });
    });
  }
  async activateGroup(groupId, options) {
    this.transition(() => {
      this.ui.overrideActiveGroupId = groupId;
      this.ui.activeTagFilter = options?.tagFilter;
      if (options?.clearSearch) {
        this.ui.searchQuery = "";
        if (this.searchInput) {
          this.searchInput.value = "";
        }
      }
      this.render();
    });
    await this.service.setLastActiveGroup(groupId);
    this.ui.overrideActiveGroupId = void 0;
  }
  async refreshManagedContent(force) {
    const effectiveSettings = getEffectiveManagedSettings(this.state);
    if (!isCompanyMode(this.state) || !effectiveSettings.enabled || !effectiveSettings.endpointUrl) {
      return;
    }
    try {
      const result = await this.service.refreshManagedConfig(force);
      if (result?.warnings.length) {
        this.showToast(
          force ? "Company content refreshed with warnings" : "Company content loaded with warnings",
          `${result.warnings.length} warning${result.warnings.length === 1 ? "" : "s"} skipped invalid company items.`,
          "warning"
        );
      }
    } catch (error) {
      console.warn("DeckDuck managed config load failed:", error);
    }
  }
  showOnboarding() {
    if (!this.onboardingDialog) {
      return;
    }
    replaceHtml(this.onboardingDialog, renderOnboardingDialog());
    this.onboardingDialog.showModal();
  }
  getWorkspaceNotice() {
    const state = this.state;
    const effectiveSettings = getEffectiveManagedSettings(state);
    const payload = getEffectiveManagedPayload(state);
    if (!isCompanyMode(state)) {
      return void 0;
    }
    if (effectiveSettings.status === "error") {
      return {
        eyebrow: "Company mode",
        title: "Company content could not be refreshed",
        text: effectiveSettings.lastError ? `${effectiveSettings.lastError} Personal bookmarks are still available locally.` : "DeckDuck could not load the latest company content. Personal bookmarks are still available locally.",
        tone: "warning",
        primaryAction: effectiveSettings.endpointUrl ? {
          label: "Refresh now",
          action: "refresh-managed"
        } : void 0,
        secondaryAction: {
          label: "Company settings",
          action: "jump-section",
          sectionId: "managed"
        }
      };
    }
    if (effectiveSettings.status === "loading") {
      return {
        eyebrow: "Company mode",
        title: "Refreshing company content",
        text: "DeckDuck is checking the approved company source while your personal launchpad stays available.",
        tone: "info",
        secondaryAction: {
          label: "Company settings",
          action: "jump-section",
          sectionId: "managed"
        }
      };
    }
    if (!payload && effectiveSettings.endpointUrl) {
      return {
        eyebrow: "Company mode",
        title: "Company source is saved but not loaded yet",
        text: "Refresh when you want DeckDuck to pull the latest company groups, branding, and announcements.",
        tone: "info",
        primaryAction: {
          label: "Refresh now",
          action: "refresh-managed"
        },
        secondaryAction: {
          label: "Company settings",
          action: "jump-section",
          sectionId: "managed"
        }
      };
    }
    if (!payload && !effectiveSettings.endpointUrl) {
      return {
        eyebrow: "Company mode",
        title: "No company source is connected",
        text: "DeckDuck is still running locally. Add an approved company source only when your organization gives you one.",
        tone: "info",
        primaryAction: {
          label: "Open company settings",
          action: "jump-section",
          sectionId: "managed"
        }
      };
    }
    return void 0;
  }
  getSearchLauncherItems() {
    const prefs = this.state.personal.preferences;
    return listSearchEngineDefinitions(prefs.enabledSearchEngines).map((engine) => ({
      id: engine.id,
      title: engine.title,
      host: engine.host,
      isDefault: engine.id === prefs.defaultSearchEngine
    }));
  }
  async openWebSearch(engineId, rawQuery) {
    const normalizedQuery = rawQuery.trim();
    if (!normalizedQuery) {
      this.searchInput?.focus();
      return;
    }
    const searchUrl = buildSearchEngineUrl(engineId, normalizedQuery);
    await chrome.tabs.create({ url: searchUrl });
    this.showToast(
      `Searching ${getSearchEngineDefinition(engineId).title}`,
      "DeckDuck stays open here while the results open in a new tab.",
      "success"
    );
  }
  hasOpenDialog() {
    return Boolean(
      this.cardDialog?.open || this.groupDialog?.open || this.confirmDialog?.open || this.paletteDialog?.open || this.onboardingDialog?.open
    );
  }
  createQuickAddInitial(rawUrl) {
    try {
      const url = normalizeUrl(rawUrl);
      return {
        title: compactUrlLabel(url),
        url,
        groupId: this.activeGroup?.source === "personal" ? this.activeGroup.id : this.state.personal.groups[0]?.id
      };
    } catch {
      return void 0;
    }
  }
  showCardEditor(card, options) {
    if (!this.cardDialog) {
      return;
    }
    const personalGroups = this.state.personal.groups;
    const initial = options?.initial || {};
    const duplicateTargetUrl = card?.url || initial.url;
    const duplicateMessage = duplicateTargetUrl && this.service.getDuplicates(duplicateTargetUrl, card?.id).length ? `Duplicate links found for ${compactUrlLabel(duplicateTargetUrl)}.` : void 0;
    this.cardDialog.dataset.mode = card ? "edit" : "create";
    this.cardDialog.dataset.cardId = card?.id || "";
    replaceHtml(this.cardDialog, renderCardEditorDialog({
      mode: card ? "edit" : "create",
      groups: personalGroups,
      card,
      initial: {
        groupId: this.activeGroup?.source === "personal" ? this.activeGroup.id : personalGroups[0]?.id,
        ...initial
      },
      duplicateMessage
    }));
    this.cardDialog.showModal();
    this.updateThumbnailPreview(card?.thumbnailUrl || initial.thumbnailUrl || "");
    this.updateFetchPreviewButtonState();
    this.setPreviewStatus(
      card?.thumbnailUrl ? "A thumbnail is already attached. Refresh it from the page URL if you want to replace it." : "If the page exposes metadata, DeckDuck can fill missing fields and store the image locally.",
      "info"
    );
    if (duplicateTargetUrl) {
      void this.updateDuplicateWarning(duplicateTargetUrl);
    }
    const focusField = options?.focusField || (card ? "title" : initial.url ? "title" : "url");
    this.cardDialog.querySelector(focusField === "url" ? "#card-url" : "#card-title")?.focus();
  }
  showGroupEditor(group) {
    if (!this.groupDialog) {
      return;
    }
    this.groupDialog.dataset.mode = group ? "edit" : "create";
    this.groupDialog.dataset.groupId = group?.id || "";
    replaceHtml(this.groupDialog, renderGroupEditorDialog({
      mode: group ? "edit" : "create",
      group,
      initial: group ? void 0 : {
        accentColor: this.state.personal.preferences.accentColor
      }
    }));
    this.groupDialog.showModal();
    this.groupDialog.querySelector("#group-name")?.focus();
  }
  showConfirm(title, body, confirmLabel, confirmAction, data, tone) {
    if (!this.confirmDialog) {
      return;
    }
    replaceHtml(this.confirmDialog, renderConfirmDialog({
      title,
      body,
      confirmLabel,
      confirmAction,
      data,
      tone
    }));
    this.confirmDialog.showModal();
  }
  async updateDuplicateWarning(inputValue) {
    const note = this.cardDialog?.querySelector("#duplicate-warning");
    if (!note) {
      return;
    }
    const currentCardId = this.cardDialog?.dataset.cardId || void 0;
    try {
      const duplicates = this.service.getDuplicates(inputValue, currentCardId);
      if (!duplicates.length) {
        note.textContent = "No duplicate links detected.";
        note.classList.remove("dialog-note--warning");
        return;
      }
      note.textContent = `Possible duplicates: ${duplicates.map((duplicate) => `${duplicate.title} (${duplicate.groupName || "Group"})`).join(", ")}`;
      note.classList.add("dialog-note--warning");
    } catch {
      note.textContent = "Enter a valid URL to check for duplicates.";
      note.classList.remove("dialog-note--warning");
    }
  }
  getCardEditorField(selector) {
    return this.cardDialog?.querySelector(selector) || null;
  }
  getToastHost() {
    if (this.cardDialog?.open) {
      return this.cardDialog;
    }
    if (this.groupDialog?.open) {
      return this.groupDialog;
    }
    if (this.confirmDialog?.open) {
      return this.confirmDialog;
    }
    if (this.paletteDialog?.open) {
      return this.paletteDialog;
    }
    if (this.onboardingDialog?.open) {
      return this.onboardingDialog;
    }
    return document.body;
  }
  ensureToastStack() {
    const host = this.getToastHost();
    if (!this.toastStack) {
      const stack = document.createElement("div");
      stack.className = "toast-stack";
      stack.setAttribute("aria-live", "polite");
      stack.setAttribute("aria-atomic", "true");
      this.toastStack = stack;
    }
    if (this.toastHost !== host || !this.toastStack.isConnected) {
      host.append(this.toastStack);
      this.toastHost = host;
    }
    this.toastStack.classList.toggle("toast-stack--dialog", host instanceof HTMLDialogElement);
    return this.toastStack;
  }
  showToast(title, detail, tone = "info", action) {
    const stack = this.ensureToastStack();
    const toast = document.createElement("div");
    toast.className = `toast${tone === "info" ? "" : ` toast--${tone}`}`;
    const heading = document.createElement("strong");
    heading.textContent = title;
    toast.append(heading);
    if (detail) {
      const body = document.createElement("span");
      body.textContent = detail;
      toast.append(body);
    }
    if (action) {
      const actionButton = document.createElement("button");
      actionButton.type = "button";
      actionButton.className = "toast__action";
      actionButton.textContent = action.label;
      actionButton.addEventListener("click", () => {
        void Promise.resolve(action.handler()).finally(() => {
          toast.classList.add("toast--leaving");
          window.setTimeout(() => toast.remove(), 180);
        });
      });
      toast.append(actionButton);
    }
    stack.append(toast);
    window.setTimeout(() => {
      toast.classList.add("toast--leaving");
      window.setTimeout(() => toast.remove(), 240);
    }, 3200);
  }
  async openQuickAddFromClipboard() {
    try {
      const clipboardText = (await navigator.clipboard.readText()).trim();
      const initial = this.createQuickAddInitial(clipboardText);
      if (!initial) {
        this.showToast("Clipboard did not contain a URL", "Copy a website link first, then try again.", "warning");
        return;
      }
      this.showCardEditor(void 0, {
        initial,
        focusField: "title"
      });
      this.showToast("Quick add ready", "Review the title or press Ctrl/Cmd + Enter to save.", "info");
    } catch {
      this.showToast("Clipboard access was blocked", "Copy a URL and paste anywhere on the page to quick-add it instead.", "warning");
    }
  }
  inferThumbnailMode(thumbnailUrl) {
    if (!thumbnailUrl.trim()) {
      return "none";
    }
    return thumbnailUrl.startsWith("data:") ? "upload" : "url";
  }
  isBundledThumbnailReference(thumbnailUrl) {
    const value = thumbnailUrl.trim();
    if (!value) {
      return false;
    }
    return value.startsWith("data:") || value.startsWith("chrome-extension://") || value.startsWith("images/") || value.startsWith("assets/") || value.startsWith("icons/") || value.startsWith("samples/");
  }
  resolveRemoteThumbnailUrl(thumbnailUrl, pageUrl) {
    const trimmedUrl = thumbnailUrl.trim();
    if (!trimmedUrl) {
      return "";
    }
    if (this.isBundledThumbnailReference(trimmedUrl)) {
      return trimmedUrl;
    }
    if (/^https?:\/\//i.test(trimmedUrl)) {
      return trimmedUrl;
    }
    if (trimmedUrl.startsWith("//")) {
      return `https:${trimmedUrl}`;
    }
    if (!pageUrl?.trim()) {
      throw new Error("Relative image URLs need a valid bookmark URL so DeckDuck can resolve and import them.");
    }
    return new URL(trimmedUrl, normalizeUrl(pageUrl)).toString();
  }
  async importSubmittedThumbnail(thumbnailUrl, pageUrl) {
    const resolvedUrl = this.resolveRemoteThumbnailUrl(thumbnailUrl, pageUrl);
    if (!resolvedUrl || this.isBundledThumbnailReference(resolvedUrl)) {
      return {
        thumbnailUrl: resolvedUrl,
        thumbnailMode: resolvedUrl ? this.inferThumbnailMode(resolvedUrl) : "none"
      };
    }
    const importedImageUrl = await importImageUrlAsDataUrl(resolvedUrl);
    return {
      thumbnailUrl: importedImageUrl,
      thumbnailMode: "upload"
    };
  }
  updateThumbnailPreview(thumbnailUrl) {
    const preview = this.getCardEditorField("#card-thumbnail-preview");
    const urlField = this.getCardEditorField("#card-url");
    if (!preview) {
      return;
    }
    const trimmedUrl = thumbnailUrl.trim();
    const requestId = ++this.thumbnailPreviewRequestId;
    preview.replaceChildren();
    if (trimmedUrl) {
      let previewSource = "";
      try {
        previewSource = this.resolveRemoteThumbnailUrl(trimmedUrl, urlField?.value);
      } catch (error) {
        const placeholder2 = document.createElement("div");
        placeholder2.className = "preview-fetch-panel__placeholder";
        placeholder2.textContent = "That image path needs a valid page URL so DeckDuck can resolve it.";
        preview.replaceChildren(placeholder2);
        this.setPreviewStatus(
          error instanceof Error ? error.message : "That image path could not be resolved.",
          "warning"
        );
        return;
      }
      const loading = document.createElement("div");
      loading.className = "preview-fetch-panel__placeholder preview-fetch-panel__placeholder--loading";
      loading.textContent = "Loading thumbnail preview...";
      preview.append(loading);
      const image = new Image();
      image.alt = "";
      image.decoding = "async";
      image.onload = () => {
        if (requestId !== this.thumbnailPreviewRequestId) {
          return;
        }
        preview.replaceChildren(image);
      };
      image.onerror = () => {
        if (requestId !== this.thumbnailPreviewRequestId) {
          return;
        }
        const placeholder2 = document.createElement("div");
        placeholder2.className = "preview-fetch-panel__placeholder";
        placeholder2.textContent = "That image could not be loaded. Paste another URL or upload a file.";
        preview.replaceChildren(placeholder2);
        this.setPreviewStatus("That image URL could not be previewed. Paste another one or upload a file instead.", "warning");
      };
      image.src = resolveAssetUrl(previewSource) || previewSource;
      return;
    }
    const placeholder = document.createElement("div");
    placeholder.className = "preview-fetch-panel__placeholder";
    placeholder.textContent = "No thumbnail stored yet";
    preview.append(placeholder);
  }
  syncManualThumbnailInput(thumbnailUrl) {
    const thumbnailModeField = this.getCardEditorField('input[name="thumbnailMode"]');
    const thumbnailFileField = this.getCardEditorField("#card-thumbnail-file");
    const urlField = this.getCardEditorField("#card-url");
    if (thumbnailModeField) {
      thumbnailModeField.value = this.inferThumbnailMode(thumbnailUrl);
    }
    if (thumbnailFileField && thumbnailUrl.trim()) {
      thumbnailFileField.value = "";
    }
    this.updateThumbnailPreview(thumbnailUrl);
    this.updateFetchPreviewButtonState();
    if (!thumbnailUrl.trim()) {
      this.setPreviewStatus("No manual image set. Fetch from the page URL or paste a direct image URL.", "info");
      return;
    }
    const trimmedUrl = thumbnailUrl.trim();
    const isRelativeRemoteImage = !this.isBundledThumbnailReference(trimmedUrl) && !/^https?:\/\//i.test(trimmedUrl) && !trimmedUrl.startsWith("//");
    this.setPreviewStatus(
      isRelativeRemoteImage && urlField?.value.trim() ? "DeckDuck is resolving this image against the bookmark URL and will import it locally when you save." : "DeckDuck is previewing this image now and will import it locally when you save.",
      "info"
    );
  }
  updateFetchPreviewButtonState() {
    const button = this.getCardEditorField("#fetch-url-preview-button");
    const urlField = this.getCardEditorField("#card-url");
    const thumbnailField = this.getCardEditorField("#card-thumbnail-url");
    if (!button || !urlField) {
      return;
    }
    const hasUrl = Boolean(urlField.value.trim());
    const hasThumbnail = Boolean(thumbnailField?.value.trim());
    button.disabled = !hasUrl;
    button.textContent = hasThumbnail ? "Refresh preview from URL" : "Fetch preview from URL";
  }
  setPreviewStatus(message, tone = "info") {
    const status = this.getCardEditorField("#preview-fetch-status");
    if (!status) {
      return;
    }
    status.textContent = message;
    status.classList.remove("dialog-note--warning", "dialog-note--success");
    if (tone === "warning") {
      status.classList.add("dialog-note--warning");
    }
    if (tone === "success") {
      status.classList.add("dialog-note--success");
    }
  }
  async handleFetchUrlPreview(button) {
    const urlField = this.getCardEditorField("#card-url");
    const titleField = this.getCardEditorField("#card-title");
    const noteField = this.getCardEditorField("#card-note");
    const thumbnailField = this.getCardEditorField("#card-thumbnail-url");
    const thumbnailModeField = this.getCardEditorField('input[name="thumbnailMode"]');
    if (!urlField || !titleField || !noteField || !thumbnailField || !thumbnailModeField) {
      return;
    }
    if (!urlField.value.trim()) {
      this.setPreviewStatus("Enter a URL first, then fetch its preview.", "warning");
      urlField.focus();
      return;
    }
    button?.setAttribute("disabled", "true");
    this.setPreviewStatus("Fetching page metadata and preview image...", "info");
    try {
      const preview = await fetchUrlPreview(urlField.value);
      const applied = [];
      const skipped = [];
      if (!titleField.value.trim() && preview.title) {
        titleField.value = preview.title.slice(0, MAX_TITLE_LENGTH);
        applied.push("title");
      } else if (preview.title) {
        skipped.push("title");
      }
      if (!noteField.value.trim() && preview.description) {
        noteField.value = preview.description.slice(0, MAX_NOTES_LENGTH);
        applied.push("note");
      } else if (preview.description) {
        skipped.push("note");
      }
      if (preview.thumbnailDataUrl) {
        const replacingExistingThumbnail = Boolean(thumbnailField.value.trim());
        thumbnailField.value = preview.thumbnailDataUrl;
        thumbnailModeField.value = "upload";
        this.updateThumbnailPreview(preview.thumbnailDataUrl);
        applied.push(replacingExistingThumbnail ? "thumbnail refresh" : "thumbnail");
      }
      await this.updateDuplicateWarning(urlField.value);
      this.updateFetchPreviewButtonState();
      if (applied.length) {
        const extra = skipped.length > 0 ? ` Existing ${skipped.join(", ")} values were kept.` : "";
        this.setPreviewStatus(`Applied ${applied.join(", ")} from the page.${extra}`, "success");
        return;
      }
      this.setPreviewStatus(
        preview.thumbnailDataUrl || preview.title || preview.description ? "Preview data was found, but your existing values were kept. Clear a field to replace it." : "No usable preview metadata was found on that page.",
        "warning"
      );
    } catch (error) {
      this.setPreviewStatus(
        error instanceof Error ? error.message : "Preview fetch failed.",
        "warning"
      );
    } finally {
      button?.removeAttribute("disabled");
      this.updateFetchPreviewButtonState();
    }
  }
  async handleCardFormSubmit(form) {
    try {
      const formData = new FormData(form);
      const file = formData.get("thumbnailFile");
      const rawTitle = String(formData.get("title") || "").trim();
      const rawUrl = String(formData.get("url") || "");
      const normalizedUrl = normalizeUrl(rawUrl);
      const fallbackTitle = rawTitle || compactUrlLabel(normalizedUrl) || "New bookmark";
      const existingCard = this.cardDialog?.dataset.mode === "edit" && this.cardDialog.dataset.cardId ? getCardById(this.state, this.cardDialog.dataset.cardId) : void 0;
      let thumbnailUrl = String(formData.get("thumbnailUrl") || "").trim();
      let thumbnailMode = this.inferThumbnailMode(thumbnailUrl);
      let thumbnailImportWarning;
      if (file instanceof File && file.size > 0) {
        thumbnailUrl = await this.fileToDataUrl(file);
        thumbnailMode = "upload";
      } else if (thumbnailUrl) {
        try {
          const importedThumbnail = await this.importSubmittedThumbnail(thumbnailUrl, normalizedUrl);
          thumbnailUrl = importedThumbnail.thumbnailUrl;
          thumbnailMode = importedThumbnail.thumbnailMode;
        } catch (error) {
          thumbnailImportWarning = error instanceof Error ? error.message : "The thumbnail URL could not be imported.";
          if (existingCard?.thumbnailUrl) {
            thumbnailUrl = existingCard.thumbnailUrl;
            thumbnailMode = existingCard.thumbnailMode;
          } else {
            thumbnailUrl = "";
            thumbnailMode = "none";
          }
        }
      }
      const payload = {
        title: fallbackTitle.slice(0, MAX_TITLE_LENGTH),
        url: normalizedUrl,
        note: String(formData.get("note") || "").slice(0, MAX_NOTES_LENGTH),
        tag: String(formData.get("tag") || "").slice(0, MAX_TAG_LENGTH),
        accentColor: String(formData.get("accentColor") || ""),
        thumbnailUrl,
        thumbnailMode: thumbnailUrl ? thumbnailMode : "none",
        pinned: formData.get("pinned") === "on",
        groupId: String(formData.get("groupId") || ""),
        openMode: formData.get("openMode") === "new" ? "new" : "current"
      };
      if (this.cardDialog?.dataset.mode === "edit" && this.cardDialog.dataset.cardId) {
        await this.service.updateCard(this.cardDialog.dataset.cardId, payload);
        this.showToast(
          thumbnailImportWarning ? "Bookmark updated with warning" : "Bookmark updated",
          thumbnailImportWarning ? existingCard?.thumbnailUrl ? "The new image URL failed, so DeckDuck kept the existing thumbnail." : "The image URL failed, so DeckDuck saved the bookmark without a thumbnail." : payload.title,
          thumbnailImportWarning ? "warning" : "success"
        );
      } else {
        await this.service.createCard(payload);
        this.showToast(
          thumbnailImportWarning ? "Bookmark added with warning" : "Bookmark added",
          thumbnailImportWarning ? "The image URL failed, so DeckDuck saved the bookmark without a thumbnail." : payload.title,
          thumbnailImportWarning ? "warning" : "success"
        );
      }
      if (thumbnailImportWarning) {
        this.setPreviewStatus(
          existingCard?.thumbnailUrl ? "The new image URL could not be imported. DeckDuck kept the existing thumbnail and saved the rest." : "The image URL could not be imported. DeckDuck saved the bookmark without a thumbnail.",
          "warning"
        );
      }
      this.closeDialog(this.cardDialog);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Bookmark could not be saved.";
      this.setPreviewStatus(message, "warning");
      this.showToast("Bookmark not saved", message, "warning");
    }
  }
  async handleGroupFormSubmit(form) {
    const formData = new FormData(form);
    const payload = {
      name: String(formData.get("name") || "").slice(0, MAX_GROUP_NAME_LENGTH),
      accentColor: String(formData.get("accentColor") || this.state.personal.preferences.accentColor || DEFAULT_ACCENT),
      pinned: formData.get("pinned") === "on"
    };
    if (this.groupDialog?.dataset.mode === "edit" && this.groupDialog.dataset.groupId) {
      await this.service.updateGroup(this.groupDialog.dataset.groupId, payload);
      this.showToast("Group updated", payload.name, "success");
    } else {
      await this.service.createGroup(payload);
      this.showToast("Group created", payload.name, "success");
    }
    this.closeDialog(this.groupDialog);
  }
  async fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Image upload failed."));
      reader.onload = () => resolve(String(reader.result || ""));
      reader.readAsDataURL(file);
    });
  }
  async openCard(cardId, modeOverride) {
    const card = getCardById(this.state, cardId);
    if (!card) {
      return;
    }
    const mode = modeOverride || card.openMode;
    await this.service.markCardUsed(card.id);
    if (mode === "new") {
      if (chrome.tabs?.create) {
        await chrome.tabs.create({ url: card.url });
      } else {
        window.open(card.url, "_blank", "noopener");
      }
      return;
    }
    window.location.assign(card.url);
  }
  async openAllInGroup(groupId) {
    const cards = getCardsForGroup(this.state, groupId);
    for (const card of cards) {
      await this.service.markCardUsed(card.id);
      await chrome.tabs.create({ url: card.url, active: false });
    }
  }
  async finishOpenAllInGroup(groupId) {
    const group = getGroupById(this.state, groupId);
    const cards = getCardsForGroup(this.state, groupId);
    if (!cards.length) {
      this.showToast("Nothing to open yet", "Add a bookmark to this group first.", "warning");
      return;
    }
    await this.openAllInGroup(groupId);
    this.showToast(
      "Opened group in new tabs",
      `${cards.length} ${cards.length === 1 ? "bookmark" : "bookmarks"} from ${group?.name || "this group"}.`,
      "success"
    );
  }
  async handleManualManagedRefresh() {
    const effectiveSettings = getEffectiveManagedSettings(this.state);
    if (!effectiveSettings.enabled || !effectiveSettings.endpointUrl) {
      this.showToast("No company source configured", "Personal bookmarks continue to work locally.", "warning");
      return;
    }
    try {
      const result = await this.service.refreshManagedConfig(true);
      const warningDetail = result?.warnings.length ? ` ${result.warnings.length} warning${result.warnings.length === 1 ? "" : "s"} skipped invalid company items.` : "";
      this.showToast(
        result?.warnings.length ? "Company content refreshed with warnings" : "Company content refreshed",
        result ? `${result.payload.groups.length} group${result.payload.groups.length === 1 ? "" : "s"} loaded.${warningDetail}` : "The company source is ready.",
        result?.warnings.length ? "warning" : "success"
      );
    } catch (error) {
      this.showToast(
        "Company content unavailable",
        error instanceof Error ? `${error.message} Personal bookmarks still work locally.` : "Personal bookmarks still work locally.",
        "warning"
      );
    }
  }
  async executePaletteItem(item) {
    if (item.type === "bookmark" && item.cardId) {
      await this.openCard(item.cardId, "new");
      this.closeDialog(this.paletteDialog);
      return;
    }
    if (item.type === "group" && item.groupId) {
      await this.activateGroup(item.groupId);
      this.closeDialog(this.paletteDialog);
      return;
    }
    if (item.type === "action") {
      this.closeDialog(this.paletteDialog);
      switch (item.actionId) {
        case "new-card":
          this.showCardEditor();
          break;
        case "new-card-clipboard":
          await this.openQuickAddFromClipboard();
          break;
        case "new-group":
          this.showGroupEditor();
          break;
        case "open-settings-section":
          this.openOptions(item.actionValue ? `#${item.actionValue}` : "");
          break;
        case "open-onboarding":
          this.showOnboarding();
          break;
        case "open-settings":
          this.openOptions();
          break;
        case "quick-add-url":
          this.showCardEditor(void 0, {
            initial: this.createQuickAddInitial(item.actionValue || ""),
            focusField: "title"
          });
          break;
        case "search-web":
          if (item.actionValue && isSearchEngineId(item.actionValue)) {
            await this.openWebSearch(item.actionValue, this.ui.paletteQuery);
          }
          break;
        case "open-url":
          if (item.actionValue) {
            await chrome.tabs.create({ url: item.actionValue });
            this.showToast("Opened exact URL", compactUrlLabel(item.actionValue), "success");
          }
          break;
        case "refresh-managed":
          await this.handleManualManagedRefresh();
          break;
        case "toggle-focus":
          await this.toggleFocusMode();
          break;
      }
    }
  }
  async handleClick(event) {
    const target = event.target;
    if (!target) {
      return;
    }
    const cardMenu = target.closest(".card-menu");
    const button = target.closest("[data-action]");
    if (cardMenu) {
      if (button) {
        this.closeOpenCardMenus();
      } else {
        this.closeOpenCardMenus(cardMenu);
      }
    } else {
      this.closeOpenCardMenus();
    }
    if (button) {
      const action = button.dataset.action;
      const cardId = button.dataset.cardId;
      const groupId = button.dataset.groupId;
      switch (action) {
        case "toggle-focus":
          await this.toggleFocusMode();
          return;
        case "show-palette":
          this.showPalette();
          return;
        case "search-web":
          if (button.dataset.engineId) {
            await this.openWebSearch(button.dataset.engineId, this.ui.searchQuery);
          }
          return;
        case "filter-tag": {
          const tag = button.dataset.tag?.trim();
          if (!tag) {
            return;
          }
          const nextTagFilter = this.ui.activeTagFilter && this.tagsMatch(this.ui.activeTagFilter, tag) ? void 0 : tag;
          const sourceCard = target.closest(".bookmark-card[data-group-id]");
          const sourceGroupId = sourceCard?.dataset.groupId;
          if (sourceGroupId && sourceGroupId !== this.activeGroupId) {
            await this.activateGroup(sourceGroupId, {
              tagFilter: nextTagFilter,
              clearSearch: true
            });
            return;
          }
          if (this.ui.searchQuery.trim()) {
            this.ui.searchQuery = "";
            if (this.searchInput) {
              this.searchInput.value = "";
            }
          }
          this.ui.activeTagFilter = nextTagFilter;
          this.render();
          return;
        }
        case "clear-tag-filter":
          this.ui.activeTagFilter = void 0;
          this.render();
          return;
        case "refresh-managed":
          await this.handleManualManagedRefresh();
          return;
        case "open-settings":
          this.openOptions();
          return;
        case "jump-section":
          if (button.dataset.sectionId) {
            this.openOptions(`#${button.dataset.sectionId}`);
          }
          return;
        case "new-card":
          this.showCardEditor();
          return;
        case "new-group":
          this.showGroupEditor();
          return;
        case "fetch-url-preview":
          await this.handleFetchUrlPreview(button);
          return;
        case "clear-thumbnail": {
          const thumbnailField = this.getCardEditorField("#card-thumbnail-url");
          const thumbnailModeField = this.getCardEditorField('input[name="thumbnailMode"]');
          const thumbnailFileField = this.getCardEditorField("#card-thumbnail-file");
          if (thumbnailField) {
            thumbnailField.value = "";
          }
          if (thumbnailModeField) {
            thumbnailModeField.value = "none";
          }
          if (thumbnailFileField) {
            thumbnailFileField.value = "";
          }
          this.updateThumbnailPreview("");
          this.updateFetchPreviewButtonState();
          this.setPreviewStatus("Thumbnail cleared. DeckDuck will use the card fallback treatment.", "success");
          return;
        }
        case "edit-card":
          if (cardId) {
            this.showCardEditor(getCardById(this.state, cardId));
          }
          return;
        case "duplicate-card":
          if (cardId) {
            const sourceCard = getCardById(this.state, cardId);
            await this.service.duplicateCard(cardId);
            this.showToast("Bookmark duplicated", sourceCard?.title || "Copy created", "success");
          }
          return;
        case "delete-card":
          if (cardId) {
            const card = getCardById(this.state, cardId);
            this.showConfirm(
              "Delete this bookmark?",
              `${card?.title || "This bookmark"} will be removed from your personal deck.`,
              "Delete bookmark",
              "confirm-delete-card",
              { cardId },
              "danger"
            );
          }
          return;
        case "confirm-delete-card":
          if (cardId) {
            const card = getCardById(this.state, cardId);
            await this.service.deleteCard(cardId);
            this.closeDialog(this.confirmDialog);
            this.showToast(
              "Bookmark deleted",
              card?.title || "Removed from your deck",
              "warning",
              card ? {
                label: "Undo",
                handler: async () => {
                  await this.service.restoreCard(card);
                  this.showToast("Bookmark restored", card.title, "success");
                }
              } : void 0
            );
          }
          return;
        case "open-card":
          if (cardId) {
            const mouseEvent = event;
            await this.openCard(cardId, mouseEvent.metaKey || mouseEvent.ctrlKey ? "new" : void 0);
          }
          return;
        case "open-card-new":
          if (cardId) {
            await this.openCard(cardId, "new");
          }
          return;
        case "edit-group":
          if (groupId) {
            const group = getGroupById(this.state, groupId);
            if (group?.source === "personal") {
              this.showGroupEditor(group);
            }
          }
          return;
        case "delete-group":
          if (groupId) {
            const group = getGroupById(this.state, groupId);
            this.closeDialog(this.groupDialog);
            this.showConfirm(
              "Delete this group?",
              `${group?.name || "This group"} will be removed and its cards will move into your first remaining group.`,
              "Delete group",
              "confirm-delete-group",
              { groupId },
              "danger"
            );
          }
          return;
        case "confirm-delete-group":
          if (groupId) {
            const group = getGroupById(this.state, groupId);
            const personalGroupIndex = this.state.personal.groups.findIndex((candidate) => candidate.id === groupId);
            const personalGroupCards = this.state.personal.cards.filter((candidate) => candidate.groupId === groupId);
            const previousActiveGroupId = this.state.personal.preferences.lastActiveGroupId;
            await this.service.deleteGroup(groupId);
            this.closeDialog(this.confirmDialog);
            this.showToast(
              "Group deleted",
              group?.name || "Cards moved to your remaining deck",
              "warning",
              group && personalGroupIndex >= 0 ? {
                label: "Undo",
                handler: async () => {
                  await this.service.restoreGroup({
                    group,
                    cards: personalGroupCards,
                    insertIndex: personalGroupIndex,
                    previousActiveGroupId
                  });
                  this.showToast("Group restored", group.name, "success");
                }
              } : void 0
            );
          }
          return;
        case "open-group-all":
          if (groupId) {
            const cards = getCardsForGroup(this.state, groupId);
            if (!cards.length) {
              this.showToast("Nothing to open yet", "Add a bookmark to this group first.", "warning");
              return;
            }
            if (cards.length > OPEN_ALL_CONFIRM_THRESHOLD) {
              this.showConfirm(
                "Open all bookmarks in new tabs?",
                `This will open ${cards.length} tab${cards.length === 1 ? "" : "s"} from the current group.`,
                "Open all",
                "confirm-open-group-all",
                { groupId }
              );
              return;
            }
            await this.finishOpenAllInGroup(groupId);
          }
          return;
        case "confirm-open-group-all":
          if (groupId) {
            this.closeDialog(this.confirmDialog);
            await this.finishOpenAllInGroup(groupId);
          }
          return;
        case "dismiss-banner":
          if (button.dataset.bannerId) {
            await this.service.dismissBanner(button.dataset.bannerId);
          }
          return;
        case "open-banner-link":
          if (button.dataset.url) {
            await chrome.tabs.create({ url: button.dataset.url });
          }
          return;
        case "clear-search":
          this.ui.searchQuery = "";
          if (this.searchInput) {
            this.searchInput.value = "";
          }
          this.render();
          return;
        case "close-dialog":
          this.closeDialog(button.closest("dialog"));
          return;
        case "complete-onboarding":
          await this.service.completeOnboarding();
          this.closeDialog(this.onboardingDialog);
          this.showToast("DeckDuck is ready", "Your launchpad is set up locally in this browser.", "success");
          return;
        case "toggle-group-overflow":
          this.ui.groupsExpanded = !this.ui.groupsExpanded;
          this.render();
          return;
        case "palette-select": {
          const index = Number(button.dataset.paletteIndex || 0);
          const items = this.service.getPaletteItems(this.ui.paletteQuery);
          const item = items[index];
          if (item) {
            await this.executePaletteItem(item);
          }
          return;
        }
      }
    }
    const groupTab = target.closest(".group-tab[data-group-id]");
    if (groupTab?.dataset.groupId && !groupTab.dataset.action) {
      await this.activateGroup(groupTab.dataset.groupId);
    }
  }
  async handleInput(event) {
    const target = event.target;
    if (!target) {
      return;
    }
    if (target.id === "quick-search-input") {
      this.ui.searchQuery = target.value;
      if (target.value.trim()) {
        this.ui.activeTagFilter = void 0;
      }
      this.render();
      return;
    }
    if (target.id === "command-palette-input") {
      this.ui.paletteQuery = target.value;
      this.ui.paletteSelectedIndex = 0;
      this.renderPalette();
      return;
    }
    if (target.id === "card-url") {
      await this.updateDuplicateWarning(target.value);
      const thumbnailField = this.getCardEditorField("#card-thumbnail-url");
      if (thumbnailField?.value.trim()) {
        this.syncManualThumbnailInput(thumbnailField.value);
      } else {
        this.setPreviewStatus("Use Fetch preview from URL to fill missing metadata and store an image locally.", "info");
      }
      this.updateFetchPreviewButtonState();
      return;
    }
    if (target.id === "card-thumbnail-url") {
      this.syncManualThumbnailInput(target.value);
    }
  }
  async handleChange(event) {
    const target = event.target;
    if (!target) {
      return;
    }
    if (target.id === "card-thumbnail-file" && target.files?.[0]) {
      const dataUrl = await this.fileToDataUrl(target.files[0]);
      const thumbnailField = this.getCardEditorField("#card-thumbnail-url");
      const thumbnailModeField = this.getCardEditorField('input[name="thumbnailMode"]');
      if (thumbnailField) {
        thumbnailField.value = dataUrl;
      }
      if (thumbnailModeField) {
        thumbnailModeField.value = "upload";
      }
      this.updateThumbnailPreview(dataUrl);
      this.updateFetchPreviewButtonState();
      this.setPreviewStatus("Local thumbnail attached and stored with the bookmark.", "success");
      return;
    }
    if (target.id === "card-thumbnail-url") {
      this.syncManualThumbnailInput(target.value);
    }
  }
  async handlePaste(event) {
    const target = event.target;
    const isEditableTarget = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target instanceof HTMLElement && target.isContentEditable;
    if (isEditableTarget || this.hasOpenDialog()) {
      return;
    }
    const clipboardText = event.clipboardData?.getData("text/plain")?.trim();
    if (!clipboardText) {
      return;
    }
    const initial = this.createQuickAddInitial(clipboardText);
    if (!initial) {
      return;
    }
    event.preventDefault();
    this.showCardEditor(void 0, {
      initial,
      focusField: "title"
    });
    this.showToast("Quick add ready", "Review the title or press Ctrl/Cmd + Enter to save.", "info");
  }
  async handleSubmit(event) {
    const target = event.target;
    if (!target) {
      return;
    }
    if (target.id === "quick-search-form") {
      event.preventDefault();
      const defaultEngine = this.state.personal.preferences.defaultSearchEngine;
      const enabledEngines = this.state.personal.preferences.enabledSearchEngines;
      if (this.ui.searchQuery.trim() && enabledEngines.includes(defaultEngine)) {
        await this.openWebSearch(defaultEngine, this.ui.searchQuery);
      } else if (this.ui.searchQuery.trim()) {
        this.showToast(
          "Web search is turned off",
          "Enable at least one search engine in Settings if you want Enter to launch web results.",
          "info"
        );
      }
      return;
    }
    if (target.id === "card-editor-form") {
      event.preventDefault();
      await this.handleCardFormSubmit(target);
      return;
    }
    if (target.id === "group-editor-form") {
      event.preventDefault();
      await this.handleGroupFormSubmit(target);
    }
  }
  async handleKeydown(event) {
    const isInput = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement;
    const hasModifier = event.metaKey || event.ctrlKey || event.altKey;
    if (event.key === "Escape" && this.closeOpenCardMenus()) {
      event.preventDefault();
      return;
    }
    if (event.key === "Escape" && this.ui.searchQuery.trim() && !this.hasOpenDialog()) {
      const activeElement = document.activeElement;
      if (activeElement === this.searchInput || !(activeElement instanceof HTMLInputElement || activeElement instanceof HTMLTextAreaElement || activeElement instanceof HTMLSelectElement)) {
        event.preventDefault();
        this.ui.searchQuery = "";
        if (this.searchInput) {
          this.searchInput.value = "";
          this.searchInput.focus();
        }
        this.render();
        return;
      }
    }
    if (event.key === "Escape" && this.state.personal.preferences.focusMode && !this.hasOpenDialog()) {
      event.preventDefault();
      await this.toggleFocusMode();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (this.paletteDialog?.open) {
        this.closeDialog(this.paletteDialog);
      } else {
        this.showPalette();
      }
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      const form = event.target instanceof HTMLElement ? event.target.closest("form") : null;
      const cardSurface = event.target instanceof HTMLElement ? event.target.closest(".bookmark-card__surface") : null;
      if (form?.id === "card-editor-form" || form?.id === "group-editor-form") {
        event.preventDefault();
        form.requestSubmit();
        return;
      }
      if (cardSurface?.dataset.cardId) {
        event.preventDefault();
        await this.openCard(cardSurface.dataset.cardId, "new");
        return;
      }
    }
    if (!isInput && !hasModifier && !this.hasOpenDialog()) {
      const loweredKey = event.key.toLowerCase();
      const focusedCardSurface = event.target instanceof HTMLElement ? event.target.closest(".bookmark-card__surface") : null;
      if (loweredKey === "n") {
        event.preventDefault();
        this.showCardEditor();
        return;
      }
      if (loweredKey === "g") {
        event.preventDefault();
        this.showGroupEditor();
        return;
      }
      if (loweredKey === "e" && focusedCardSurface?.dataset.cardId) {
        event.preventDefault();
        const focusedCard = getCardById(this.state, focusedCardSurface.dataset.cardId);
        if (focusedCard?.source === "personal") {
          this.showCardEditor(focusedCard);
        }
        return;
      }
    }
    if (!isInput && event.key === "/") {
      event.preventDefault();
      this.searchInput?.focus();
      this.searchInput?.select();
      return;
    }
    if (event.altKey && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      event.preventDefault();
      const groups = getAllGroups(this.state);
      const currentIndex = groups.findIndex((group) => group.id === this.activeGroupId);
      if (currentIndex < 0 || !groups.length) {
        return;
      }
      const nextIndex = event.key === "ArrowRight" ? (currentIndex + 1) % groups.length : (currentIndex - 1 + groups.length) % groups.length;
      const nextGroup = groups[nextIndex];
      if (nextGroup) {
        await this.activateGroup(nextGroup.id);
      }
      return;
    }
    if (this.paletteDialog?.open) {
      const items = this.service.getPaletteItems(this.ui.paletteQuery);
      if (event.key === "ArrowDown") {
        event.preventDefault();
        this.ui.paletteSelectedIndex = Math.min(items.length - 1, this.ui.paletteSelectedIndex + 1);
        this.renderPalette();
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        this.ui.paletteSelectedIndex = Math.max(0, this.ui.paletteSelectedIndex - 1);
        this.renderPalette();
        return;
      }
      if (event.key === "Home") {
        event.preventDefault();
        this.ui.paletteSelectedIndex = 0;
        this.renderPalette();
        return;
      }
      if (event.key === "End") {
        event.preventDefault();
        this.ui.paletteSelectedIndex = Math.max(0, items.length - 1);
        this.renderPalette();
        return;
      }
      if (event.key === "Enter" && items[this.ui.paletteSelectedIndex]) {
        event.preventDefault();
        await this.executePaletteItem(items[this.ui.paletteSelectedIndex]);
      }
    }
    const menuToggle = event.target instanceof HTMLElement ? event.target.closest(".card-menu__toggle") : null;
    if (menuToggle && event.key === "ArrowDown") {
      const menu = menuToggle.closest(".card-menu");
      const firstAction = menu?.querySelector(".card-menu__panel button:not([disabled])");
      if (menu?.open && firstAction) {
        event.preventDefault();
        firstAction.focus();
      }
    }
  }
  handleDragStart(event) {
    const target = event.target;
    const card = target?.closest(".bookmark-card[data-card-id]");
    if (card?.dataset.cardId) {
      this.ui.draggingCardId = card.dataset.cardId;
      card.classList.add("bookmark-card--dragging");
      this.cardGrid?.classList.add("card-grid--dragging");
      event.dataTransfer?.setData("text/plain", card.dataset.cardId);
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
      }
      return;
    }
  }
  handleDragOver(event) {
    const target = event.target;
    if (this.ui.draggingCardId) {
      const groupTab = target?.closest(".group-tab[data-group-id]");
      const card = target?.closest(".bookmark-card[data-card-id]");
      if (groupTab?.dataset.groupId || card?.dataset.cardId) {
        event.preventDefault();
        if (event.dataTransfer) {
          event.dataTransfer.dropEffect = "move";
        }
      }
      const nextGroupId = groupTab?.dataset.groupId;
      const nextCardId = card?.dataset.cardId === this.ui.draggingCardId ? void 0 : card?.dataset.cardId;
      if (this.ui.highlightedDropGroupId !== nextGroupId || this.ui.highlightedDropCardId !== nextCardId) {
        this.ui.highlightedDropGroupId = nextGroupId;
        this.ui.highlightedDropCardId = nextCardId;
        this.syncDragFeedback(nextCardId, nextGroupId);
      }
      return;
    }
  }
  async handleDrop(event) {
    const target = event.target;
    if (this.ui.draggingCardId) {
      event.preventDefault();
      const groupTab = target?.closest(".group-tab[data-group-id]");
      const targetCard = target?.closest(".bookmark-card[data-card-id]");
      if (groupTab?.dataset.groupId) {
        await this.service.moveCard(this.ui.draggingCardId, groupTab.dataset.groupId);
        const group = getGroupById(this.state, groupTab.dataset.groupId);
        this.showToast("Bookmark moved", `Moved into ${group?.name || "another group"}.`, "success");
        this.resetDragState();
        return;
      }
      if (targetCard?.dataset.cardId && this.activeGroupId) {
        const currentCards = getCardsForGroup(this.state, this.activeGroupId).filter((card) => card.source === "personal");
        const fromIndex = currentCards.findIndex((card) => card.id === this.ui.draggingCardId);
        const toIndex = currentCards.findIndex((card) => card.id === targetCard.dataset.cardId);
        if (fromIndex >= 0 && toIndex >= 0 && fromIndex !== toIndex) {
          const reordered = moveItem(currentCards.map((card) => card.id), fromIndex, toIndex);
          await this.service.reorderCards(this.activeGroupId, reordered);
        }
      }
      this.resetDragState();
      return;
    }
  }
  resetDragState() {
    if (this.ui.draggingCardId || this.ui.highlightedDropGroupId || this.ui.highlightedDropCardId) {
      this.ui.draggingCardId = void 0;
      this.ui.highlightedDropGroupId = void 0;
      this.ui.highlightedDropCardId = void 0;
      this.syncDragFeedback();
    }
  }
  syncDragFeedback(targetCardId, targetGroupId) {
    document.querySelectorAll(".bookmark-card--drop-target").forEach((element) => {
      element.classList.remove("bookmark-card--drop-target");
    });
    document.querySelectorAll(".group-tab--drop-target").forEach((element) => {
      element.classList.remove("group-tab--drop-target");
    });
    if (this.cardGrid) {
      this.cardGrid.classList.toggle("card-grid--dragging", Boolean(this.ui.draggingCardId));
    }
    if (targetCardId) {
      document.querySelector(`.bookmark-card[data-card-id="${CSS.escape(targetCardId)}"]`)?.classList.add("bookmark-card--drop-target");
    }
    if (targetGroupId) {
      document.querySelector(`.group-tab[data-group-id="${CSS.escape(targetGroupId)}"]`)?.classList.add("group-tab--drop-target");
    }
    if (!this.ui.draggingCardId) {
      document.querySelectorAll(".bookmark-card--dragging").forEach((element) => {
        element.classList.remove("bookmark-card--dragging");
      });
    }
  }
};
var app = new DeckDuckNewTabApp();
void app.init();
