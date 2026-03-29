import type { AppState, CardRecord, CardShape, CardSize, GroupRecord, LayoutDensity, WallpaperSettings } from "./types";
import { DEFAULT_ACCENT, MAX_RECENT_IDS } from "./constants";

export function createId(prefix: string): string {
  const randomPart =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);

  return `${prefix}-${randomPart}`;
}

function hexToRgb(value: string): { r: number; g: number; b: number } | null {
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

export function nowIso(): string {
  return new Date().toISOString();
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function normalizeHexColor(value: string, fallback = DEFAULT_ACCENT): string {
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

export function getAccentInk(value: string): string {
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

export function getMonogram(value?: string, fallback = "DD"): string {
  const trimmed = value?.trim() || "";

  if (!trimmed) {
    return fallback;
  }

  const parts = trimmed.split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1
      ? parts.slice(0, 2).map((part) => part[0]).join("")
      : parts[0].slice(0, 2);

  const normalized = letters.replace(/[^a-z0-9]/gi, "").toUpperCase();
  return normalized || fallback;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const SANITIZED_MARKUP_BLOCKLIST = new Set(["SCRIPT", "IFRAME", "OBJECT", "EMBED"]);
const SANITIZED_MARKUP_URL_ATTRIBUTES = new Set(["href", "src", "action", "formaction", "poster", "xlink:href"]);

function isSafeMarkupUrl(rawValue: string): boolean {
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

function sanitizeMarkup(root: ParentNode): void {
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

export function createSanitizedFragment(markup: string): DocumentFragment {
  const template = document.createElement("template");
  template.innerHTML = markup;
  sanitizeMarkup(template.content);
  return template.content;
}

export function replaceHtml(target: Element, markup: string): void {
  target.replaceChildren(createSanitizedFragment(markup));
}

export function normalizeUrl(rawValue: string): string {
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

export function normalizeMediaUrl(rawValue: string, managedOrigin?: string): string {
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

export function resolveAssetUrl(value?: string): string | undefined {
  if (!value) {
    return undefined;
  }

  if (value.startsWith("data:") || value.startsWith("http") || value.startsWith("chrome-extension://")) {
    return value;
  }

  return chrome.runtime.getURL(value.replace(/^\.\//, ""));
}

export function getFaviconUrl(pageUrl: string, size = 64): string {
  const lookupPageUrl = (() => {
    try {
      const parsed = new URL(pageUrl);
      const normalized = new URL("/", parsed);

      // Prefer the site-level favicon so cards from the same host render consistently.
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

export function compareText(left: string, right: string): number {
  return left.localeCompare(right, undefined, {
    numeric: true,
    sensitivity: "base"
  });
}

export function orderGroups(groups: GroupRecord[]): GroupRecord[] {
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

export function orderCards(cards: CardRecord[], sortMode: "manual" | "recent"): CardRecord[] {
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

export function reindexRecords<T extends { order: number }>(records: T[]): T[] {
  return records.map((record, index) => ({
    ...record,
    order: index
  }));
}

export function moveItem<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  const next = [...items];
  const [item] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, item);
  return next;
}

export function pickGroupColor(group?: Pick<GroupRecord, "accentColor">): string {
  return group?.accentColor || DEFAULT_ACCENT;
}

export function computeCardAccent(card: Pick<CardRecord, "accentColor">, group?: GroupRecord): string {
  return card.accentColor || pickGroupColor(group);
}

export function isCompanyMode(state: AppState): boolean {
  return state.managed.policy.forceCompanyMode || state.personal.preferences.workspaceMode === "company";
}

export function shouldShowManagedContent(state: AppState): boolean {
  return isCompanyMode(state) && Boolean(getEffectiveManagedPayload(state));
}

export function isPolicyManaged(state: AppState): boolean {
  return state.managed.policy.source !== "none";
}

export function getEffectiveManagedPayload(state: AppState): AppState["managed"]["payload"] | undefined {
  return state.managed.policy.payload || state.managed.payload;
}

export function getEffectiveManagedSettings(state: AppState): AppState["managed"]["settings"] {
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

export function getEffectiveAccentColor(state: AppState): string {
  const companyAccent = shouldShowManagedContent(state) ? getEffectiveManagedPayload(state)?.themeOverrides?.accentColor : undefined;
  return normalizeHexColor(companyAccent || state.personal.preferences.accentColor || DEFAULT_ACCENT);
}

export function getEffectiveCardSize(state: AppState): CardSize {
  return shouldShowManagedContent(state)
    ? getEffectiveManagedPayload(state)?.themeOverrides?.cardSize || state.personal.preferences.cardSize
    : state.personal.preferences.cardSize;
}

export function getEffectiveCardShape(state: AppState): CardShape {
  return shouldShowManagedContent(state)
    ? getEffectiveManagedPayload(state)?.themeOverrides?.cardShape || state.personal.preferences.cardShape
    : state.personal.preferences.cardShape;
}

export function getEffectiveDensity(state: AppState): LayoutDensity {
  return shouldShowManagedContent(state)
    ? getEffectiveManagedPayload(state)?.themeOverrides?.density || state.personal.preferences.density
    : state.personal.preferences.density;
}

export function dedupeRecents(cardIds: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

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

export function describeWallpaper(wallpaper: WallpaperSettings): string {
  if (wallpaper.mode === "upload" && wallpaper.imageUrl) {
    return "Uploaded wallpaper";
  }

  if (wallpaper.mode === "managed" && wallpaper.imageUrl) {
    return "Managed wallpaper";
  }

  return "Mesh background";
}

export function shortDate(iso?: string): string {
  if (!iso) {
    return "Never";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(iso));
}

export function compactUrlLabel(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.host.replace(/^www\./, "");
  } catch {
    return url;
  }
}
