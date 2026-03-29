import { faviconUrl } from "./core/favicons.js";
import { importBookmarkFolderIntoState, listBookmarkFolders } from "./core/import-export.js";
import { fetchManagedConfig, shouldRefreshManagedCache } from "./core/managed.js";
import { loadState, saveState, subscribeState, updateState } from "./core/storage.js";
import {
  applyRootAppearance,
  canonicalizeUrl,
  cardMatchesQuery,
  compressImageFile,
  dataImageUrlAllowed,
  debounce,
  focusFirstFocusable,
  formatRelativeTime,
  hostnameFromUrl,
  isMacPlatform,
  moveItem,
  normalizeUrl,
  prettyUrl,
  sortCards,
  sortGroups,
  splitTags,
  uid
} from "./core/utils.js";

const dom = {
  groupRail: document.querySelector("#groupRail"),
  announcementSlot: document.querySelector("#announcementSlot"),
  inlineSearch: document.querySelector("#inlineSearch"),
  searchLauncher: document.querySelector("#searchLauncher"),
  focusToggle: document.querySelector("#focusToggle"),
  addCardButton: document.querySelector("#addCardButton"),
  addGroupButton: document.querySelector("#addGroupButton"),
  settingsButton: document.querySelector("#settingsButton"),
  refreshManagedButton: document.querySelector("#refreshManagedButton"),
  importBookmarksButton: document.querySelector("#importBookmarksButton"),
  openAllButton: document.querySelector("#openAllButton"),
  groupHeader: document.querySelector("#groupHeader"),
  gridMeta: document.querySelector("#gridMeta"),
  cardGrid: document.querySelector("#cardGrid"),
  emptyState: document.querySelector("#emptyState"),
  recentSection: document.querySelector("#recentSection"),
  sortModeSelect: document.querySelector("#sortModeSelect"),
  cardDialog: document.querySelector("#cardDialog"),
  cardForm: document.querySelector("#cardForm"),
  cardDialogTitle: document.querySelector("#cardDialogTitle"),
  cardIdField: document.querySelector("#cardIdField"),
  cardTitleField: document.querySelector("#cardTitleField"),
  cardUrlField: document.querySelector("#cardUrlField"),
  cardGroupField: document.querySelector("#cardGroupField"),
  cardNoteField: document.querySelector("#cardNoteField"),
  cardTagsField: document.querySelector("#cardTagsField"),
  cardAccentField: document.querySelector("#cardAccentField"),
  cardPinnedField: document.querySelector("#cardPinnedField"),
  cardNewTabField: document.querySelector("#cardNewTabField"),
  thumbnailUrlField: document.querySelector("#thumbnailUrlField"),
  duplicateWarning: document.querySelector("#duplicateWarning"),
  thumbnailPreview: document.querySelector("#thumbnailPreview"),
  uploadThumbnailButton: document.querySelector("#uploadThumbnailButton"),
  clearThumbnailButton: document.querySelector("#clearThumbnailButton"),
  thumbnailUploadInput: document.querySelector("#thumbnailUploadInput"),
  deleteCardButton: document.querySelector("#deleteCardButton"),
  groupDialog: document.querySelector("#groupDialog"),
  groupForm: document.querySelector("#groupForm"),
  groupDialogTitle: document.querySelector("#groupDialogTitle"),
  groupIdField: document.querySelector("#groupIdField"),
  groupNameField: document.querySelector("#groupNameField"),
  groupPinnedField: document.querySelector("#groupPinnedField"),
  deleteGroupButton: document.querySelector("#deleteGroupButton"),
  paletteDialog: document.querySelector("#paletteDialog"),
  paletteInput: document.querySelector("#paletteInput"),
  paletteResults: document.querySelector("#paletteResults"),
  paletteTip: document.querySelector("#paletteTip"),
  importDialog: document.querySelector("#importDialog"),
  importBookmarksForm: document.querySelector("#importBookmarksForm"),
  bookmarkFolderField: document.querySelector("#bookmarkFolderField"),
  bookmarkTargetGroupField: document.querySelector("#bookmarkTargetGroupField"),
  bookmarkCreateGroupField: document.querySelector("#bookmarkCreateGroupField"),
  confirmDialog: document.querySelector("#confirmDialog"),
  confirmForm: document.querySelector("#confirmForm"),
  confirmTitle: document.querySelector("#confirmTitle"),
  confirmDescription: document.querySelector("#confirmDescription"),
  confirmAcceptButton: document.querySelector("#confirmAcceptButton")
};

const ui = {
  activeGroupId: "",
  searchQuery: "",
  filter: "all",
  cardMode: "create",
  groupMode: "create",
  editingCardId: "",
  editingGroupId: "",
  draggedGroupId: "",
  draggedCardId: "",
  paletteSelection: 0,
  paletteQuery: "",
  paletteResults: [],
  confirmResolver: null
};

let state = null;
let unsubscribe = null;
let bookmarkFolders = [];
let toastStack = null;

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function ensureToastStack() {
  if (!toastStack) {
    toastStack = document.createElement("div");
    toastStack.className = "toast-stack";
    document.body.append(toastStack);
  }
  return toastStack;
}

function showToast(title, message = "") {
  const stack = ensureToastStack();
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.innerHTML = `<strong>${escapeHtml(title)}</strong><span>${escapeHtml(message)}</span>`;
  stack.append(toast);
  window.setTimeout(() => toast.remove(), 3600);
}

function getPersonalGroups() {
  return state.groups ?? [];
}

function getManagedGroups() {
  return state.managed?.cache?.groups ?? [];
}

function getAllGroups() {
  return sortGroups([...getPersonalGroups(), ...getManagedGroups()]);
}

function getPersonalCards() {
  return state.cards ?? [];
}

function getManagedCards() {
  return state.managed?.cache?.cards ?? [];
}

function getAllCards() {
  return [...getPersonalCards(), ...getManagedCards()];
}

function getGroupById(groupId) {
  return getAllGroups().find((group) => group.id === groupId) ?? null;
}

function getCardById(cardId) {
  return getAllCards().find((card) => card.id === cardId) ?? null;
}

function getActiveGroup() {
  const groups = getAllGroups();
  return groups.find((group) => group.id === ui.activeGroupId) ?? groups[0] ?? null;
}

function ensureActiveGroup() {
  const active = getActiveGroup();
  if (active && ui.activeGroupId !== active.id) {
    ui.activeGroupId = active.id;
  }
}

function resolveManagedAppearanceOverrides() {
  const overrides = {};
  const presentation = state.managed?.cache?.presentation;
  if (!presentation) {
    return overrides;
  }

  if (presentation.theme?.mode && (presentation.theme.locked || state.preferences.themeMode === "system")) {
    overrides.themeMode = presentation.theme.mode;
  }

  const userHasImageWallpaper =
    state.preferences.wallpaper.kind === "image" && Boolean(state.preferences.wallpaper.imageDataUrl);

  if (presentation.wallpaper && (presentation.wallpaper.locked || !userHasImageWallpaper)) {
    overrides.wallpaper = presentation.wallpaper;
  }

  return overrides;
}

function getDuplicateCountMap() {
  const counts = new Map();
  getAllCards().forEach((card) => {
    const key = canonicalizeUrl(card.url);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  return counts;
}

function cardPassesFilter(card) {
  if (ui.filter === "all") {
    return true;
  }
  if (ui.filter === "personal") {
    return card.source !== "managed";
  }
  if (ui.filter === "managed") {
    return card.source === "managed";
  }
  if (ui.filter === "pinned") {
    return Boolean(card.pinned);
  }
  return true;
}

function getVisibleCards() {
  const allGroups = getAllGroups();
  const searchActive = Boolean(ui.searchQuery.trim());
  const groupTitleMap = new Map(allGroups.map((group) => [group.id, group.title]));
  let cards = searchActive
    ? getAllCards().filter((card) => cardMatchesQuery(card, groupTitleMap.get(card.groupId) ?? "", ui.searchQuery))
    : getAllCards().filter((card) => card.groupId === getActiveGroup()?.id);

  cards = cards.filter(cardPassesFilter);
  return sortCards(cards, state.preferences.sortMode);
}

function getRecentItems() {
  const currentCards = new Map(getAllCards().map((card) => [`${card.source}:${card.id}`, card]));
  return (state.recent ?? [])
    .map((entry) => {
      const match = currentCards.get(`${entry.source}:${entry.cardId}`);
      if (match) {
        return {
          ...match,
          openedAt: entry.openedAt
        };
      }
      return entry.url
        ? {
            id: entry.cardId,
            source: entry.source,
            title: entry.title,
            url: entry.url,
            groupId: entry.groupId,
            note: "",
            tags: [],
            accent: "#d9954a",
            thumbnail: { mode: "none", value: "" },
            openInNewTab: false,
            pinned: false,
            openedAt: entry.openedAt
          }
        : null;
    })
    .filter(Boolean)
    .slice(0, state.preferences.recentSectionEnabled ? 6 : 0);
}

function createPaletteCommands() {
  const activeGroup = getActiveGroup();
  return [
    {
      id: "cmd_add_card",
      kind: "command",
      title: "Add bookmark",
      meta: activeGroup ? `Add a card to ${activeGroup.title}` : "Create a new card",
      action: () => openCardDialog("create")
    },
    {
      id: "cmd_add_group",
      kind: "command",
      title: "Create group",
      meta: "Add a new tab group",
      action: () => openGroupDialog("create")
    },
    {
      id: "cmd_settings",
      kind: "command",
      title: "Open settings",
      meta: "Adjust themes, wallpaper, backups, and managed content",
      action: () => chrome.runtime.openOptionsPage()
    },
    {
      id: "cmd_focus",
      kind: "command",
      title: state.preferences.focusMode ? "Disable focus mode" : "Enable focus mode",
      meta: "Reduce or restore secondary chrome",
      action: () => toggleFocusMode()
    },
    {
      id: "cmd_import",
      kind: "command",
      title: "Import browser bookmarks",
      meta: "Bring a bookmark folder into DeckDuck",
      action: () => openImportDialog()
    }
  ];
}

function computePaletteResults(query) {
  const normalizedQuery = query.trim().toLowerCase();
  const results = [];

  results.push(...createPaletteCommands());

  getAllGroups().forEach((group) => {
    if (!normalizedQuery || group.title.toLowerCase().includes(normalizedQuery)) {
      results.push({
        id: `group_${group.id}`,
        kind: "group",
        title: group.title,
        meta: group.source === "managed" ? "Managed group" : "Personal group",
        action: () => {
          ui.activeGroupId = group.id;
          ui.searchQuery = "";
          dom.inlineSearch.value = "";
          render();
        }
      });
    }
  });

  getAllCards().forEach((card) => {
    const groupTitle = getGroupById(card.groupId)?.title ?? "";
    if (!normalizedQuery || cardMatchesQuery(card, groupTitle, normalizedQuery)) {
      results.push({
        id: `card_${card.id}`,
        kind: "card",
        title: card.title,
        meta: `${groupTitle || "Unsorted"} · ${prettyUrl(card.url)}`,
        action: () => openCard(card, card.openInNewTab ? "new-tab" : "current")
      });
    }
  });

  const deduped = [];
  const seen = new Set();
  results.forEach((item) => {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      deduped.push(item);
    }
  });
  return deduped.slice(0, 18);
}

function buildEmptyStateMarkup() {
  const searchActive = Boolean(ui.searchQuery.trim());
  const title = searchActive ? "No results matched that search" : "Start building your deck";
  const copy = searchActive
    ? "Try a different keyword, clear a filter, or use the command palette to jump elsewhere."
    : "Add a bookmark, import a browser folder, or create a group to get DeckDuck moving.";
  return `
    <div class="empty-state-illustration" aria-hidden="true"></div>
    <p class="eyebrow">Nothing here yet</p>
    <h2>${escapeHtml(title)}</h2>
    <p>${escapeHtml(copy)}</p>
    <div class="group-header-actions" style="justify-content:center; margin-top: 1rem;">
      <button class="primary-button" type="button" data-action="empty-add-card">Add Link</button>
      <button class="ghost-button" type="button" data-action="empty-import">Import Bookmarks</button>
      <button class="ghost-button" type="button" data-action="empty-new-group">New Group</button>
    </div>
  `;
}

function renderAnnouncement() {
  const announcement = state.managed?.cache?.announcement;
  if (!announcement || state.meta.dismissedAnnouncements.includes(announcement.id)) {
    dom.announcementSlot.innerHTML = "";
    return;
  }

  dom.announcementSlot.innerHTML = `
    <div class="announcement-card">
      <div>
        <p class="eyebrow">Announcement</p>
        <h2>${escapeHtml(announcement.title || "Managed Update")}</h2>
        <p>${escapeHtml(announcement.message)}</p>
      </div>
      <div class="group-header-actions">
        ${
          announcement.ctaLabel && announcement.ctaUrl
            ? `<button class="primary-button" type="button" data-action="announcement-cta">${escapeHtml(announcement.ctaLabel)}</button>`
            : ""
        }
        <button class="ghost-button" type="button" data-action="dismiss-announcement">Dismiss</button>
      </div>
    </div>
  `;
}

function renderGroupRail() {
  const activeGroup = getActiveGroup();
  dom.groupRail.innerHTML = getAllGroups()
    .map((group) => {
      const active = activeGroup?.id === group.id;
      const draggable = group.source !== "managed";
      return `
        <div class="group-tab-shell ${active ? "is-active" : ""}" data-group-id="${group.id}" draggable="${draggable}">
          <button
            class="group-tab ${active ? "is-active" : ""} ${group.source === "managed" ? "is-managed" : ""}"
            type="button"
            role="tab"
            aria-selected="${active ? "true" : "false"}"
            data-action="activate-group"
            data-group-id="${group.id}"
          >
            <span>${escapeHtml(group.title)}</span>
            ${group.pinned ? '<span class="pin-mark" aria-hidden="true">*</span>' : ""}
            ${group.source === "managed" ? '<span class="status-badge is-managed">M</span>' : ""}
          </button>
        </div>
      `;
    })
    .join("");
}

function renderGroupHeader() {
  const activeGroup = getActiveGroup();
  const visibleCards = getVisibleCards();
  const searchActive = Boolean(ui.searchQuery.trim());
  const managedStatus = state.preferences.managed.enabled
    ? `Managed: ${state.managed.cache.status}${state.managed.cache.fetchedAt ? ` · ${formatRelativeTime(state.managed.cache.fetchedAt)}` : ""}`
    : "Managed config disabled";

  if (searchActive) {
    dom.groupHeader.innerHTML = `
      <div>
        <p class="eyebrow">Search results</p>
        <h2>${visibleCards.length} result${visibleCards.length === 1 ? "" : "s"}</h2>
        <p>${escapeHtml(managedStatus)}</p>
      </div>
      <div class="group-header-actions">
        <button class="ghost-button" type="button" data-action="clear-search">Clear Search</button>
        <button class="primary-button" type="button" data-action="open-palette">Open Palette</button>
      </div>
    `;
    return;
  }

  dom.groupHeader.innerHTML = `
    <div>
      <p class="eyebrow">${activeGroup?.source === "managed" ? "Managed group" : "Current group"}</p>
      <h2>${escapeHtml(activeGroup?.title ?? "No groups")}</h2>
      <p>${visibleCards.length} card${visibleCards.length === 1 ? "" : "s"} · ${escapeHtml(managedStatus)}</p>
    </div>
    <div class="group-header-actions">
      <button class="ghost-button" type="button" data-action="open-all-group">Open All</button>
      ${
        activeGroup?.source === "managed"
          ? '<button class="ghost-button" type="button" data-action="copy-managed-group">Copy Group Structure</button>'
          : `
              <button class="ghost-button" type="button" data-action="rename-group">Rename</button>
              <button class="ghost-button" type="button" data-action="add-card">Add Link</button>
              <button class="danger-button" type="button" data-action="delete-group">Delete</button>
            `
      }
    </div>
  `;
}

function renderRecentSection() {
  const items = getRecentItems();
  const shouldShow = Boolean(items.length) && !ui.searchQuery.trim() && state.preferences.recentSectionEnabled;

  if (!shouldShow) {
    dom.recentSection.classList.remove("is-visible");
    dom.recentSection.innerHTML = "";
    return;
  }

  dom.recentSection.classList.add("is-visible");
  dom.recentSection.innerHTML = `
    <p class="eyebrow">Recently used</p>
    <div class="recent-row">
      ${items
        .map(
          (item) => `
            <button class="recent-card" type="button" data-action="open-recent" data-card-id="${item.id}" data-source="${item.source}">
              <img class="card-favicon" src="${escapeHtml(faviconUrl(item.url, 32))}" alt="">
              <span>
                <p class="recent-card-title">${escapeHtml(item.title)}</p>
                <p class="recent-card-meta">${escapeHtml(prettyUrl(item.url))} · ${escapeHtml(formatRelativeTime(item.openedAt))}</p>
              </span>
            </button>
          `
        )
        .join("")}
    </div>
  `;
}

function renderGridMeta() {
  const visibleCards = getVisibleCards();
  const activeGroup = getActiveGroup();
  const searchActive = Boolean(ui.searchQuery.trim());
  const managedInfo =
    state.preferences.managed.enabled && state.managed.cache.error
      ? `Managed refresh issue: ${state.managed.cache.error}`
      : searchActive
        ? `Searching across ${getAllGroups().length} groups`
        : activeGroup
          ? `${activeGroup.source === "managed" ? "Managed" : "Personal"} group`
          : "No active group";

  dom.gridMeta.innerHTML = `
    <div>
      <p class="eyebrow">${searchActive ? "Cross-group view" : "Grid overview"}</p>
      <p>${visibleCards.length} visible card${visibleCards.length === 1 ? "" : "s"} · ${escapeHtml(managedInfo)}</p>
    </div>
    <div class="group-header-actions">
      <button class="chip-button ${ui.filter === "all" ? "is-active" : ""}" type="button" data-action="set-filter" data-filter="all">All</button>
      <button class="chip-button ${ui.filter === "personal" ? "is-active" : ""}" type="button" data-action="set-filter" data-filter="personal">Personal</button>
      <button class="chip-button ${ui.filter === "managed" ? "is-active" : ""}" type="button" data-action="set-filter" data-filter="managed">Managed</button>
      <button class="chip-button ${ui.filter === "pinned" ? "is-active" : ""}" type="button" data-action="set-filter" data-filter="pinned">Pinned</button>
    </div>
  `;
}

function renderCardGrid() {
  const activeGroup = getActiveGroup();
  const cards = getVisibleCards();
  const duplicateMap = getDuplicateCountMap();
  const searchActive = Boolean(ui.searchQuery.trim());

  dom.cardGrid.innerHTML = cards
    .map((card) => {
      const group = getGroupById(card.groupId);
      const duplicateCount = duplicateMap.get(canonicalizeUrl(card.url)) ?? 1;
      const showThumbnail = card.thumbnail?.mode === "dataUrl" && card.thumbnail.value;
      const canReorder =
        !searchActive &&
        state.preferences.sortMode === "manual" &&
        activeGroup?.source !== "managed" &&
        activeGroup?.id === card.groupId &&
        card.source !== "managed";

      return `
        <article
          class="card"
          data-card-id="${card.id}"
          data-source="${card.source}"
          draggable="${canReorder}"
          style="--card-accent:${escapeHtml(card.accent || "#d9954a")};"
        >
          <button class="card-primary" type="button" data-action="open-card" data-card-id="${card.id}">
            <div class="card-preview">
              ${
                showThumbnail
                  ? `<img class="card-thumbnail" src="${card.thumbnail.value}" alt="">`
                  : `
                      <div class="card-preview-fallback">
                        <div class="fallback-mark">${escapeHtml(card.title.trim().slice(0, 1).toUpperCase() || "D")}</div>
                      </div>
                    `
              }
            </div>
            <div class="card-body">
              <div class="card-topline">
                <img class="card-favicon" src="${escapeHtml(faviconUrl(card.url, 32))}" alt="">
                <h3 class="card-title">${escapeHtml(card.title)}</h3>
                ${card.pinned ? '<span class="status-badge">Featured</span>' : ""}
              </div>
              ${
                state.preferences.showNotes && card.note
                  ? `<p class="card-note">${escapeHtml(card.note)}</p>`
                  : ""
              }
              <div class="card-tags">
                ${
                  state.preferences.showUrls
                    ? `<span class="card-url">${escapeHtml(prettyUrl(card.url))}</span>`
                    : ""
                }
                ${searchActive ? `<span class="card-group-label">${escapeHtml(group?.title ?? "Group")}</span>` : ""}
                ${card.source === "managed" ? '<span class="status-badge is-managed">M</span>' : ""}
                ${
                  duplicateCount > 1
                    ? `<span class="card-duplicate-badge">Dupes ${duplicateCount}</span>`
                    : ""
                }
                ${(card.tags ?? []).map((tag) => `<span class="tag-chip">${escapeHtml(tag)}</span>`).join("")}
              </div>
            </div>
          </button>
          <div class="card-body" style="padding-top:0; margin-top:-0.25rem;">
            <div class="card-footer">
              <div class="card-actions">
                ${
                  card.source !== "managed"
                    ? `<button class="mini-icon-button" type="button" data-action="toggle-pin" data-card-id="${card.id}" aria-pressed="${card.pinned ? "true" : "false"}">${card.pinned ? "Unfeature" : "Feature"}</button>`
                    : `<button class="mini-icon-button" type="button" data-action="copy-managed-card" data-card-id="${card.id}">Copy</button>`
                }
              </div>
              <details class="card-menu">
                <summary class="mini-icon-button" aria-label="Card actions">...</summary>
                <div class="menu-list">
                  <button type="button" data-action="open-card" data-card-id="${card.id}">Open here</button>
                  <button type="button" data-action="open-card-new" data-card-id="${card.id}">Open in new tab</button>
                  ${
                    card.source === "managed"
                      ? `<button type="button" data-action="copy-managed-card" data-card-id="${card.id}">Copy into personal deck</button>`
                      : `
                          <button type="button" data-action="edit-card" data-card-id="${card.id}">Edit</button>
                          <button type="button" data-action="duplicate-card" data-card-id="${card.id}">Duplicate</button>
                          <button type="button" data-action="delete-card" data-card-id="${card.id}">Delete</button>
                        `
                  }
                </div>
              </details>
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  const shouldShowEmpty = cards.length === 0;
  dom.emptyState.hidden = !shouldShowEmpty;
  if (shouldShowEmpty) {
    dom.emptyState.innerHTML = buildEmptyStateMarkup();
  }
}

function renderPalette() {
  ui.paletteResults = computePaletteResults(ui.paletteQuery);
  ui.paletteSelection = Math.min(ui.paletteSelection, Math.max(ui.paletteResults.length - 1, 0));

  dom.paletteTip.textContent = state.preferences.showPaletteTips
    ? `${isMacPlatform() ? "Cmd" : "Ctrl"}+K to open, arrows to move, Enter to launch`
    : "";

  dom.paletteResults.innerHTML = ui.paletteResults
    .map((item, index) => {
      const selected = index === ui.paletteSelection;
      return `
        <button class="palette-result ${selected ? "is-selected" : ""}" type="button" data-action="palette-result" data-index="${index}">
          <span class="status-badge">${escapeHtml(item.kind.slice(0, 1).toUpperCase())}</span>
          <span>
            <p class="palette-result-title">${escapeHtml(item.title)}</p>
            <p class="palette-result-meta">${escapeHtml(item.meta)}</p>
          </span>
          <span class="palette-result-meta">${escapeHtml(item.kind)}</span>
        </button>
      `;
    })
    .join("");
}

function renderOnboarding() {
  const existing = document.querySelector(".onboarding-overlay");
  if (state.onboardingCompleted) {
    existing?.remove();
    return;
  }

  if (!existing) {
    const overlay = document.createElement("div");
    overlay.className = "onboarding-overlay";
    overlay.innerHTML = `
      <div class="onboarding-card">
        <p class="eyebrow">Welcome to DeckDuck</p>
        <h2>Build a faster workplace launch pad</h2>
        <p class="card-note">Your data stays local. Start with the sample deck, import browser bookmarks, or head to settings to tune the look and feel.</p>
        <div class="onboarding-grid">
          <section class="onboarding-step">
            <h3>Sample deck</h3>
            <p>Keep the starter cards and replace them as you go.</p>
          </section>
          <section class="onboarding-step">
            <h3>Browser import</h3>
            <p>Pull a folder from browser bookmarks into a DeckDuck group.</p>
          </section>
          <section class="onboarding-step">
            <h3>Settings</h3>
            <p>Switch themes, upload a wallpaper, configure backups, and manage optional company content.</p>
          </section>
        </div>
        <div class="group-header-actions" style="margin-top:1rem;">
          <button class="primary-button" type="button" data-action="finish-onboarding">Use sample deck</button>
          <button class="ghost-button" type="button" data-action="onboarding-import">Import bookmarks</button>
          <button class="ghost-button" type="button" data-action="onboarding-settings">Open settings</button>
        </div>
      </div>
    `;
    document.body.append(overlay);
  }
}

function render() {
  ensureActiveGroup();
  applyRootAppearance(state.preferences, resolveManagedAppearanceOverrides());
  dom.inlineSearch.value = ui.searchQuery;
  dom.sortModeSelect.value = state.preferences.sortMode;
  dom.focusToggle.setAttribute("aria-pressed", String(Boolean(state.preferences.focusMode)));
  document.querySelectorAll(".filter-pill").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.filter === ui.filter);
  });
  renderAnnouncement();
  renderGroupRail();
  renderGroupHeader();
  renderRecentSection();
  renderGridMeta();
  renderCardGrid();
  renderPalette();
  renderOnboarding();
}

async function persist(nextStateOrUpdater) {
  state =
    typeof nextStateOrUpdater === "function"
      ? await updateState(nextStateOrUpdater)
      : await saveState(nextStateOrUpdater);
  render();
}

function closeOpenMenus() {
  document.querySelectorAll("details[open]").forEach((details) => {
    details.removeAttribute("open");
  });
}

async function markOnboardingComplete() {
  if (state.onboardingCompleted) {
    return;
  }
  await persist((draft) => {
    draft.onboardingCompleted = true;
  });
}

function populateCardGroupChoices(selectedGroupId = "") {
  const groups = getPersonalGroups();
  dom.cardGroupField.innerHTML = groups
    .map((group) => `<option value="${group.id}">${escapeHtml(group.title)}</option>`)
    .join("");

  const baseGroupId = getActiveGroup()?.source === "managed" ? getPersonalGroups()[0]?.id : getActiveGroup()?.id;
  const nextValue = selectedGroupId || baseGroupId;
  if (nextValue) {
    dom.cardGroupField.value = nextValue;
  }
}

function renderThumbnailPreview() {
  const value = dom.thumbnailUrlField.value.trim();
  dom.thumbnailPreview.innerHTML = value && dataImageUrlAllowed(value)
    ? `<img src="${value}" alt="">`
    : '<p class="card-note">Upload a local image or paste a data URL to store the thumbnail locally.</p>';
}

function updateDuplicateWarning(excludeCardId = "") {
  try {
    const normalizedUrl = normalizeUrl(dom.cardUrlField.value);
    const canonical = canonicalizeUrl(normalizedUrl);
    const duplicates = getAllCards().filter((card) => canonicalizeUrl(card.url) === canonical && card.id !== excludeCardId);
    if (duplicates.length) {
      dom.duplicateWarning.hidden = false;
      dom.duplicateWarning.textContent = `Duplicate detected: ${duplicates.length} existing card${duplicates.length === 1 ? "" : "s"} already use this URL.`;
    } else {
      dom.duplicateWarning.hidden = true;
      dom.duplicateWarning.textContent = "";
    }
  } catch {
    dom.duplicateWarning.hidden = true;
  }
}

function openCardDialog(mode, cardId = "") {
  ui.cardMode = mode;
  ui.editingCardId = cardId;
  const activeGroup = getActiveGroup();
  const baseGroupId = activeGroup?.source === "managed" ? getPersonalGroups()[0]?.id : activeGroup?.id;

  populateCardGroupChoices(baseGroupId);
  dom.cardDialogTitle.textContent = mode === "edit" ? "Edit bookmark" : "Add bookmark";
  dom.deleteCardButton.hidden = mode !== "edit";

  if (mode === "edit") {
    const card = getCardById(cardId);
    if (!card || card.source === "managed") {
      showToast("Managed cards are locked", "Copy the card into your personal deck to customize it.");
      return;
    }
    dom.cardIdField.value = card.id;
    dom.cardTitleField.value = card.title;
    dom.cardUrlField.value = card.url;
    dom.cardGroupField.value = card.groupId;
    dom.cardNoteField.value = card.note ?? "";
    dom.cardTagsField.value = (card.tags ?? []).join(", ");
    dom.cardAccentField.value = card.accent ?? "#d9954a";
    dom.cardPinnedField.checked = Boolean(card.pinned);
    dom.cardNewTabField.checked = Boolean(card.openInNewTab);
    dom.thumbnailUrlField.value = card.thumbnail?.mode === "dataUrl" ? card.thumbnail.value : "";
  } else {
    dom.cardIdField.value = "";
    dom.cardTitleField.value = "";
    dom.cardUrlField.value = "";
    dom.cardNoteField.value = "";
    dom.cardTagsField.value = "";
    dom.cardAccentField.value = "#d9954a";
    dom.cardPinnedField.checked = false;
    dom.cardNewTabField.checked = false;
    dom.thumbnailUrlField.value = "";
  }

  updateDuplicateWarning(dom.cardIdField.value);
  renderThumbnailPreview();
  dom.cardDialog.showModal();
  focusFirstFocusable(dom.cardDialog);
}

function openGroupDialog(mode, groupId = "") {
  ui.groupMode = mode;
  ui.editingGroupId = groupId;
  dom.groupDialogTitle.textContent = mode === "edit" ? "Edit group" : "New group";
  dom.deleteGroupButton.hidden = mode !== "edit";

  if (mode === "edit") {
    const group = getGroupById(groupId);
    if (!group || group.source === "managed") {
      showToast("Managed groups are locked", "Only personal groups can be edited.");
      return;
    }
    dom.groupIdField.value = group.id;
    dom.groupNameField.value = group.title;
    dom.groupPinnedField.checked = Boolean(group.pinned);
  } else {
    dom.groupIdField.value = "";
    dom.groupNameField.value = "";
    dom.groupPinnedField.checked = false;
  }

  dom.groupDialog.showModal();
  focusFirstFocusable(dom.groupDialog);
}

function openPalette(initialQuery = "") {
  ui.paletteQuery = initialQuery;
  ui.paletteSelection = 0;
  dom.paletteInput.value = initialQuery;
  renderPalette();
  dom.paletteDialog.showModal();
  dom.paletteInput.focus();
  dom.paletteInput.select();
}

async function openImportDialog() {
  if (!bookmarkFolders.length) {
    bookmarkFolders = await listBookmarkFolders();
  }

  dom.bookmarkFolderField.innerHTML = bookmarkFolders
    .map((folder) => `<option value="${folder.id}">${escapeHtml(folder.path || folder.title)}</option>`)
    .join("");

  dom.bookmarkTargetGroupField.innerHTML = getPersonalGroups()
    .map((group) => `<option value="${group.id}">${escapeHtml(group.title)}</option>`)
    .join("");

  dom.bookmarkCreateGroupField.checked = false;
  dom.importDialog.showModal();
}

function confirmAction({ title, description, confirmLabel = "Continue", destructive = false }) {
  dom.confirmTitle.textContent = title;
  dom.confirmDescription.textContent = description;
  dom.confirmAcceptButton.textContent = confirmLabel;
  dom.confirmAcceptButton.className = destructive ? "danger-button" : "primary-button";
  dom.confirmDialog.showModal();
  return new Promise((resolve) => {
    ui.confirmResolver = resolve;
  });
}

async function removeCard(cardId) {
  const card = getCardById(cardId);
  if (!card || card.source === "managed") {
    return;
  }

  const confirmed = await confirmAction({
    title: "Delete bookmark?",
    description: `${card.title} will be removed from your personal deck.`,
    confirmLabel: "Delete",
    destructive: true
  });

  if (!confirmed) {
    return;
  }

  await persist((draft) => {
    draft.cards = draft.cards.filter((item) => item.id !== cardId);
    normalizeCardOrders(draft, card.groupId);
  });

  dom.cardDialog.close();
  showToast("Bookmark deleted", card.title);
}

async function removeGroup(groupId) {
  const group = getGroupById(groupId);
  if (!group || group.source === "managed") {
    return;
  }

  const personalGroups = getPersonalGroups();
  const fallbackGroupId = personalGroups.find((item) => item.id !== groupId)?.id ?? uid("grp");

  const confirmed = await confirmAction({
    title: "Delete group?",
    description: personalGroups.length > 1
      ? `Cards from ${group.title} will move to another personal group.`
      : `A replacement group will be created so your cards have somewhere to live.`,
    confirmLabel: "Delete group",
    destructive: true
  });

  if (!confirmed) {
    return;
  }

  await persist((draft) => {
    if (draft.groups.length === 1) {
      draft.groups.push({
        id: fallbackGroupId,
        title: "Inbox",
        order: 1,
        pinned: false,
        source: "personal",
        locked: false,
        workspaceId: "workspace-personal",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    }

    const moveToGroupId =
      draft.groups.find((item) => item.id !== groupId)?.id ?? fallbackGroupId;

    draft.cards = draft.cards.map((card) =>
      card.groupId === groupId
        ? {
            ...card,
            groupId: moveToGroupId,
            updatedAt: new Date().toISOString()
          }
        : card
    );
    draft.groups = draft.groups.filter((item) => item.id !== groupId);
    normalizeGroupOrders(draft);
    normalizeCardOrders(draft, moveToGroupId);
  });

  ui.activeGroupId = getPersonalGroups()[0]?.id ?? getAllGroups()[0]?.id ?? "";
  dom.groupDialog.close();
  showToast("Group deleted", group.title);
}

function normalizeGroupOrders(draft) {
  draft.groups = draft.groups.map((group, index) => ({
    ...group,
    order: index,
    updatedAt: new Date().toISOString()
  }));
}

function normalizeCardOrders(draft, groupId) {
  let index = 0;
  draft.cards = draft.cards.map((card) => {
    if (card.groupId !== groupId) {
      return card;
    }
    const next = {
      ...card,
      order: index,
      updatedAt: new Date().toISOString()
    };
    index += 1;
    return next;
  });
}

async function copyManagedCard(cardId) {
  const card = getCardById(cardId);
  const targetGroup = getPersonalGroups()[0];
  if (!card || card.source !== "managed" || !targetGroup) {
    return;
  }

  await persist((draft) => {
    draft.cards.push({
      ...card,
      id: uid("card"),
      groupId: targetGroup.id,
      order: draft.cards.filter((item) => item.groupId === targetGroup.id).length,
      source: "personal",
      locked: false,
      title: `${card.title} Copy`,
      updatedAt: new Date().toISOString(),
      createdAt: new Date().toISOString()
    });
  });

  ui.activeGroupId = targetGroup.id;
  showToast("Managed card copied", `Added to ${targetGroup.title}`);
}

async function copyManagedGroupStructure() {
  const group = getActiveGroup();
  if (!group || group.source !== "managed") {
    return;
  }

  await persist((draft) => {
    const nextGroupId = uid("grp");
    draft.groups.push({
      id: nextGroupId,
      title: `${group.title} Copy`,
      order: draft.groups.length,
      pinned: false,
      source: "personal",
      locked: false,
      workspaceId: "workspace-personal",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    getManagedCards()
      .filter((card) => card.groupId === group.id)
      .forEach((card, index) => {
        draft.cards.push({
          ...card,
          id: uid("card"),
          groupId: nextGroupId,
          order: index,
          source: "personal",
          locked: false,
          updatedAt: new Date().toISOString(),
          createdAt: new Date().toISOString()
        });
      });
  });

  ui.activeGroupId = getPersonalGroups().at(-1)?.id ?? ui.activeGroupId;
  showToast("Managed group copied", "The structure is now editable in your personal deck.");
}

async function toggleFocusMode() {
  await persist((draft) => {
    draft.preferences.focusMode = !draft.preferences.focusMode;
  });
}

async function togglePinned(cardId) {
  const card = getCardById(cardId);
  if (!card || card.source === "managed") {
    return;
  }

  await persist((draft) => {
    draft.cards = draft.cards.map((item) =>
      item.id === cardId
        ? {
            ...item,
            pinned: !item.pinned,
            updatedAt: new Date().toISOString()
          }
        : item
    );
  });
}

async function duplicateCard(cardId) {
  const card = getCardById(cardId);
  if (!card) {
    return;
  }

  if (card.source === "managed") {
    await copyManagedCard(cardId);
    return;
  }

  await persist((draft) => {
    const nextGroupId = card.groupId;
    draft.cards.push({
      ...card,
      id: uid("card"),
      title: `${card.title} Copy`,
      order: draft.cards.filter((item) => item.groupId === nextGroupId).length,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
  });

  showToast("Card duplicated", `${card.title} Copy`);
}

async function rememberRecent(card) {
  await persist((draft) => {
    const key = `${card.source}:${card.id}`;
    draft.recent = (draft.recent ?? [])
      .filter((entry) => `${entry.source}:${entry.cardId}` !== key)
      .slice(0, 11);
    draft.recent.unshift({
      cardId: card.id,
      source: card.source,
      groupId: card.groupId,
      title: card.title,
      url: card.url,
      openedAt: new Date().toISOString()
    });

    if (card.source === "personal") {
      draft.cards = draft.cards.map((item) =>
        item.id === card.id
          ? {
              ...item,
              lastOpenedAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            }
          : item
      );
    }
  });
}

async function openUrl(url, mode = "current") {
  if (mode === "new-tab") {
    await chrome.tabs.create({ url });
    return;
  }

  const currentTab = await chrome.tabs.getCurrent();
  if (currentTab?.id) {
    await chrome.tabs.update(currentTab.id, { url });
  } else {
    window.location.assign(url);
  }
}

async function openCard(card, mode = "current") {
  if (!card) {
    return;
  }
  closeOpenMenus();
  await rememberRecent(card);
  await openUrl(card.url, mode);
}

async function openAllInActiveGroup() {
  const group = getActiveGroup();
  if (!group || ui.searchQuery.trim()) {
    showToast("Open all works per group", "Clear search first to launch an entire group.");
    return;
  }

  const cards = getVisibleCards();
  if (!cards.length) {
    showToast("Nothing to open", "This group does not have any cards yet.");
    return;
  }

  const confirmed = await confirmAction({
    title: "Open entire group?",
    description: `${cards.length} links from ${group.title} will open now.`,
    confirmLabel: "Open all"
  });

  if (!confirmed) {
    return;
  }

  cards.slice(1).forEach((card) => {
    chrome.tabs.create({ url: card.url });
  });

  await rememberRecent(cards[0]);
  await openUrl(cards[0].url, "current");
}

async function refreshManaged(force = false) {
  const settings = state.preferences.managed;
  if (!settings.enabled || !settings.endpoint) {
    if (force) {
      showToast("Managed content is disabled", "Enable it in settings to fetch an internal JSON feed.");
    }
    return;
  }

  if (!force && !shouldRefreshManagedCache(state.managed.cache, settings)) {
    return;
  }

  await persist((draft) => {
    draft.managed.cache.status = "loading";
    draft.managed.cache.error = null;
  });

  try {
    const cache = await fetchManagedConfig(settings);
    await persist((draft) => {
      draft.managed.cache = cache;
    });
    showToast("Managed content refreshed", "Cached company content is up to date.");
  } catch (error) {
    await persist((draft) => {
      draft.managed.cache.status = "error";
      draft.managed.cache.error = error.message;
    });
    if (force) {
      showToast("Managed refresh failed", error.message);
    }
  }
}

async function handleCardSave() {
  const cardId = dom.cardIdField.value;
  const title = dom.cardTitleField.value.trim();
  const url = normalizeUrl(dom.cardUrlField.value);
  const groupId = dom.cardGroupField.value;
  const note = dom.cardNoteField.value.trim();
  const tags = splitTags(dom.cardTagsField.value);
  const thumbnailValue = dom.thumbnailUrlField.value.trim();
  const thumbnail = thumbnailValue && dataImageUrlAllowed(thumbnailValue)
    ? { mode: "dataUrl", value: thumbnailValue }
    : { mode: "none", value: "" };

  if (thumbnailValue && !dataImageUrlAllowed(thumbnailValue)) {
    throw new Error("Only local data:image thumbnails are allowed.");
  }

  await persist((draft) => {
    if (ui.cardMode === "edit") {
      draft.cards = draft.cards.map((card) =>
        card.id === cardId
          ? {
              ...card,
              title,
              url,
              groupId,
              note,
              tags,
              accent: dom.cardAccentField.value,
              pinned: dom.cardPinnedField.checked,
              openInNewTab: dom.cardNewTabField.checked,
              thumbnail,
              updatedAt: new Date().toISOString()
            }
          : card
      );
      normalizeCardOrders(draft, groupId);
    } else {
      draft.cards.push({
        id: uid("card"),
        groupId,
        title,
        url,
        note,
        tags,
        accent: dom.cardAccentField.value,
        order: draft.cards.filter((card) => card.groupId === groupId).length,
        pinned: dom.cardPinnedField.checked,
        openInNewTab: dom.cardNewTabField.checked,
        thumbnail,
        source: "personal",
        locked: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastOpenedAt: null
      });
    }
  });

  ui.activeGroupId = groupId;
  dom.cardDialog.close();
  showToast(ui.cardMode === "edit" ? "Bookmark updated" : "Bookmark added", title);
}

async function handleGroupSave() {
  const groupId = dom.groupIdField.value;
  const title = dom.groupNameField.value.trim();
  if (!title) {
    throw new Error("Group name is required.");
  }

  await persist((draft) => {
    if (ui.groupMode === "edit") {
      draft.groups = draft.groups.map((group) =>
        group.id === groupId
          ? {
              ...group,
              title,
              pinned: dom.groupPinnedField.checked,
              updatedAt: new Date().toISOString()
            }
          : group
      );
    } else {
      const nextId = uid("grp");
      draft.groups.push({
        id: nextId,
        title,
        order: draft.groups.length,
        pinned: dom.groupPinnedField.checked,
        source: "personal",
        locked: false,
        workspaceId: "workspace-personal",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      ui.activeGroupId = nextId;
    }
    normalizeGroupOrders(draft);
  });

  dom.groupDialog.close();
  showToast(ui.groupMode === "edit" ? "Group updated" : "Group created", title);
}

async function reorderPersonalGroups(draggedGroupId, targetGroupId) {
  if (!draggedGroupId || !targetGroupId || draggedGroupId === targetGroupId) {
    return;
  }

  await persist((draft) => {
    const personalGroups = [...draft.groups];
    const fromIndex = personalGroups.findIndex((group) => group.id === draggedGroupId);
    const toIndex = personalGroups.findIndex((group) => group.id === targetGroupId);
    if (fromIndex < 0 || toIndex < 0) {
      return draft;
    }
    draft.groups = moveItem(personalGroups, fromIndex, toIndex).map((group, index) => ({
      ...group,
      order: index,
      updatedAt: new Date().toISOString()
    }));
  });
}

async function reorderCardsWithinGroup(draggedCardId, targetCardId) {
  const activeGroup = getActiveGroup();
  if (!activeGroup || activeGroup.source === "managed" || draggedCardId === targetCardId) {
    return;
  }

  await persist((draft) => {
    const groupCards = draft.cards
      .filter((card) => card.groupId === activeGroup.id)
      .sort((left, right) => left.order - right.order);
    const fromIndex = groupCards.findIndex((card) => card.id === draggedCardId);
    const toIndex = groupCards.findIndex((card) => card.id === targetCardId);
    if (fromIndex < 0 || toIndex < 0) {
      return draft;
    }
    const reordered = moveItem(groupCards, fromIndex, toIndex);
    reordered.forEach((card, index) => {
      const match = draft.cards.find((item) => item.id === card.id);
      if (match) {
        match.order = index;
        match.updatedAt = new Date().toISOString();
      }
    });
  });
}

async function moveCardToGroup(cardId, targetGroupId) {
  const card = getCardById(cardId);
  const targetGroup = getGroupById(targetGroupId);
  if (!card || !targetGroup || card.source === "managed" || targetGroup.source === "managed") {
    return;
  }

  await persist((draft) => {
    draft.cards = draft.cards.map((item) =>
      item.id === cardId
        ? {
            ...item,
            groupId: targetGroupId,
            order: draft.cards.filter((cardItem) => cardItem.groupId === targetGroupId).length,
            updatedAt: new Date().toISOString()
          }
        : item
    );
    normalizeCardOrders(draft, card.groupId);
    normalizeCardOrders(draft, targetGroupId);
  });

  ui.activeGroupId = targetGroupId;
  showToast("Card moved", `Moved to ${targetGroup.title}`);
}

function handleGlobalKeydown(event) {
  const modifierPressed = isMacPlatform() ? event.metaKey : event.ctrlKey;
  if (modifierPressed && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openPalette(ui.searchQuery);
    return;
  }

  if (event.key === "/" && !event.target.closest("input, textarea, select, dialog")) {
    event.preventDefault();
    dom.inlineSearch.focus();
    dom.inlineSearch.select();
    return;
  }

  if (event.key.toLowerCase() === "f" && !event.target.closest("input, textarea, select, dialog")) {
    event.preventDefault();
    toggleFocusMode();
  }

  if (event.key === "Escape" && !event.target.closest("dialog") && ui.searchQuery) {
    ui.searchQuery = "";
    dom.inlineSearch.value = "";
    render();
  }
}

async function bindEvents() {
  dom.searchLauncher.addEventListener("click", () => openPalette(ui.searchQuery));
  dom.focusToggle.addEventListener("click", () => toggleFocusMode());
  dom.addCardButton.addEventListener("click", () => openCardDialog("create"));
  dom.addGroupButton.addEventListener("click", () => openGroupDialog("create"));
  dom.settingsButton.addEventListener("click", () => chrome.runtime.openOptionsPage());
  dom.refreshManagedButton.addEventListener("click", () => refreshManaged(true));
  dom.importBookmarksButton.addEventListener("click", () => openImportDialog());
  dom.openAllButton.addEventListener("click", () => openAllInActiveGroup());
  dom.sortModeSelect.addEventListener("change", async () => {
    await persist((draft) => {
      draft.preferences.sortMode = dom.sortModeSelect.value;
    });
  });

  dom.inlineSearch.addEventListener(
    "input",
    debounce(() => {
      ui.searchQuery = dom.inlineSearch.value;
      render();
    }, 80)
  );

  document.addEventListener("click", async (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    if (!target.closest(".card-menu")) {
      closeOpenMenus();
    }

    const actionTarget = target.closest("[data-action]");
    if (!actionTarget) {
      return;
    }

    const { action } = actionTarget.dataset;
    const cardId = actionTarget.dataset.cardId;
    const groupId = actionTarget.dataset.groupId;

    switch (action) {
      case "activate-group":
        ui.activeGroupId = groupId;
        render();
        break;
      case "add-card":
      case "empty-add-card":
        openCardDialog("create");
        break;
      case "rename-group":
        openGroupDialog("edit", getActiveGroup()?.id);
        break;
      case "delete-group":
        removeGroup(getActiveGroup()?.id);
        break;
      case "open-card":
        openCard(getCardById(cardId), "current");
        break;
      case "open-card-new":
        openCard(getCardById(cardId), "new-tab");
        break;
      case "edit-card":
        openCardDialog("edit", cardId);
        break;
      case "duplicate-card":
        duplicateCard(cardId);
        break;
      case "delete-card":
        removeCard(cardId);
        break;
      case "toggle-pin":
        togglePinned(cardId);
        break;
      case "copy-managed-card":
        copyManagedCard(cardId);
        break;
      case "copy-managed-group":
        copyManagedGroupStructure();
        break;
      case "clear-search":
        ui.searchQuery = "";
        dom.inlineSearch.value = "";
        render();
        break;
      case "open-palette":
        openPalette(ui.searchQuery);
        break;
      case "set-filter":
        ui.filter = actionTarget.dataset.filter ?? "all";
        render();
        break;
      case "announcement-cta": {
        const announcement = state.managed.cache.announcement;
        if (announcement?.ctaUrl) {
          openUrl(announcement.ctaUrl, "new-tab");
        }
        break;
      }
      case "dismiss-announcement":
        await persist((draft) => {
          const id = draft.managed.cache.announcement?.id;
          if (id && !draft.meta.dismissedAnnouncements.includes(id)) {
            draft.meta.dismissedAnnouncements.push(id);
          }
        });
        break;
      case "open-all-group":
        openAllInActiveGroup();
        break;
      case "open-recent":
        openCard(getCardById(cardId) ?? getRecentItems().find((item) => item.id === cardId), "current");
        break;
      case "empty-import":
        openImportDialog();
        break;
      case "empty-new-group":
        openGroupDialog("create");
        break;
      case "finish-onboarding":
        markOnboardingComplete();
        break;
      case "onboarding-import":
        markOnboardingComplete();
        openImportDialog();
        break;
      case "onboarding-settings":
        markOnboardingComplete();
        chrome.runtime.openOptionsPage();
        break;
      case "palette-result": {
        const index = Number(actionTarget.dataset.index ?? 0);
        const item = ui.paletteResults[index];
        if (item) {
          dom.paletteDialog.close();
          item.action();
        }
        break;
      }
      default:
        break;
    }
  });

  dom.cardUrlField.addEventListener("input", () => updateDuplicateWarning(dom.cardIdField.value));
  dom.thumbnailUrlField.addEventListener("input", renderThumbnailPreview);
  dom.uploadThumbnailButton.addEventListener("click", () => dom.thumbnailUploadInput.click());
  dom.clearThumbnailButton.addEventListener("click", () => {
    dom.thumbnailUrlField.value = "";
    renderThumbnailPreview();
  });
  dom.thumbnailUploadInput.addEventListener("change", async () => {
    const file = dom.thumbnailUploadInput.files?.[0];
    if (!file) {
      return;
    }
    dom.thumbnailUrlField.value = await compressImageFile(file, {
      maxWidth: 1400,
      maxHeight: 840,
      quality: 0.84,
      mimeType: "image/webp"
    });
    renderThumbnailPreview();
    dom.thumbnailUploadInput.value = "";
  });

  dom.cardForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await handleCardSave();
    } catch (error) {
      showToast("Could not save bookmark", error.message);
    }
  });

  dom.deleteCardButton.addEventListener("click", () => removeCard(dom.cardIdField.value));

  dom.groupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await handleGroupSave();
    } catch (error) {
      showToast("Could not save group", error.message);
    }
  });

  dom.deleteGroupButton.addEventListener("click", () => removeGroup(dom.groupIdField.value));

  dom.importBookmarksForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const result = await importBookmarkFolderIntoState(state, {
        folderId: dom.bookmarkFolderField.value,
        targetGroupId: dom.bookmarkTargetGroupField.value,
        createGroup: dom.bookmarkCreateGroupField.checked
      });
      await persist(result.state);
      dom.importDialog.close();
      showToast("Browser bookmarks imported", `${result.importedCount} bookmark${result.importedCount === 1 ? "" : "s"} added.`);
      markOnboardingComplete();
    } catch (error) {
      showToast("Import failed", error.message);
    }
  });

  dom.confirmForm.addEventListener("close", () => {
    if (!ui.confirmResolver) {
      return;
    }
    const accepted = dom.confirmDialog.returnValue === "confirm";
    const resolve = ui.confirmResolver;
    ui.confirmResolver = null;
    resolve(accepted);
  });

  dom.paletteInput.addEventListener("input", () => {
    ui.paletteQuery = dom.paletteInput.value;
    ui.paletteSelection = 0;
    renderPalette();
  });

  dom.paletteInput.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      ui.paletteSelection = Math.min(ui.paletteSelection + 1, Math.max(ui.paletteResults.length - 1, 0));
      renderPalette();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      ui.paletteSelection = Math.max(ui.paletteSelection - 1, 0);
      renderPalette();
    } else if (event.key === "Enter") {
      event.preventDefault();
      const item = ui.paletteResults[ui.paletteSelection];
      if (item) {
        dom.paletteDialog.close();
        item.action();
      }
    }
  });

  dom.groupRail.addEventListener("dragstart", (event) => {
    const shell = event.target.closest(".group-tab-shell");
    if (!(shell instanceof HTMLElement) || !shell.draggable) {
      return;
    }
    ui.draggedGroupId = shell.dataset.groupId ?? "";
    event.dataTransfer.effectAllowed = "move";
  });

  dom.groupRail.addEventListener("dragover", (event) => {
    const shell = event.target.closest(".group-tab-shell");
    if (!(shell instanceof HTMLElement)) {
      return;
    }
    if (ui.draggedGroupId || ui.draggedCardId) {
      event.preventDefault();
      shell.classList.add("drop-target");
    }
  });

  dom.groupRail.addEventListener("dragleave", (event) => {
    event.target.closest(".group-tab-shell")?.classList?.remove("drop-target");
  });

  dom.groupRail.addEventListener("drop", async (event) => {
    const shell = event.target.closest(".group-tab-shell");
    if (!(shell instanceof HTMLElement)) {
      return;
    }
    shell.classList.remove("drop-target");
    const targetGroupId = shell.dataset.groupId ?? "";

    if (ui.draggedGroupId) {
      await reorderPersonalGroups(ui.draggedGroupId, targetGroupId);
      ui.draggedGroupId = "";
    } else if (ui.draggedCardId) {
      await moveCardToGroup(ui.draggedCardId, targetGroupId);
      ui.draggedCardId = "";
    }
  });

  dom.groupRail.addEventListener("dragend", () => {
    ui.draggedGroupId = "";
    ui.draggedCardId = "";
    document.querySelectorAll(".drop-target").forEach((element) => element.classList.remove("drop-target"));
  });

  dom.cardGrid.addEventListener("dragstart", (event) => {
    const cardElement = event.target.closest(".card");
    if (!(cardElement instanceof HTMLElement) || cardElement.getAttribute("draggable") !== "true") {
      return;
    }
    ui.draggedCardId = cardElement.dataset.cardId ?? "";
    cardElement.classList.add("is-dragging");
    event.dataTransfer.effectAllowed = "move";
  });

  dom.cardGrid.addEventListener("dragover", (event) => {
    const cardElement = event.target.closest(".card");
    if (!(cardElement instanceof HTMLElement) || !ui.draggedCardId) {
      return;
    }
    event.preventDefault();
    cardElement.classList.add("drop-target");
  });

  dom.cardGrid.addEventListener("dragleave", (event) => {
    event.target.closest(".card")?.classList?.remove("drop-target");
  });

  dom.cardGrid.addEventListener("drop", async (event) => {
    const cardElement = event.target.closest(".card");
    if (!(cardElement instanceof HTMLElement) || !ui.draggedCardId) {
      return;
    }
    event.preventDefault();
    cardElement.classList.remove("drop-target");
    await reorderCardsWithinGroup(ui.draggedCardId, cardElement.dataset.cardId ?? "");
    ui.draggedCardId = "";
  });

  dom.cardGrid.addEventListener("dragend", () => {
    ui.draggedCardId = "";
    document.querySelectorAll(".card.is-dragging, .drop-target").forEach((element) => {
      element.classList.remove("is-dragging");
      element.classList.remove("drop-target");
    });
  });

  window.addEventListener("keydown", handleGlobalKeydown);
}

async function init() {
  state = await loadState();
  ensureActiveGroup();
  unsubscribe = subscribeState((nextState) => {
    state = nextState;
    render();
  });
  await bindEvents();
  render();
  await refreshManaged(false);
}

window.addEventListener("pagehide", () => {
  unsubscribe?.();
});

init().catch((error) => {
  console.error(error);
  showToast("DeckDuck failed to initialize", error.message);
});
