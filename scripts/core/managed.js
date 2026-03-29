import { dataImageUrlAllowed, uid } from "./utils.js";

function safeText(value, fallback = "") {
  return typeof value === "string" ? value.trim() : fallback;
}

function safeBool(value, fallback = false) {
  return typeof value === "boolean" ? value : fallback;
}

function normalizeAnnouncement(raw) {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const id = safeText(raw.id);
  const title = safeText(raw.title);
  const message = safeText(raw.message);

  if (!id || !message) {
    return null;
  }

  return {
    id,
    title,
    message,
    tone: safeText(raw.tone, "neutral"),
    ctaLabel: safeText(raw.ctaLabel),
    ctaUrl: safeText(raw.ctaUrl)
  };
}

function normalizePresentation(raw) {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const wallpaper = raw.wallpaper && typeof raw.wallpaper === "object"
    ? {
        kind: raw.wallpaper.kind === "image" && dataImageUrlAllowed(raw.wallpaper.imageDataUrl)
          ? "image"
          : "gradient",
        preset: safeText(raw.wallpaper.preset, "solstice"),
        imageDataUrl: dataImageUrlAllowed(raw.wallpaper.imageDataUrl) ? raw.wallpaper.imageDataUrl : "",
        fit: safeText(raw.wallpaper.fit, "cover"),
        blur: Number.isFinite(raw.wallpaper.blur) ? raw.wallpaper.blur : 14,
        overlay: Number.isFinite(raw.wallpaper.overlay) ? raw.wallpaper.overlay : 0.38,
        dimness: Number.isFinite(raw.wallpaper.dimness) ? raw.wallpaper.dimness : 0.18,
        locked: safeBool(raw.wallpaper.locked)
      }
    : null;

  const theme = raw.theme && typeof raw.theme === "object"
    ? {
        mode: ["light", "dark", "system"].includes(raw.theme.mode) ? raw.theme.mode : "system",
        locked: safeBool(raw.theme.locked)
      }
    : null;

  if (!wallpaper && !theme) {
    return null;
  }

  return {
    wallpaper,
    theme
  };
}

export function validateManagedEndpoint(rawValue) {
  const url = new URL(safeText(rawValue));
  if (!["https:", "http:"].includes(url.protocol)) {
    throw new Error("Managed endpoint must use HTTP or HTTPS.");
  }

  return {
    endpoint: url.toString(),
    originPattern: `${url.origin}/*`
  };
}

export async function hasManagedOriginPermission(endpoint) {
  const { originPattern } = validateManagedEndpoint(endpoint);
  return chrome.permissions.contains({
    origins: [originPattern]
  });
}

export async function requestManagedOriginPermission(endpoint) {
  const { originPattern } = validateManagedEndpoint(endpoint);
  return chrome.permissions.request({
    origins: [originPattern]
  });
}

export async function removeManagedOriginPermission(endpoint) {
  const { originPattern } = validateManagedEndpoint(endpoint);
  return chrome.permissions.remove({
    origins: [originPattern]
  });
}

export function shouldRefreshManagedCache(cache, settings, force = false) {
  if (force) {
    return true;
  }

  if (!settings.enabled || !settings.refreshOnStartup || !settings.endpoint) {
    return false;
  }

  if (!cache?.fetchedAt) {
    return true;
  }

  const ageMinutes = (Date.now() - new Date(cache.fetchedAt).getTime()) / 60000;
  return ageMinutes >= Number(settings.cacheTtlMinutes ?? 30);
}

export function normalizeManagedConfig(rawValue) {
  const raw = rawValue && typeof rawValue === "object" ? rawValue : {};
  const cards = [];
  const groups = Array.isArray(raw.groups)
    ? raw.groups.map((group, groupIndex) => {
        const groupId = safeText(group.id) || uid("managed_group");
        const title = safeText(group.title, `Managed ${groupIndex + 1}`);

        if (Array.isArray(group.cards)) {
          group.cards.forEach((card, cardIndex) => {
            const cardId = safeText(card.id) || uid("managed_card");
            cards.push({
              id: cardId,
              groupId,
              title: safeText(card.title, `Managed link ${cardIndex + 1}`),
              url: safeText(card.url),
              note: safeText(card.note),
              tags: Array.isArray(card.tags)
                ? card.tags.filter((tag) => typeof tag === "string").map((tag) => tag.trim()).filter(Boolean)
                : [],
              accent: safeText(card.accent, "#3d8a8c"),
              order: Number.isFinite(card.order) ? card.order : cardIndex,
              pinned: safeBool(card.pinned),
              openInNewTab: safeBool(card.openInNewTab),
              thumbnail: {
                mode: dataImageUrlAllowed(card.thumbnail?.value) ? "dataUrl" : "none",
                value: dataImageUrlAllowed(card.thumbnail?.value) ? card.thumbnail.value : ""
              },
              source: "managed",
              locked: safeBool(card.locked, true),
              createdAt: safeText(card.createdAt, new Date().toISOString()),
              updatedAt: safeText(card.updatedAt, new Date().toISOString()),
              lastOpenedAt: null
            });
          });
        }

        return {
          id: groupId,
          title,
          order: Number.isFinite(group.order) ? group.order : groupIndex,
          pinned: safeBool(group.pinned),
          source: "managed",
          locked: safeBool(group.locked, true),
          workspaceId: "workspace-team-placeholder",
          createdAt: safeText(group.createdAt, new Date().toISOString()),
          updatedAt: safeText(group.updatedAt, new Date().toISOString())
        };
      })
    : [];

  return {
    status: "ready",
    groups: groups.filter((group) => group.title),
    cards: cards.filter((card) => card.title && card.url),
    announcement: normalizeAnnouncement(raw.announcement),
    presentation: normalizePresentation(raw.presentation),
    fetchedAt: new Date().toISOString(),
    error: null
  };
}

export async function fetchManagedConfig(settings) {
  const { endpoint } = validateManagedEndpoint(settings.endpoint);
  const permitted = await hasManagedOriginPermission(endpoint);

  if (!permitted) {
    throw new Error("Managed endpoint permission has not been granted.");
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), Number(settings.timeoutMs ?? 8000));

  try {
    const response = await fetch(endpoint, {
      method: "GET",
      cache: "no-store",
      credentials: "include",
      headers: {
        Accept: "application/json"
      },
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`Managed config request failed (${response.status}).`);
    }

    const payload = await response.json();
    return normalizeManagedConfig(payload);
  } finally {
    window.clearTimeout(timeoutId);
  }
}
