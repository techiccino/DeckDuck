import { DEFAULT_ACCENT, MAX_GROUP_NAME_LENGTH, MAX_NOTES_LENGTH, MAX_TAG_LENGTH, MAX_TITLE_LENGTH } from "../shared/constants";
import { fetchUrlPreview, importImageUrlAsDataUrl } from "../shared/preview-fetch";
import { buildSearchEngineUrl, getSearchEngineDefinition, isSearchEngineId, listSearchEngineDefinitions } from "../shared/search-engines";
import { DeckDuckDataService, getAllGroups, getCardById, getCardsForGroup, getGroupById, getRecentCards } from "../shared/state-service";
import type { CardInput, CardRecord, CardSize, GroupInput, GroupRecord, LayoutDensity, PaletteItem, SearchEngineId } from "../shared/types";
import {
  compactUrlLabel,
  getAccentInk,
  getEffectiveAccentColor,
  getEffectiveCardShape,
  getEffectiveCardSize,
  getEffectiveDensity,
  getEffectiveManagedPayload,
  getEffectiveManagedSettings,
  getMonogram,
  isCompanyMode,
  moveItem,
  normalizeHexColor,
  normalizeUrl,
  replaceHtml,
  resolveAssetUrl,
  shouldShowManagedContent
} from "../shared/utils";
import {
  renderAnnouncement,
  renderCardEditorDialog,
  renderCardGrid,
  renderCommandPalette,
  renderConfirmDialog,
  renderEmptyState,
  renderGroupEditorDialog,
  renderGroupMeta,
  renderGroupStats,
  renderGroupToolbar,
  renderGroupTabs,
  renderOnboardingDialog,
  renderRecentStrip,
  renderSearchLaunchers,
  renderWorkspaceNotice
} from "./render";
import type { RecentStripTag, SearchLauncherItem, SearchTopMatch, WorkspaceNotice } from "./render";

type ConfirmAction =
  | "confirm-delete-card"
  | "confirm-delete-group"
  | "confirm-open-group-all";

interface UIState {
  searchQuery: string;
  paletteQuery: string;
  paletteSelectedIndex: number;
  groupsExpanded: boolean;
  activeTagFilter?: string;
  highlightedDropGroupId?: string;
  highlightedDropCardId?: string;
  draggingCardId?: string;
  overrideActiveGroupId?: string;
}

const viewTransitionDocument = document as Document & {
  startViewTransition?: (callback: () => void) => void;
};
const OPEN_ALL_CONFIRM_THRESHOLD = 5;

class DeckDuckNewTabApp {
  private readonly service = new DeckDuckDataService();
  private readonly ui: UIState = {
    searchQuery: "",
    paletteQuery: "",
    paletteSelectedIndex: 0,
    groupsExpanded: false
  };
  private toastStack?: HTMLElement;
  private toastHost?: HTMLElement;
  private recentVisibleCount = -1;
  private thumbnailPreviewRequestId = 0;

  private readonly topFrame = document.querySelector<HTMLElement>(".top-frame");
  private readonly groupRail = document.querySelector<HTMLElement>(".group-rail");
  private readonly brandMark = document.querySelector<HTMLElement>(".brand-mark");
  private readonly searchInput = document.querySelector<HTMLInputElement>("#quick-search-input");
  private readonly searchLaunchers = document.querySelector<HTMLElement>("#search-launchers");
  private readonly announcementSlot = document.querySelector<HTMLElement>("#announcement-slot");
  private readonly brandBadge = document.querySelector<HTMLElement>("#brand-badge");
  private readonly brandCopy = document.querySelector<HTMLElement>(".brand-mark__copy");
  private readonly brandEyebrow = document.querySelector<HTMLElement>("#brand-eyebrow");
  private readonly brandTitle = document.querySelector<HTMLElement>("#brand-title");
  private readonly brandSubcopy = document.querySelector<HTMLElement>("#brand-subcopy");
  private readonly groupMeta = document.querySelector<HTMLElement>("#group-meta");
  private readonly groupStats = document.querySelector<HTMLElement>("#group-stats");
  private readonly groupToolbar = document.querySelector<HTMLElement>("#group-toolbar");
  private readonly groupTabs = document.querySelector<HTMLElement>("#group-tabs");
  private readonly recentStrip = document.querySelector<HTMLElement>("#recent-strip");
  private readonly emptyState = document.querySelector<HTMLElement>("#grid-empty-state");
  private readonly cardGrid = document.querySelector<HTMLElement>("#card-grid");
  private readonly backgroundImage = document.querySelector<HTMLElement>("#background-image");
  private readonly backgroundVeil = document.querySelector<HTMLElement>("#background-veil");
  private readonly cardDialog = document.querySelector<HTMLDialogElement>("#card-editor");
  private readonly groupDialog = document.querySelector<HTMLDialogElement>("#group-editor");
  private readonly confirmDialog = document.querySelector<HTMLDialogElement>("#confirm-dialog");
  private readonly paletteDialog = document.querySelector<HTMLDialogElement>("#command-palette");
  private readonly onboardingDialog = document.querySelector<HTMLDialogElement>("#onboarding-dialog");

  async init(): Promise<void> {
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

  private bindEvents(): void {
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

  private get state() {
    return this.service.getState();
  }

  private get activeGroupId(): string | undefined {
    const groups = getAllGroups(this.state);
    const preferredGroupId = this.ui.overrideActiveGroupId || this.state.personal.preferences.lastActiveGroupId;

    if (preferredGroupId && groups.some((group) => group.id === preferredGroupId)) {
      return preferredGroupId;
    }

    return groups[0]?.id;
  }

  private get activeGroup() {
    return getGroupById(this.state, this.activeGroupId);
  }

  private renderLoadingState(): void {
    const template = document.querySelector<HTMLTemplateElement>("#loading-template");

    if (this.emptyState && template) {
      this.emptyState.replaceChildren(template.content.cloneNode(true));
    }
  }

  private transition(callback: () => void): void {
    if (typeof viewTransitionDocument.startViewTransition === "function") {
      viewTransitionDocument.startViewTransition(callback);
      return;
    }

    callback();
  }

  private render(): void {
    const state = this.state;
    const managedPayload = getEffectiveManagedPayload(state);
    const groups = getAllGroups(state);
    const groupTabLayout = this.getVisibleGroupTabs(groups);
    const activeGroup = this.activeGroup;
    const searchQuery = this.ui.searchQuery.trim();
    const recentStripStyle = state.personal.preferences.recentStripStyle;
    const isFocusMode = state.personal.preferences.focusMode;
    const searchLauncherItems = this.getSearchLauncherItems();
    const searchResults = searchQuery
      ? this.service.search(searchQuery)
      : [];
    const allActiveGroupCards = !searchQuery && activeGroup ? getCardsForGroup(state, activeGroup.id) : [];
    const tagFilters =
      !searchQuery &&
      !isFocusMode &&
      recentStripStyle !== "hidden" &&
      state.personal.preferences.recentSectionEnabled &&
      activeGroup
        ? this.getTagFiltersForGroup(activeGroup.id)
        : [];
    const normalizedActiveTagFilter =
      tagFilters.length && this.ui.activeTagFilter
        ? tagFilters.find((tag) => this.tagsMatch(tag.label, this.ui.activeTagFilter))?.label
        : undefined;

    if (this.ui.activeTagFilter && !normalizedActiveTagFilter) {
      this.ui.activeTagFilter = undefined;
    } else if (normalizedActiveTagFilter && this.ui.activeTagFilter !== normalizedActiveTagFilter) {
      this.ui.activeTagFilter = normalizedActiveTagFilter;
    }

    const activeTagFilter = this.ui.activeTagFilter;
    const visibleCards = searchQuery
      ? searchResults.map((result) => result.card)
      : activeTagFilter
        ? allActiveGroupCards.filter((card) => this.cardMatchesTag(card, activeTagFilter))
        : allActiveGroupCards;
    const topSearchMatch = searchResults[0]
      ? ({
          cardId: searchResults[0].card.id,
          title: searchResults[0].card.title,
          subtitle: `${searchResults[0].group?.name || "Group"} - ${compactUrlLabel(searchResults[0].card.url)}`
        } satisfies SearchTopMatch)
      : undefined;
    const allRecentCards =
      !searchQuery &&
      recentStripStyle !== "hidden" &&
      state.personal.preferences.recentSectionEnabled &&
      !isFocusMode
        ? getRecentCards(state)
        : [];
    const recentCards = allRecentCards.slice(
      0,
      this.resolveVisibleRecentCardCount(allRecentCards.length, recentStripStyle, Boolean(tagFilters.length))
    );
    const visibleBanner =
      shouldShowManagedContent(state) &&
      managedPayload?.banner &&
      (!managedPayload.banner.expiresAt || Date.parse(managedPayload.banner.expiresAt) > Date.now()) &&
      !state.personal.preferences.dismissedBannerIds.includes(managedPayload.banner.id)
        ? managedPayload.banner
        : undefined;
    const workspaceNotice = isFocusMode ? undefined : this.getWorkspaceNotice();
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
        isFocusMode
          ? ""
          : `${renderWorkspaceNotice(workspaceNotice)}${renderAnnouncement(visibleBanner)}`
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
        recentCards.length || tagFilters.length
          ? renderRecentStrip(recentCards, groups, recentStripStyle === "slim" ? "slim" : "full", {
              tags: tagFilters,
              activeTag: activeTagFilter,
              activeGroupName: activeGroup?.name,
              filteredCount: visibleCards.length,
              totalGroupCardCount: allActiveGroupCards.length
            })
          : ""
      );
    }

    if (this.cardGrid) {
      replaceHtml(
        this.cardGrid,
        visibleCards.length || showQuickAddTile
          ? renderCardGrid(visibleCards, groups, {
              activeGroup,
              searchQuery,
              canDragCards,
              showNotes: !isFocusMode && state.personal.preferences.showNotes,
              showUrls: state.personal.preferences.showUrls,
              showQuickAddTile,
              enableTagFilters: Boolean(tagFilters.length) && !searchQuery && !isFocusMode
            })
          : ""
      );
    }

    if (this.emptyState) {
      replaceHtml(this.emptyState, visibleCards.length ? "" : renderEmptyState(activeGroup, searchQuery, activeTagFilter));
    }

    this.applyCardGridLayout(effectiveCardSize, effectiveDensity);
    this.recentVisibleCount = recentCards.length;
    document.body.classList.toggle("focus-mode", state.personal.preferences.focusMode);
  }

  private handleResize(): void {
    const state = this.state;
    const searchQuery = this.ui.searchQuery.trim();
    const recentStripStyle = state.personal.preferences.recentStripStyle;
    const allRecentCards =
      !searchQuery &&
      recentStripStyle !== "hidden" &&
      state.personal.preferences.recentSectionEnabled &&
      !state.personal.preferences.focusMode
        ? getRecentCards(state)
        : [];
    const hasTagFilters = Boolean(
      !searchQuery &&
        !state.personal.preferences.focusMode &&
        recentStripStyle !== "hidden" &&
        state.personal.preferences.recentSectionEnabled &&
        this.activeGroup &&
        this.getTagFiltersForGroup(this.activeGroup.id).length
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

  private resolveCardGridMinWidth(cardSize: CardSize): number {
    switch (cardSize) {
      case "compact":
        return 240;
      case "large":
        return 320;
      default:
        return 280;
    }
  }

  private resolveCardGridGap(density: LayoutDensity): number {
    switch (density) {
      case "comfortable":
        return 18;
      case "compact":
        return 12;
      default:
        return 14;
    }
  }

  private applyCardGridLayout(cardSize: CardSize, density: LayoutDensity): void {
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

  private resolveVisibleRecentCardCount(totalCards: number, style: "full" | "slim" | "hidden", hasTagFilters = false): number {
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
    const introWidth =
      style === "slim"
        ? window.matchMedia("(max-width: 760px)").matches
          ? Math.min(220, railWidth)
          : 224
        : window.matchMedia("(max-width: 760px)").matches
          ? Math.min(280, railWidth)
          : 272;
    const filterWidth = hasTagFilters
      ? window.matchMedia("(max-width: 920px)").matches
        ? Math.min(railWidth, 268)
        : 236
      : 0;
    const preferredCardWidth =
      style === "slim"
        ? Math.max(184, Math.min(220, window.innerWidth * 0.18))
        : Math.max(220, Math.min(248, window.innerWidth * 0.21));
    const safetyBuffer = 8;
    const availableWidth = Math.max(0, railWidth - introWidth - gap - filterWidth - (filterWidth ? gap : 0) - safetyBuffer);
    const visibleCount = Math.floor((availableWidth + gap) / (preferredCardWidth + gap));

    return Math.max(0, Math.min(totalCards, visibleCount));
  }

  private applyTheme(): void {
    const themeMode = this.state.personal.preferences.themeMode;
    const resolvedTheme =
      themeMode === "system"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light"
        : themeMode;
    const accentColor = normalizeHexColor(getEffectiveAccentColor(this.state) || DEFAULT_ACCENT);

    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.style.setProperty("--accent", accentColor);
    document.documentElement.style.setProperty("--accent-ink", getAccentInk(accentColor));
  }

  private applyBranding(): void {
    if (!this.brandBadge || !this.brandCopy || !this.brandEyebrow || !this.brandTitle || !this.brandSubcopy) {
      return;
    }

    const branding = shouldShowManagedContent(this.state) ? getEffectiveManagedPayload(this.state)?.branding : undefined;
    const companyName = branding?.companyName?.trim();
    const companyLedBranding = Boolean(companyName);
    const usingDefaultDeckDuckLogo = !branding?.logoUrl;
    const brandLogoUrl = resolveAssetUrl(branding?.logoUrl || "assets/DeckDuckLogo.png");
    const collapseBrandCopy = !branding && usingDefaultDeckDuckLogo;

    this.brandEyebrow.hidden = companyLedBranding;
    this.brandEyebrow.textContent = branding ? "Company workspace" : "Work launchpad";
    this.brandTitle.textContent = companyLedBranding ? companyName! : "DeckDuck";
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

  private applyBackground(): void {
    if (!this.backgroundImage || !this.backgroundVeil) {
      return;
    }

    const isDarkTheme = document.documentElement.dataset.theme === "dark";

    const personalWallpaper = this.state.personal.preferences.wallpaper;
    const managedWallpaper = getEffectiveManagedPayload(this.state)?.wallpaper;
    const prefersCompanyBranding = shouldShowManagedContent(this.state);
    const managedWallpaperConfig = managedWallpaper
      ? {
          mode: "managed" as const,
          imageUrl: managedWallpaper.imageUrl,
          fit: managedWallpaper.fit || "cover",
          blur: managedWallpaper.blur ?? 8,
          dimness: managedWallpaper.dimness ?? 18,
          overlayOpacity: managedWallpaper.overlayOpacity ?? 0.22
        }
      : undefined;
    const wallpaper = prefersCompanyBranding && managedWallpaperConfig
      ? managedWallpaperConfig
      : personalWallpaper.imageUrl
        ? personalWallpaper
        : managedWallpaperConfig || personalWallpaper;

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

  private showPalette(): void {
    this.ui.paletteQuery = "";
    this.ui.paletteSelectedIndex = 0;
    this.renderPalette();
    this.paletteDialog?.showModal();
    this.paletteDialog?.querySelector<HTMLInputElement>("#command-palette-input")?.focus();
  }

  private renderPalette(): void {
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

  private closeDialog(dialog?: HTMLDialogElement | null): void {
    dialog?.close();
  }

  private closeOpenCardMenus(except?: HTMLDetailsElement | null): boolean {
    let closed = false;
    document.querySelectorAll<HTMLDetailsElement>(".card-menu[open]").forEach((menu) => {
      if (except && menu === except) {
        return;
      }

      menu.open = false;
      closed = true;
    });

    return closed;
  }

  private async toggleFocusMode(): Promise<void> {
    const nextFocusMode = !this.state.personal.preferences.focusMode;

    if (nextFocusMode) {
      this.ui.activeTagFilter = undefined;
    }

    await this.service.setPreferences({
      focusMode: nextFocusMode
    });

    this.showToast(
      nextFocusMode ? "Focus mode on" : "Focus mode off",
      nextFocusMode
        ? "Recents, group tools, notes, and quick add are tucked away. Press Esc to exit."
        : "Full context is visible again.",
      "success"
    );
  }

  private openOptions(hash = ""): void {
    void chrome.tabs.create({
      url: chrome.runtime.getURL(`options.html${hash}`)
    });
  }

  private getVisibleGroupTabs(groups: GroupRecord[]): {
    visibleGroups: GroupRecord[];
    hiddenCount: number;
    canToggleOverflow: boolean;
  } {
    return {
      visibleGroups: groups,
      hiddenCount: 0,
      canToggleOverflow: false
    };
  }

  private normalizeTagValue(tag: string): string {
    return tag.trim().toLocaleLowerCase();
  }

  private tagsMatch(left: string, right?: string): boolean {
    if (!right) {
      return false;
    }

    return this.normalizeTagValue(left) === this.normalizeTagValue(right);
  }

  private cardMatchesTag(card: CardRecord, tag: string): boolean {
    if (!card.tag?.trim()) {
      return false;
    }

    return this.tagsMatch(card.tag, tag);
  }

  private getTagFiltersForGroup(groupId: string): RecentStripTag[] {
    const buckets = new Map<string, RecentStripTag>();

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

      return left.label.localeCompare(right.label, undefined, { sensitivity: "base" });
    });
  }

  private async activateGroup(groupId: string, options?: { tagFilter?: string; clearSearch?: boolean }): Promise<void> {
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
    this.ui.overrideActiveGroupId = undefined;
  }

  private async refreshManagedContent(force: boolean): Promise<void> {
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

  private showOnboarding(): void {
    if (!this.onboardingDialog) {
      return;
    }

    replaceHtml(this.onboardingDialog, renderOnboardingDialog());
    this.onboardingDialog.showModal();
  }

  private getWorkspaceNotice(): WorkspaceNotice | undefined {
    const state = this.state;
    const effectiveSettings = getEffectiveManagedSettings(state);
    const payload = getEffectiveManagedPayload(state);

    if (!isCompanyMode(state)) {
      return undefined;
    }

    if (effectiveSettings.status === "error") {
      return {
        eyebrow: "Company mode",
        title: "Company content could not be refreshed",
        text: effectiveSettings.lastError
          ? `${effectiveSettings.lastError} Personal bookmarks are still available locally.`
          : "DeckDuck could not load the latest company content. Personal bookmarks are still available locally.",
        tone: "warning",
        primaryAction: effectiveSettings.endpointUrl
          ? {
              label: "Refresh now",
              action: "refresh-managed"
            }
          : undefined,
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

    return undefined;
  }

  private getSearchLauncherItems(): SearchLauncherItem[] {
    const prefs = this.state.personal.preferences;

    return listSearchEngineDefinitions(prefs.enabledSearchEngines).map((engine) => ({
      id: engine.id,
      title: engine.title,
      host: engine.host,
      isDefault: engine.id === prefs.defaultSearchEngine
    }));
  }

  private async openWebSearch(engineId: SearchEngineId, rawQuery: string): Promise<void> {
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

  private hasOpenDialog(): boolean {
    return Boolean(
      this.cardDialog?.open ||
      this.groupDialog?.open ||
      this.confirmDialog?.open ||
      this.paletteDialog?.open ||
      this.onboardingDialog?.open
    );
  }

  private createQuickAddInitial(rawUrl: string): Partial<CardInput> | undefined {
    try {
      const url = normalizeUrl(rawUrl);
      return {
        title: compactUrlLabel(url),
        url,
        groupId: this.activeGroup?.source === "personal" ? this.activeGroup.id : this.state.personal.groups[0]?.id
      };
    } catch {
      return undefined;
    }
  }

  private showCardEditor(
    card?: CardRecord,
    options?: { initial?: Partial<CardInput>; focusField?: "title" | "url" }
  ): void {
    if (!this.cardDialog) {
      return;
    }

    const personalGroups = this.state.personal.groups;
    const initial = options?.initial || {};
    const duplicateTargetUrl = card?.url || initial.url;
    const duplicateMessage =
      duplicateTargetUrl && this.service.getDuplicates(duplicateTargetUrl, card?.id).length
        ? `Duplicate links found for ${compactUrlLabel(duplicateTargetUrl)}.`
        : undefined;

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
      card?.thumbnailUrl
        ? "A thumbnail is already attached. Refresh it from the page URL if you want to replace it."
        : "If the page exposes metadata, DeckDuck can fill missing fields and store the image locally.",
      "info"
    );

    if (duplicateTargetUrl) {
      void this.updateDuplicateWarning(duplicateTargetUrl);
    }

    const focusField =
      options?.focusField ||
      (card ? "title" : initial.url ? "title" : "url");

    this.cardDialog
      .querySelector<HTMLInputElement>(focusField === "url" ? "#card-url" : "#card-title")
      ?.focus();
  }

  private showGroupEditor(group?: GroupRecord): void {
    if (!this.groupDialog) {
      return;
    }

    this.groupDialog.dataset.mode = group ? "edit" : "create";
    this.groupDialog.dataset.groupId = group?.id || "";
    replaceHtml(this.groupDialog, renderGroupEditorDialog({
      mode: group ? "edit" : "create",
      group,
      initial: group
        ? undefined
        : {
            accentColor: this.state.personal.preferences.accentColor
          }
    }));
    this.groupDialog.showModal();
    this.groupDialog.querySelector<HTMLInputElement>("#group-name")?.focus();
  }

  private showConfirm(
    title: string,
    body: string,
    confirmLabel: string,
    confirmAction: ConfirmAction,
    data?: Record<string, string>,
    tone?: "danger" | "accent"
  ): void {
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

  private async updateDuplicateWarning(inputValue: string): Promise<void> {
    const note = this.cardDialog?.querySelector<HTMLElement>("#duplicate-warning");

    if (!note) {
      return;
    }

    const currentCardId = this.cardDialog?.dataset.cardId || undefined;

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

  private getCardEditorField<T extends HTMLElement>(selector: string): T | null {
    return this.cardDialog?.querySelector<T>(selector) || null;
  }

  private getToastHost(): HTMLElement {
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

  private ensureToastStack(): HTMLElement {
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

  private showToast(
    title: string,
    detail?: string,
    tone: "info" | "success" | "warning" = "info",
    action?: { label: string; handler: () => void | Promise<void> }
  ): void {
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

  private async openQuickAddFromClipboard(): Promise<void> {
    try {
      const clipboardText = (await navigator.clipboard.readText()).trim();
      const initial = this.createQuickAddInitial(clipboardText);

      if (!initial) {
        this.showToast("Clipboard did not contain a URL", "Copy a website link first, then try again.", "warning");
        return;
      }

      this.showCardEditor(undefined, {
        initial,
        focusField: "title"
      });
      this.showToast("Quick add ready", "Review the title or press Ctrl/Cmd + Enter to save.", "info");
    } catch {
      this.showToast("Clipboard access was blocked", "Copy a URL and paste anywhere on the page to quick-add it instead.", "warning");
    }
  }

  private inferThumbnailMode(thumbnailUrl: string): CardInput["thumbnailMode"] {
    if (!thumbnailUrl.trim()) {
      return "none";
    }

    return thumbnailUrl.startsWith("data:") ? "upload" : "url";
  }

  private isBundledThumbnailReference(thumbnailUrl: string): boolean {
    const value = thumbnailUrl.trim();

    if (!value) {
      return false;
    }

    return (
      value.startsWith("data:") ||
      value.startsWith("chrome-extension://") ||
      value.startsWith("images/") ||
      value.startsWith("assets/") ||
      value.startsWith("icons/") ||
      value.startsWith("samples/")
    );
  }

  private resolveRemoteThumbnailUrl(thumbnailUrl: string, pageUrl?: string): string {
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

  private async importSubmittedThumbnail(
    thumbnailUrl: string,
    pageUrl?: string
  ): Promise<{ thumbnailUrl: string; thumbnailMode: CardInput["thumbnailMode"] }> {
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

  private updateThumbnailPreview(thumbnailUrl: string): void {
    const preview = this.getCardEditorField<HTMLElement>("#card-thumbnail-preview");
    const urlField = this.getCardEditorField<HTMLInputElement>("#card-url");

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
        const placeholder = document.createElement("div");
        placeholder.className = "preview-fetch-panel__placeholder";
        placeholder.textContent = "That image path needs a valid page URL so DeckDuck can resolve it.";
        preview.replaceChildren(placeholder);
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

        const placeholder = document.createElement("div");
        placeholder.className = "preview-fetch-panel__placeholder";
        placeholder.textContent = "That image could not be loaded. Paste another URL or upload a file.";
        preview.replaceChildren(placeholder);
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

  private syncManualThumbnailInput(thumbnailUrl: string): void {
    const thumbnailModeField = this.getCardEditorField<HTMLInputElement>('input[name="thumbnailMode"]');
    const thumbnailFileField = this.getCardEditorField<HTMLInputElement>("#card-thumbnail-file");
    const urlField = this.getCardEditorField<HTMLInputElement>("#card-url");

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
    const isRelativeRemoteImage =
      !this.isBundledThumbnailReference(trimmedUrl) &&
      !/^https?:\/\//i.test(trimmedUrl) &&
      !trimmedUrl.startsWith("//");

    this.setPreviewStatus(
      isRelativeRemoteImage && urlField?.value.trim()
        ? "DeckDuck is resolving this image against the bookmark URL and will import it locally when you save."
        : "DeckDuck is previewing this image now and will import it locally when you save.",
      "info"
    );
  }

  private updateFetchPreviewButtonState(): void {
    const button = this.getCardEditorField<HTMLButtonElement>("#fetch-url-preview-button");
    const urlField = this.getCardEditorField<HTMLInputElement>("#card-url");
    const thumbnailField = this.getCardEditorField<HTMLInputElement>("#card-thumbnail-url");

    if (!button || !urlField) {
      return;
    }

    const hasUrl = Boolean(urlField.value.trim());
    const hasThumbnail = Boolean(thumbnailField?.value.trim());

    button.disabled = !hasUrl;
    button.textContent = hasThumbnail ? "Refresh preview from URL" : "Fetch preview from URL";
  }

  private setPreviewStatus(message: string, tone: "info" | "success" | "warning" = "info"): void {
    const status = this.getCardEditorField<HTMLElement>("#preview-fetch-status");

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

  private async handleFetchUrlPreview(button?: HTMLElement): Promise<void> {
    const urlField = this.getCardEditorField<HTMLInputElement>("#card-url");
    const titleField = this.getCardEditorField<HTMLInputElement>("#card-title");
    const noteField = this.getCardEditorField<HTMLTextAreaElement>("#card-note");
    const thumbnailField = this.getCardEditorField<HTMLInputElement>("#card-thumbnail-url");
    const thumbnailModeField = this.getCardEditorField<HTMLInputElement>('input[name="thumbnailMode"]');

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
      const applied: string[] = [];
      const skipped: string[] = [];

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
        const extra =
          skipped.length > 0 ? ` Existing ${skipped.join(", ")} values were kept.` : "";
        this.setPreviewStatus(`Applied ${applied.join(", ")} from the page.${extra}`, "success");
        return;
      }

      this.setPreviewStatus(
        preview.thumbnailDataUrl || preview.title || preview.description
          ? "Preview data was found, but your existing values were kept. Clear a field to replace it."
          : "No usable preview metadata was found on that page.",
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

  private async handleCardFormSubmit(form: HTMLFormElement): Promise<void> {
    try {
      const formData = new FormData(form);
      const file = formData.get("thumbnailFile");
      const rawTitle = String(formData.get("title") || "").trim();
      const rawUrl = String(formData.get("url") || "");
      const normalizedUrl = normalizeUrl(rawUrl);
      const fallbackTitle = rawTitle || compactUrlLabel(normalizedUrl) || "New bookmark";
      const existingCard =
        this.cardDialog?.dataset.mode === "edit" && this.cardDialog.dataset.cardId
          ? getCardById(this.state, this.cardDialog.dataset.cardId)
          : undefined;
      let thumbnailUrl = String(formData.get("thumbnailUrl") || "").trim();
      let thumbnailMode = this.inferThumbnailMode(thumbnailUrl);
      let thumbnailImportWarning: string | undefined;

      if (file instanceof File && file.size > 0) {
        thumbnailUrl = await this.fileToDataUrl(file);
        thumbnailMode = "upload";
      } else if (thumbnailUrl) {
        try {
          const importedThumbnail = await this.importSubmittedThumbnail(thumbnailUrl, normalizedUrl);
          thumbnailUrl = importedThumbnail.thumbnailUrl;
          thumbnailMode = importedThumbnail.thumbnailMode;
        } catch (error) {
          thumbnailImportWarning =
            error instanceof Error
              ? error.message
              : "The thumbnail URL could not be imported.";

          if (existingCard?.thumbnailUrl) {
            thumbnailUrl = existingCard.thumbnailUrl;
            thumbnailMode = existingCard.thumbnailMode;
          } else {
            thumbnailUrl = "";
            thumbnailMode = "none";
          }
        }
      }

      const payload: CardInput = {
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
          thumbnailImportWarning
            ? existingCard?.thumbnailUrl
              ? "The new image URL failed, so DeckDuck kept the existing thumbnail."
              : "The image URL failed, so DeckDuck saved the bookmark without a thumbnail."
            : payload.title,
          thumbnailImportWarning ? "warning" : "success"
        );
      } else {
        await this.service.createCard(payload);
        this.showToast(
          thumbnailImportWarning ? "Bookmark added with warning" : "Bookmark added",
          thumbnailImportWarning
            ? "The image URL failed, so DeckDuck saved the bookmark without a thumbnail."
            : payload.title,
          thumbnailImportWarning ? "warning" : "success"
        );
      }

      if (thumbnailImportWarning) {
        this.setPreviewStatus(
          existingCard?.thumbnailUrl
            ? "The new image URL could not be imported. DeckDuck kept the existing thumbnail and saved the rest."
            : "The image URL could not be imported. DeckDuck saved the bookmark without a thumbnail.",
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

  private async handleGroupFormSubmit(form: HTMLFormElement): Promise<void> {
    const formData = new FormData(form);
    const payload: GroupInput = {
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

  private async fileToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Image upload failed."));
      reader.onload = () => resolve(String(reader.result || ""));
      reader.readAsDataURL(file);
    });
  }

  private async openCard(cardId: string, modeOverride?: "current" | "new"): Promise<void> {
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

  private async openAllInGroup(groupId: string): Promise<void> {
    const cards = getCardsForGroup(this.state, groupId);

    for (const card of cards) {
      await this.service.markCardUsed(card.id);
      await chrome.tabs.create({ url: card.url, active: false });
    }
  }

  private async finishOpenAllInGroup(groupId: string): Promise<void> {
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

  private async handleManualManagedRefresh(): Promise<void> {
    const effectiveSettings = getEffectiveManagedSettings(this.state);

    if (!effectiveSettings.enabled || !effectiveSettings.endpointUrl) {
      this.showToast("No company source configured", "Personal bookmarks continue to work locally.", "warning");
      return;
    }

    try {
      const result = await this.service.refreshManagedConfig(true);
      const warningDetail =
        result?.warnings.length
          ? ` ${result.warnings.length} warning${result.warnings.length === 1 ? "" : "s"} skipped invalid company items.`
          : "";
      this.showToast(
        result?.warnings.length ? "Company content refreshed with warnings" : "Company content refreshed",
        result
          ? `${result.payload.groups.length} group${result.payload.groups.length === 1 ? "" : "s"} loaded.${warningDetail}`
          : "The company source is ready.",
        result?.warnings.length ? "warning" : "success"
      );
    } catch (error) {
      this.showToast(
        "Company content unavailable",
        error instanceof Error
          ? `${error.message} Personal bookmarks still work locally.`
          : "Personal bookmarks still work locally.",
        "warning"
      );
    }
  }

  private async executePaletteItem(item: PaletteItem): Promise<void> {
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
          this.showCardEditor(undefined, {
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

  private async handleClick(event: Event): Promise<void> {
    const target = event.target as HTMLElement | null;

    if (!target) {
      return;
    }

    const cardMenu = target.closest<HTMLDetailsElement>(".card-menu");
    const button = target.closest<HTMLElement>("[data-action]");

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
            await this.openWebSearch(button.dataset.engineId as SearchEngineId, this.ui.searchQuery);
          }
          return;
        case "filter-tag": {
          const tag = button.dataset.tag?.trim();

          if (!tag) {
            return;
          }

          const nextTagFilter = this.ui.activeTagFilter && this.tagsMatch(this.ui.activeTagFilter, tag) ? undefined : tag;
          const sourceCard = target.closest<HTMLElement>(".bookmark-card[data-group-id]");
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
          this.ui.activeTagFilter = undefined;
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
          const thumbnailField = this.getCardEditorField<HTMLInputElement>("#card-thumbnail-url");
          const thumbnailModeField = this.getCardEditorField<HTMLInputElement>('input[name="thumbnailMode"]');
          const thumbnailFileField = this.getCardEditorField<HTMLInputElement>("#card-thumbnail-file");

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
              card
                ? {
                    label: "Undo",
                    handler: async () => {
                      await this.service.restoreCard(card);
                      this.showToast("Bookmark restored", card.title, "success");
                    }
                  }
                : undefined
            );
          }
          return;
        case "open-card":
          if (cardId) {
            const mouseEvent = event as MouseEvent;
            await this.openCard(cardId, mouseEvent.metaKey || mouseEvent.ctrlKey ? "new" : undefined);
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
              group && personalGroupIndex >= 0
                ? {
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
                  }
                : undefined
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

    const groupTab = target.closest<HTMLElement>(".group-tab[data-group-id]");
    if (groupTab?.dataset.groupId && !groupTab.dataset.action) {
      await this.activateGroup(groupTab.dataset.groupId);
    }
  }

  private async handleInput(event: Event): Promise<void> {
    const target = event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;

    if (!target) {
      return;
    }

    if (target.id === "quick-search-input") {
      this.ui.searchQuery = target.value;

      if (target.value.trim()) {
        this.ui.activeTagFilter = undefined;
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
      const thumbnailField = this.getCardEditorField<HTMLInputElement>("#card-thumbnail-url");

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

  private async handleChange(event: Event): Promise<void> {
    const target = event.target as HTMLInputElement | null;

    if (!target) {
      return;
    }

    if (target.id === "card-thumbnail-file" && target.files?.[0]) {
      const dataUrl = await this.fileToDataUrl(target.files[0]);
      const thumbnailField = this.getCardEditorField<HTMLInputElement>("#card-thumbnail-url");
      const thumbnailModeField = this.getCardEditorField<HTMLInputElement>('input[name="thumbnailMode"]');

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

  private async handlePaste(event: ClipboardEvent): Promise<void> {
    const target = event.target;
    const isEditableTarget =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLElement && target.isContentEditable);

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
    this.showCardEditor(undefined, {
      initial,
      focusField: "title"
    });
    this.showToast("Quick add ready", "Review the title or press Ctrl/Cmd + Enter to save.", "info");
  }

  private async handleSubmit(event: Event): Promise<void> {
    const target = event.target as HTMLFormElement | null;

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

  private async handleKeydown(event: KeyboardEvent): Promise<void> {
    const isInput =
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLTextAreaElement ||
      event.target instanceof HTMLSelectElement;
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
      const form = event.target instanceof HTMLElement ? event.target.closest<HTMLFormElement>("form") : null;
      const cardSurface = event.target instanceof HTMLElement ? event.target.closest<HTMLButtonElement>(".bookmark-card__surface") : null;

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
      const focusedCardSurface = event.target instanceof HTMLElement
        ? event.target.closest<HTMLButtonElement>(".bookmark-card__surface")
        : null;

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

      const nextIndex = event.key === "ArrowRight"
        ? (currentIndex + 1) % groups.length
        : (currentIndex - 1 + groups.length) % groups.length;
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

    const menuToggle = event.target instanceof HTMLElement
      ? event.target.closest<HTMLElement>(".card-menu__toggle")
      : null;
    if (menuToggle && event.key === "ArrowDown") {
      const menu = menuToggle.closest<HTMLDetailsElement>(".card-menu");
      const firstAction = menu?.querySelector<HTMLButtonElement>(".card-menu__panel button:not([disabled])");

      if (menu?.open && firstAction) {
        event.preventDefault();
        firstAction.focus();
      }
    }
  }

  private handleDragStart(event: DragEvent): void {
    const target = event.target as HTMLElement | null;
    const card = target?.closest<HTMLElement>(".bookmark-card[data-card-id]");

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

  private handleDragOver(event: DragEvent): void {
    const target = event.target as HTMLElement | null;

    if (this.ui.draggingCardId) {
      const groupTab = target?.closest<HTMLElement>(".group-tab[data-group-id]");
      const card = target?.closest<HTMLElement>(".bookmark-card[data-card-id]");

      if (groupTab?.dataset.groupId || card?.dataset.cardId) {
        event.preventDefault();
        if (event.dataTransfer) {
          event.dataTransfer.dropEffect = "move";
        }
      }

      const nextGroupId = groupTab?.dataset.groupId;
      const nextCardId = card?.dataset.cardId === this.ui.draggingCardId ? undefined : card?.dataset.cardId;

      if (
        this.ui.highlightedDropGroupId !== nextGroupId ||
        this.ui.highlightedDropCardId !== nextCardId
      ) {
        this.ui.highlightedDropGroupId = nextGroupId;
        this.ui.highlightedDropCardId = nextCardId;
        this.syncDragFeedback(nextCardId, nextGroupId);
      }
      return;
    }

  }

  private async handleDrop(event: DragEvent): Promise<void> {
    const target = event.target as HTMLElement | null;

    if (this.ui.draggingCardId) {
      event.preventDefault();
      const groupTab = target?.closest<HTMLElement>(".group-tab[data-group-id]");
      const targetCard = target?.closest<HTMLElement>(".bookmark-card[data-card-id]");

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

  private resetDragState(): void {
    if (this.ui.draggingCardId || this.ui.highlightedDropGroupId || this.ui.highlightedDropCardId) {
      this.ui.draggingCardId = undefined;
      this.ui.highlightedDropGroupId = undefined;
      this.ui.highlightedDropCardId = undefined;
      this.syncDragFeedback();
    }
  }

  private syncDragFeedback(targetCardId?: string, targetGroupId?: string): void {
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
      document
        .querySelector<HTMLElement>(`.bookmark-card[data-card-id="${CSS.escape(targetCardId)}"]`)
        ?.classList.add("bookmark-card--drop-target");
    }

    if (targetGroupId) {
      document
        .querySelector<HTMLElement>(`.group-tab[data-group-id="${CSS.escape(targetGroupId)}"]`)
        ?.classList.add("group-tab--drop-target");
    }

    if (!this.ui.draggingCardId) {
      document.querySelectorAll(".bookmark-card--dragging").forEach((element) => {
        element.classList.remove("bookmark-card--dragging");
      });
    }
  }
}

const app = new DeckDuckNewTabApp();
void app.init();
