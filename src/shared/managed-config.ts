import { MANAGED_REFRESH_MS } from "./constants";
import type {
  CardRecord,
  GroupRecord,
  ManagedConfigDocument,
  ManagedConfigPayload,
  ManagedConfigSettings,
  ManagedValidationResult
} from "./types";
import { createId, normalizeMediaUrl, normalizeUrl, nowIso } from "./utils";

interface ManagedEndpointValidationOptions {
  trustedByPolicy?: boolean;
}

function isPrivateIpv4Hostname(hostname: string): boolean {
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

function isLikelyInternalManagedHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();

  if (!normalized) {
    return false;
  }

  if (
    normalized === "localhost" ||
    normalized.endsWith(".local") ||
    normalized.endsWith(".internal") ||
    normalized.endsWith(".intra") ||
    normalized.endsWith(".corp") ||
    normalized.endsWith(".lan") ||
    normalized.endsWith(".home") ||
    normalized.endsWith(".internal.company")
  ) {
    return true;
  }

  if (!normalized.includes(".") || normalized.includes(":")) {
    return true;
  }

  return isPrivateIpv4Hostname(normalized);
}

export function normalizeManagedOriginAllowlist(rawOrigins: string[] = []): string[] {
  const uniqueOrigins = new Set<string>();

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

export function validateManagedEndpoint(
  endpointUrl: string,
  allowedOrigins: string[] = [],
  options?: ManagedEndpointValidationOptions
): URL {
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

export function shouldRefreshManagedConfig(settings: ManagedConfigSettings, payload?: ManagedConfigPayload): boolean {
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

function normalizeManagedConfigDocument(
  document: unknown,
  context: { endpointUrl: string; sourceOrigin: string }
): ManagedValidationResult {
  const raw = document as Partial<ManagedConfigDocument>;
  const warnings: string[] = [];
  const stamp = nowIso();

  if (raw.version !== 1) {
    throw new Error("Managed config version must be 1.");
  }

  const groups: GroupRecord[] = [];
  const cards: CardRecord[] = [];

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
          thumbnailUrl: rawCard.thumbnailUrl ? normalizeMediaUrl(rawCard.thumbnailUrl, context.sourceOrigin) : undefined,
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
          `Skipped managed card "${rawCard.title}" because ${
            error instanceof Error ? error.message : "it failed validation"
          }`
        );
      }
    }
  }

  return {
    payload: {
      endpointUrl: context.endpointUrl,
      sourceOrigin: context.sourceOrigin,
      fetchedAt: stamp,
      banner:
        raw.banner && typeof raw.banner === "object"
          ? {
              id: raw.banner.id || createId("banner"),
              text: raw.banner.text?.trim() || "",
              tone: raw.banner.tone === "success" || raw.banner.tone === "warning" ? raw.banner.tone : "info",
              dismissible: raw.banner.dismissible ?? true,
              ctaLabel: raw.banner.ctaLabel?.trim() || undefined,
              ctaUrl: raw.banner.ctaUrl ? normalizeUrl(raw.banner.ctaUrl) : undefined,
              expiresAt: raw.banner.expiresAt?.trim() || undefined
            }
          : undefined,
      branding: raw.branding
        ? {
            companyName: raw.branding.companyName?.trim() || undefined,
            shortName: raw.branding.shortName?.trim() || undefined,
            logoUrl: raw.branding.logoUrl ? normalizeMediaUrl(raw.branding.logoUrl, context.sourceOrigin) : undefined
          }
        : undefined,
      themeOverrides: raw.themeOverrides,
      wallpaper: raw.wallpaper
        ? {
            imageUrl: normalizeMediaUrl(raw.wallpaper.imageUrl, context.sourceOrigin),
            fit: raw.wallpaper.fit,
            blur: raw.wallpaper.blur,
            dimness: raw.wallpaper.dimness,
            overlayOpacity: raw.wallpaper.overlayOpacity
          }
        : undefined,
      groups,
      cards
    },
    warnings
  };
}

export function validateManagedConfigDocument(
  document: unknown,
  endpointUrl: string,
  allowedOrigins: string[] = [],
  options?: ManagedEndpointValidationOptions
): ManagedValidationResult {
  const endpoint = validateManagedEndpoint(endpointUrl, allowedOrigins, options);
  return normalizeManagedConfigDocument(document, {
    endpointUrl: endpoint.toString(),
    sourceOrigin: endpoint.origin
  });
}

export function validateManagedConfigDocumentFromExtension(
  document: unknown,
  sourceLabel = "policy"
): ManagedValidationResult {
  const extensionOrigin = new URL(chrome.runtime.getURL("")).origin;
  return normalizeManagedConfigDocument(document, {
    endpointUrl: chrome.runtime.getURL(sourceLabel),
    sourceOrigin: extensionOrigin
  });
}

export async function fetchManagedConfig(
  endpointUrl: string,
  allowedOrigins: string[] = [],
  options?: ManagedEndpointValidationOptions
): Promise<ManagedValidationResult> {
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
