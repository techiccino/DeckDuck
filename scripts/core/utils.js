import { CARD_SIZE_MAP, DENSITY_GAP_MAP, WALLPAPER_PRESETS } from "./defaults.js";

export function uid(prefix = "id") {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${random}`;
}

export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export function moveItem(list, fromIndex, toIndex) {
  const next = [...list];
  const [item] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, item);
  return next;
}

export function normalizeUrl(rawValue) {
  const trimmed = String(rawValue ?? "").trim();
  if (!trimmed) {
    throw new Error("A URL is required.");
  }

  if (/^javascript:/i.test(trimmed)) {
    throw new Error("JavaScript URLs are not allowed.");
  }

  const withProtocol = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    return new URL(withProtocol).toString();
  } catch {
    throw new Error("Enter a valid URL.");
  }
}

export function canonicalizeUrl(rawValue) {
  try {
    const url = new URL(normalizeUrl(rawValue));
    url.hash = "";
    url.hostname = url.hostname.toLowerCase();
    if (url.pathname !== "/" && url.pathname.endsWith("/")) {
      url.pathname = url.pathname.slice(0, -1);
    }
    return url.toString();
  } catch {
    return String(rawValue ?? "").trim();
  }
}

export function hostnameFromUrl(rawValue) {
  try {
    return new URL(rawValue).hostname.replace(/^www\./i, "");
  } catch {
    return rawValue;
  }
}

export function prettyUrl(rawValue) {
  try {
    const url = new URL(rawValue);
    const path = url.pathname === "/" ? "" : url.pathname.replace(/\/$/, "");
    return `${url.hostname.replace(/^www\./i, "")}${path}`.slice(0, 56);
  } catch {
    return rawValue;
  }
}

export function formatDateTime(value) {
  if (!value) {
    return "Never";
  }

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}

export function formatRelativeTime(value) {
  if (!value) {
    return "Never";
  }

  const timestamp = new Date(value).getTime();
  const diffMinutes = Math.round((timestamp - Date.now()) / 60000);
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

  if (Math.abs(diffMinutes) < 60) {
    return formatter.format(diffMinutes, "minute");
  }

  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 48) {
    return formatter.format(diffHours, "hour");
  }

  const diffDays = Math.round(diffHours / 24);
  return formatter.format(diffDays, "day");
}

export function debounce(fn, delay = 120) {
  let timer = null;
  return (...args) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), delay);
  };
}

export function downloadJson(filename, payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json"
  });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(objectUrl);
}

export function splitTags(rawValue) {
  return String(rawValue ?? "")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean)
    .slice(0, 8);
}

export function cardMatchesQuery(card, groupTitle, query) {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return true;
  }

  const haystack = [
    card.title,
    card.url,
    card.note,
    groupTitle,
    ...(card.tags ?? [])
  ]
    .join(" ")
    .toLowerCase();

  return haystack.includes(normalizedQuery);
}

export function isMacPlatform() {
  return /(Mac|iPhone|iPad)/i.test(navigator.platform);
}

export function sortGroups(groups) {
  return [...groups].sort((left, right) => {
    if (Boolean(left.pinned) !== Boolean(right.pinned)) {
      return left.pinned ? -1 : 1;
    }
    if ((left.source ?? "personal") !== (right.source ?? "personal")) {
      return left.source === "personal" ? -1 : 1;
    }
    return (left.order ?? 0) - (right.order ?? 0);
  });
}

export function sortCards(cards, sortMode = "manual") {
  return [...cards].sort((left, right) => {
    if (Boolean(left.pinned) !== Boolean(right.pinned)) {
      return left.pinned ? -1 : 1;
    }

    if (sortMode === "alphabetical") {
      return left.title.localeCompare(right.title);
    }

    if (sortMode === "recent") {
      const leftValue = new Date(left.lastOpenedAt ?? left.updatedAt ?? 0).getTime();
      const rightValue = new Date(right.lastOpenedAt ?? right.updatedAt ?? 0).getTime();
      return rightValue - leftValue;
    }

    return (left.order ?? 0) - (right.order ?? 0);
  });
}

export function resolveWallpaperPreset(presetId) {
  return WALLPAPER_PRESETS.find((preset) => preset.id === presetId) ?? WALLPAPER_PRESETS[0];
}

export function applyRootAppearance(preferences, overrides = {}) {
  const root = document.documentElement;
  const resolvedTheme = resolveThemeMode(preferences.themeMode, overrides.themeMode);
  const wallpaper = overrides.wallpaper ?? preferences.wallpaper;
  const preset = resolveWallpaperPreset(wallpaper.preset);

  document.body.dataset.theme = resolvedTheme;
  document.body.dataset.cardSize = preferences.cardSize;
  document.body.dataset.density = preferences.density;
  document.body.dataset.focus = preferences.focusMode ? "on" : "off";

  root.style.setProperty("--grid-card-width", CARD_SIZE_MAP[preferences.cardSize] ?? CARD_SIZE_MAP.normal);
  root.style.setProperty("--grid-gap", DENSITY_GAP_MAP[preferences.density] ?? DENSITY_GAP_MAP.comfortable);
  root.style.setProperty("--wallpaper-fit", wallpaper.fit ?? "cover");
  root.style.setProperty("--wallpaper-blur", `${clamp(Number(wallpaper.blur ?? 0), 0, 30)}px`);
  root.style.setProperty("--wallpaper-overlay", String(clamp(Number(wallpaper.overlay ?? 0), 0, 0.85)));
  root.style.setProperty("--wallpaper-dimness", String(clamp(Number(wallpaper.dimness ?? 0), 0, 0.65)));
  root.style.setProperty("--wallpaper-gradient", preset.value);

  if (wallpaper.kind === "image" && wallpaper.imageDataUrl) {
    root.style.setProperty("--wallpaper-image", `url("${wallpaper.imageDataUrl}")`);
    document.body.dataset.wallpaper = "image";
  } else {
    root.style.removeProperty("--wallpaper-image");
    document.body.dataset.wallpaper = "gradient";
  }
}

export function resolveThemeMode(themeMode, overrideThemeMode = null) {
  const requested = overrideThemeMode ?? themeMode;
  if (requested === "light" || requested === "dark") {
    return requested;
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function dataImageUrlAllowed(value) {
  return /^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(String(value ?? "").trim());
}

export async function compressImageFile(file, options = {}) {
  const maxWidth = options.maxWidth ?? 1600;
  const maxHeight = options.maxHeight ?? 900;
  const quality = options.quality ?? 0.84;
  const mimeType = options.mimeType ?? "image/webp";

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(maxWidth / bitmap.width, maxHeight / bitmap.height, 1);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");

  canvas.width = width;
  canvas.height = height;
  context.drawImage(bitmap, 0, 0, width, height);

  return canvas.toDataURL(mimeType, quality);
}

export function focusFirstFocusable(container) {
  container
    ?.querySelector(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
    )
    ?.focus();
}
