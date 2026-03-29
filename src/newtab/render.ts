import { DEFAULT_ACCENT } from "../shared/constants";
import type {
  AnnouncementBanner,
  CardInput,
  CardRecord,
  GroupInput,
  GroupRecord,
  PaletteItem,
  SearchEngineId
} from "../shared/types";
import {
  compactUrlLabel,
  computeCardAccent,
  escapeHtml,
  getFaviconUrl,
  getAccentInk,
  resolveAssetUrl
} from "../shared/utils";

interface CardGridOptions {
  activeGroup?: GroupRecord;
  searchQuery: string;
  canDragCards: boolean;
  showNotes: boolean;
  showUrls: boolean;
  showQuickAddTile: boolean;
  enableTagFilters: boolean;
}

export interface WorkspaceNotice {
  eyebrow: string;
  title: string;
  text: string;
  tone: "info" | "success" | "warning";
  primaryAction?: {
    label: string;
    action: string;
    sectionId?: string;
  };
  secondaryAction?: {
    label: string;
    action: string;
    sectionId?: string;
  };
}

export interface SearchLauncherItem {
  id: SearchEngineId;
  title: string;
  host: string;
  isDefault: boolean;
}

export interface SearchTopMatch {
  cardId: string;
  title: string;
  subtitle: string;
}

export interface RecentStripTag {
  label: string;
  count: number;
}

function renderIcon(name: "external-link" | "overflow" | "pin" | "managed" | "lock" | "cards"): string {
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

function renderOnboardingIcon(name: "structure" | "cards" | "tune" | "tabs" | "import" | "shortcuts" | "company"): string {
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

function renderBadge(label: string, modifier = "", extraAttributes = ""): string {
  return `<span class="card-badge ${modifier}" ${extraAttributes}>${escapeHtml(label)}</span>`;
}

function renderCardStatusIcon(
  icon: "pin" | "managed" | "lock",
  label: string,
  modifier = ""
): string {
  return `
    <span class="bookmark-card__status ${modifier}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">
      ${renderIcon(icon)}
    </span>
  `;
}

function renderMetaStat(
  value: number,
  label: string,
  icon: "cards" | "pin",
  options?: {
    subdued?: boolean;
  }
): string {
  return `
    <div class="group-meta__stat ${options?.subdued ? "group-meta__stat--subdued" : ""}" aria-label="${escapeHtml(
      `${value} ${label}`
    )}" title="${escapeHtml(`${value} ${label}`)}">
      <span class="group-meta__stat-icon" aria-hidden="true">${renderIcon(icon)}</span>
      <strong>${value}</strong>
    </div>
  `;
}

function renderCard(
  card: CardRecord,
  group: GroupRecord | undefined,
  canDrag: boolean,
  showNotes: boolean,
  showUrls: boolean,
  options?: {
    enableTagFilters?: boolean;
    showSearchContext?: boolean;
  }
): string {
  const accent = computeCardAccent(card, group);
  const thumbnailUrl = resolveAssetUrl(card.thumbnailUrl);
  const host = compactUrlLabel(card.url);
  const favicon = card.url.startsWith("http") ? getFaviconUrl(card.url, 32) : "";
  const groupBadge = options?.showSearchContext && group ? renderBadge(group.name, "card-badge--group") : "";
  const tagBadge = card.tag
    ? options?.enableTagFilters
      ? renderBadge(
          card.tag,
          "card-badge--interactive",
          `data-action="filter-tag" data-tag="${escapeHtml(card.tag)}" title="Filter this group by ${escapeHtml(card.tag)}"`
        )
      : renderBadge(card.tag)
    : "";
  const badgesHtml = [groupBadge, tagBadge].filter(Boolean).join("");
  const statusIconsHtml = [
    card.pinned ? renderCardStatusIcon("pin", "Pinned bookmark", "bookmark-card__status--pinned") : "",
    card.source === "managed" ? renderCardStatusIcon("managed", "Managed bookmark", "bookmark-card__status--managed") : "",
    card.locked ? renderCardStatusIcon("lock", "Locked bookmark", "bookmark-card__status--locked") : ""
  ]
    .filter(Boolean)
    .join("");
  const dragHandle = canDrag ? `<span class="card-handle" aria-hidden="true">::</span>` : "";
  const isReadOnly = card.source === "managed";
  const menuHtml = `
    <details class="card-menu" ${isReadOnly ? "data-locked='true'" : ""}>
      <summary class="card-menu__toggle" aria-label="Card actions" data-tooltip="More">${renderIcon("overflow")}</summary>
      <div class="card-menu__panel">
        ${
          isReadOnly
            ? `<p class="card-menu__note">This company card is read-only here. Open it or copy it into your personal deck.</p>`
            : ""
        }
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
            ${
              thumbnailUrl
                ? `<img src="${escapeHtml(thumbnailUrl)}" alt="" loading="lazy" />`
                : `
                  <div class="bookmark-card__fallback">
                    <div class="bookmark-card__fallback-mark">${escapeHtml(card.title.slice(0, 1).toUpperCase())}</div>
                    <div class="bookmark-card__fallback-bars"></div>
                  </div>
                `
            }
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

function renderQuickAddTile(activeGroup?: GroupRecord): string {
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

export function renderAnnouncement(banner?: AnnouncementBanner): string {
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
        ${
          banner.ctaUrl && banner.ctaLabel
            ? `<button type="button" class="ghost-button" data-action="open-banner-link" data-url="${escapeHtml(
                banner.ctaUrl
              )}">${escapeHtml(banner.ctaLabel)}</button>`
            : ""
        }
        ${
          banner.dismissible
            ? `<button type="button" class="ghost-button" data-action="dismiss-banner" data-banner-id="${banner.id}">Dismiss</button>`
            : ""
        }
      </div>
    </div>
  `;
}

function renderWorkspaceNoticeAction(
  action: NonNullable<WorkspaceNotice["primaryAction"] | WorkspaceNotice["secondaryAction"]>,
  emphasis: "primary" | "secondary"
): string {
  const attributes = action.sectionId ? ` data-section-id="${escapeHtml(action.sectionId)}"` : "";
  const className = emphasis === "primary" ? "primary-button" : "ghost-button";

  return `<button type="button" class="${className}" data-action="${escapeHtml(action.action)}"${attributes}>${escapeHtml(action.label)}</button>`;
}

export function renderWorkspaceNotice(notice?: WorkspaceNotice): string {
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

export function renderSearchLaunchers(
  query: string,
  matchCount: number,
  launchers: SearchLauncherItem[],
  topMatch?: SearchTopMatch
): string {
  if (!query.trim() || !launchers.length) {
    return "";
  }

  const defaultLauncher = launchers.find((item) => item.isDefault) || launchers[0];
  const secondaryLaunchers = launchers.filter((item) => item.id !== defaultLauncher.id);
  const summary =
    matchCount > 0
      ? `${matchCount} deck match${matchCount === 1 ? "" : "es"}`
      : "No deck matches yet";

  return `
    <div class="search-launcher-shell">
      <div class="search-launcher-shell__summary">
        <span class="status-chip">${escapeHtml(summary)}</span>
        <p>Keep filtering locally, open the strongest deck hit, or send the same query to the web without leaving this board.</p>
      </div>
      <div class="search-launcher-shell__primary" role="group" aria-label="Search actions">
        ${
          topMatch
            ? `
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
            `
            : ""
        }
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
      ${
        secondaryLaunchers.length
          ? `
            <div class="search-launcher-shell__actions" role="group" aria-label="Other web search engines">
              ${secondaryLaunchers
                .map(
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
                )
                .join("")}
            </div>
          `
          : ""
      }
    </div>
  `;
}

export function renderGroupMeta(
  activeGroup: GroupRecord | undefined,
  _visibleCards: CardRecord[],
  searchQuery: string
): string {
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

export function renderGroupStats(visibleCards: CardRecord[], searchQuery: string): string {
  const visibleCardCount = visibleCards.length;
  const pinnedCount = visibleCards.filter((card) => card.pinned).length;
  const countLabel = searchQuery
    ? visibleCardCount === 1
      ? "match"
      : "matches"
    : visibleCardCount === 1
      ? "link"
      : "links";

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

export function renderGroupToolbar(
  activeGroup: GroupRecord | undefined,
  visibleCards: CardRecord[],
  searchQuery: string
): string {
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

  const editButton =
    activeGroup!.source === "personal"
      ? `
        <button
          type="button"
          class="ghost-button group-actions__button"
          data-action="edit-group"
          data-group-id="${activeGroup!.id}"
        >
          Edit group
        </button>
      `
      : "";
  const actionRowClass = editButton
    ? "group-actions__row"
    : "group-actions__row group-actions__row--single";

  return `
    <div class="group-actions">
      <div class="${actionRowClass}">
        <button type="button" class="ghost-button group-actions__button group-actions__button--accent" data-action="new-group">
          New group
        </button>
        ${editButton}
      </div>
      <div class="group-actions__row group-actions__row--single">
        <button type="button" class="ghost-button group-actions__button" data-action="open-group-all" data-group-id="${activeGroup!.id}">
          Open all
        </button>
      </div>
    </div>
  `;
}

export function renderGroupTabs(
  groups: GroupRecord[],
  activeGroupId: string | undefined,
  highlightedDropGroupId?: string,
  options?: {
    canToggleOverflow?: boolean;
    groupsExpanded?: boolean;
    hiddenCount?: number;
  }
): string {
  const tabs = groups
    .map((group) => {
      const classes = [
        "group-tab",
        group.id === activeGroupId ? "group-tab--active" : "",
        highlightedDropGroupId === group.id ? "group-tab--drop-target" : ""
      ]
        .filter(Boolean)
        .join(" ");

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
    })
    .join("");

  return tabs;
}

export function renderRecentStrip(
  cards: CardRecord[],
  groups: GroupRecord[],
  style: "full" | "slim" = "full",
  options?: {
    tags?: RecentStripTag[];
    activeTag?: string;
    activeGroupName?: string;
    filteredCount?: number;
    totalGroupCardCount?: number;
  }
): string {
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
      ${cards
        .map((card) => {
          const group = groupById.get(card.groupId);
          const accent = computeCardAccent(card, group);
          const thumbnailUrl = resolveAssetUrl(card.thumbnailUrl);
          const favicon = card.url.startsWith("http") ? getFaviconUrl(card.url, 32) : "";
          const mediaMarkup = thumbnailUrl
            ? `<img src="${escapeHtml(thumbnailUrl)}" alt="" loading="lazy" />`
            : favicon
              ? `<img class="recent-card__favicon" src="${favicon}" alt="" />`
              : `<span class="recent-card__thumb-mark">${escapeHtml(card.title.slice(0, 1).toUpperCase())}</span>`;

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
        })
        .join("")}
      ${
        tags.length
          ? `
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
                ${tags
                  .map(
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
                  )
                  .join("")}
              </div>
            </aside>
          `
          : ""
      }
    </div>
  `;
}

export function renderCardGrid(cards: CardRecord[], groups: GroupRecord[], options: CardGridOptions): string {
  const groupById = new Map(groups.map((group) => [group.id, group]));

  if (!cards.length && !options.showQuickAddTile) {
    return "";
  }

  const cardsHtml = cards
    .map((card) =>
      renderCard(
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
    )
    .join("");

  return options.showQuickAddTile ? `${cardsHtml}${renderQuickAddTile(options.activeGroup)}` : cardsHtml;
}

export function renderEmptyState(activeGroup: GroupRecord | undefined, searchQuery: string, activeTagFilter?: string): string {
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

export function renderCommandPalette(
  items: PaletteItem[],
  query: string,
  selectedIndex: number,
  showTips: boolean
): string {
  const typeLabel = (type: PaletteItem["type"]): string => {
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
        ${
          items.length
            ? items
                .map((item, index) => {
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
                })
                .join("")
            : `<div class="palette-empty">Nothing matched. Try a different keyword.</div>`
        }
      </div>
      ${
        showTips
          ? `
            <div class="palette-shell__footer">
              <span>Enter to launch</span>
              <span>Up and Down to move</span>
              <span>Esc to close</span>
              <span>Paste a URL to quick-add</span>
            </div>
          `
          : ""
      }
    </div>
  `;
}

export function renderCardEditorDialog(params: {
  mode: "create" | "edit";
  groups: GroupRecord[];
  card?: CardRecord;
  initial?: Partial<CardInput>;
  duplicateMessage?: string;
}): string {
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
            ${params.groups
              .map(
                (group) =>
                  `<option value="${group.id}" ${group.id === groupId ? "selected" : ""}>${escapeHtml(group.name)}</option>`
              )
              .join("")}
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
          ${
            thumbnailUrl
              ? `<img src="${escapeHtml(thumbnailUrl)}" alt="" />`
              : `<div class="preview-fetch-panel__placeholder">No thumbnail stored yet</div>`
          }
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

export function renderGroupEditorDialog(params: {
  mode: "create" | "edit";
  group?: GroupRecord;
  initial?: Partial<GroupInput>;
}): string {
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
        ${
          params.mode === "edit"
            ? `<button type="button" class="ghost-button" data-action="delete-group" data-group-id="${group?.id || ""}">Delete group</button>`
            : ""
        }
        <button type="button" class="ghost-button" data-action="close-dialog">Cancel</button>
        <button type="submit" class="primary-button">${params.mode === "create" ? "Create group" : "Save group"}</button>
      </footer>
    </form>
  `;
}

export function renderConfirmDialog(params: {
  title: string;
  body: string;
  confirmLabel: string;
  confirmAction: string;
  tone?: "danger" | "accent";
  data?: Record<string, string>;
}): string {
  const dataAttributes = Object.entries(params.data || {})
    .map(([key, value]) => `data-${key.replace(/[A-Z]/g, (match) => `-${match.toLowerCase()}`)}="${escapeHtml(value)}"`)
    .join(" ");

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

export function renderOnboardingDialog(): string {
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
