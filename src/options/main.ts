import {
  ACCENT_SWATCHES,
  CARD_SHAPE_OPTIONS,
  CARD_ROW_LIMIT_OPTIONS,
  CARD_SIZE_OPTIONS,
  DEFAULT_ACCENT,
  DENSITY_OPTIONS,
  RECENT_STRIP_STYLE_OPTIONS,
  SEARCH_ENGINE_OPTIONS,
  SETTINGS_SECTIONS,
  SORT_MODE_OPTIONS,
  THEME_OPTIONS,
  WALLPAPER_FIT_OPTIONS,
  WORKSPACE_MODE_OPTIONS
} from "../shared/constants";
import { listBookmarkFolders } from "../shared/bookmarks";
import { createBackupPayload, downloadJson, parseBackupJson } from "../shared/export";
import { normalizeManagedOriginAllowlist, validateManagedEndpoint } from "../shared/managed-config";
import { SEARCH_ENGINE_DEFINITIONS, getSearchEngineDefinition, isSearchEngineId } from "../shared/search-engines";
import { hashPasscode, verifyPasscode } from "../shared/security";
import { getResolvedOneDriveConfig, hasBuiltInOneDriveClientId, shouldExposeAdvancedOneDriveOverride } from "../shared/sync-config";
import { DeckDuckDataService } from "../shared/state-service";
import type {
  BrowserBookmarkFolder,
  CardRowLimit,
  CardShape,
  CardSize,
  GroupRecord,
  LayoutDensity,
  PersonalState,
  RecentStripStyle,
  SearchEngineId,
  SyncDirection,
  SyncStatus
} from "../shared/types";
import {
  describeWallpaper,
  escapeHtml,
  getAccentInk,
  getEffectiveAccentColor,
  getEffectiveCardShape,
  getEffectiveCardSize,
  getEffectiveDensity,
  getEffectiveManagedPayload,
  getEffectiveManagedSettings,
  getMonogram,
  isCompanyMode,
  isPolicyManaged,
  normalizeHexColor,
  replaceHtml,
  shouldShowManagedContent,
  shortDate
} from "../shared/utils";
import { renderConfirmDialog, renderGroupEditorDialog, renderOnboardingDialog } from "../newtab/render";

type StatusTone = "info" | "success" | "warning" | "danger";
type ProtectedAction =
  | { type: "switch-workspace-mode"; mode: "individual" }
  | { type: "save-managed-source"; endpointUrl: string; allowedOrigins: string[] }
  | { type: "clear-managed-source" }
  | { type: "load-sample-company" }
  | { type: "disable-company-lock" }
  | { type: "reset-defaults" }
  | { type: "import-backup"; personalState: PersonalState; label: string };

function parseManagedAllowedOriginsInput(rawValue: string): string[] {
  const entries = rawValue
    .split(/\r?\n|,/)
    .map((entry) => entry.trim())
    .filter(Boolean);

  return normalizeManagedOriginAllowlist(entries);
}

class DeckDuckOptionsApp {
  private readonly service = new DeckDuckDataService();
  private bookmarkFolders: BrowserBookmarkFolder[] = [];
  private statusMessage = "DeckDuck keeps personal data local. Company setup only appears when Company mode is on.";
  private statusTone: StatusTone = "info";
  private pendingProtectedAction?: ProtectedAction;
  private pendingRenderAnchor?: {
    sectionId?: string;
    sectionOffset: number;
    scrollY: number;
    openDetailIds: string[];
  };
  private lockedRenderAnchor?: {
    sectionId?: string;
    sectionOffset: number;
    scrollY: number;
    openDetailIds: string[];
  };
  private renderAnchorLockUntil = 0;
  private draggingGroupId?: string;

  private readonly nav = document.querySelector<HTMLElement>("#settings-nav");
  private readonly panels = document.querySelector<HTMLElement>("#settings-panels");
  private readonly status = document.querySelector<HTMLElement>("#settings-status");
  private readonly dialog = document.querySelector<HTMLDialogElement>("#options-dialog");
  private readonly importFileInput = document.querySelector<HTMLInputElement>("#import-file-input");
  private readonly wallpaperFileInput = document.querySelector<HTMLInputElement>("#wallpaper-file-input");

  async init(): Promise<void> {
    await this.service.init();
    this.service.subscribe(() => this.render());
    this.bindEvents();
    await this.loadBookmarkFolders();
    this.render();
  }

  private get state() {
    return this.service.getState();
  }

  private async loadBookmarkFolders(): Promise<void> {
    this.bookmarkFolders = await listBookmarkFolders();
  }

  private bindEvents(): void {
    document.addEventListener("click", (event) => void this.handleClick(event));
    document.addEventListener("change", (event) => void this.handleChange(event));
    document.addEventListener("input", (event) => void this.handleInput(event));
    document.addEventListener("submit", (event) => void this.handleSubmit(event));
    document.addEventListener("dragstart", (event) => this.handleDragStart(event));
    document.addEventListener("dragover", (event) => this.handleDragOver(event));
    document.addEventListener("drop", (event) => void this.handleDrop(event));
    document.addEventListener("dragend", () => this.clearGroupDragState());
  }

  private setStatus(message: string, tone: StatusTone = "info"): void {
    this.statusMessage = message;
    this.statusTone = tone;
    this.renderStatus();
  }

  private render(): void {
    const now = Date.now();
    const renderAnchor =
      this.pendingRenderAnchor ||
      (this.lockedRenderAnchor && now < this.renderAnchorLockUntil ? this.lockedRenderAnchor : undefined) ||
      this.captureRenderAnchor();
    this.pendingRenderAnchor = undefined;

    if (this.lockedRenderAnchor && now >= this.renderAnchorLockUntil) {
      this.lockedRenderAnchor = undefined;
    }

    this.applyTheme();
    this.renderStatus();
    this.renderNav();
    this.renderPanels();
    this.restoreRenderAnchor(renderAnchor);
  }

  private captureRenderAnchor(): {
    sectionId?: string;
    sectionOffset: number;
    scrollY: number;
    openDetailIds: string[];
  };
  private captureRenderAnchor(preferredSection: HTMLElement | null): {
    sectionId?: string;
    sectionOffset: number;
    scrollY: number;
    openDetailIds: string[];
  };
  private captureRenderAnchor(preferredSection?: HTMLElement | null): {
    sectionId?: string;
    sectionOffset: number;
    scrollY: number;
    openDetailIds: string[];
  } {
    const openDetailIds = Array.from(document.querySelectorAll<HTMLDetailsElement>("details[id][open]")).map((detail) => detail.id);
    const focusedSection = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(".settings-panel");
    const panels = Array.from(document.querySelectorAll<HTMLElement>(".settings-panel"));
    const visibleSection =
      preferredSection ||
      focusedSection ||
      panels.find((panel) => {
        const rect = panel.getBoundingClientRect();
        return rect.top <= 140 && rect.bottom >= 140;
      }) ||
      panels.find((panel) => panel.getBoundingClientRect().top >= 0);

    return {
      sectionId: visibleSection?.id,
      sectionOffset: visibleSection ? visibleSection.getBoundingClientRect().top : 0,
      scrollY: window.scrollY,
      openDetailIds
    };
  }

  private rememberRenderAnchorFromElement(element?: HTMLElement | null): void {
    const panel = element?.closest<HTMLElement>(".settings-panel");

    if (!panel) {
      return;
    }

    const anchor = this.captureRenderAnchor(panel);
    this.pendingRenderAnchor = anchor;
    this.lockedRenderAnchor = anchor;
    this.renderAnchorLockUntil = Date.now() + 2500;
  }

  private restoreRenderAnchor(anchor: {
    sectionId?: string;
    sectionOffset: number;
    scrollY: number;
    openDetailIds: string[];
  }): void {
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

  private renderStatus(): void {
    if (!this.status) {
      return;
    }

    const chip = document.createElement("div");
    chip.className = `settings-status__chip settings-status__chip--${this.statusTone}`;
    chip.textContent = this.statusMessage;
    this.status.replaceChildren(chip);
  }

  private jumpToSection(sectionId: string): void {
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

  private isLocalCompanyLockEnabled(): boolean {
    const lock = this.state.personal.security.companyModeLock;
    return isCompanyMode(this.state) && !isPolicyManaged(this.state) && lock.enabled && Boolean(lock.passcodeHash);
  }

  private setDialogVariant(variant: "default" | "compact" | "wide" = "default"): void {
    if (!this.dialog) {
      return;
    }

    this.dialog.className = `deckduck-dialog${
      variant === "wide" ? " deckduck-dialog--wide" : variant === "compact" ? " deckduck-dialog--compact" : ""
    }`;
  }

  private showOnboardingDialog(): void {
    if (!this.dialog) {
      return;
    }

    this.setDialogVariant("wide");
    replaceHtml(this.dialog, renderOnboardingDialog());
    this.dialog.showModal();
  }

  private showCompanyLockDialog(mode: "enable" | "change"): void {
    if (!this.dialog) {
      return;
    }

    this.setDialogVariant();
    const hint = this.state.personal.security.companyModeLock.hint || "";
    const title = mode === "enable" ? "Lock company mode" : "Change company passcode";
    const body =
      mode === "enable"
        ? "Use a local admin passcode for pilot rollouts so people cannot switch back to Individual mode or change the company source accidentally."
        : "Update the local admin passcode that protects company mode changes on this browser.";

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
            ${
              mode === "change"
                ? `
                  <div class="field">
                    <label for="company-lock-current-passcode">Current passcode</label>
                    <input id="company-lock-current-passcode" name="currentPasscode" type="password" autocomplete="current-password" required />
                  </div>
                `
                : ""
            }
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
    this.dialog.querySelector<HTMLInputElement>(mode === "change" ? "#company-lock-current-passcode" : "#company-lock-passcode")?.focus();
  }

  private requestCompanyUnlock(
    action: ProtectedAction,
    title: string,
    body: string
  ): void {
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
            ${
              hint
                ? `
                  <div class="field field--wide">
                    <label>Hint</label>
                    <div class="status-chip">${escapeHtml(hint)}</div>
                  </div>
                `
                : ""
            }
          </div>
          <footer class="dialog-shell__actions">
            <button type="button" class="ghost-button" data-action="close-dialog">Cancel</button>
            <button type="submit" class="primary-button">Unlock</button>
          </footer>
        </div>
      </form>
    `);
    this.dialog.showModal();
    this.dialog.querySelector<HTMLInputElement>("#company-unlock-passcode")?.focus();
  }

  private async executeProtectedAction(action: ProtectedAction): Promise<void> {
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

  private clearGroupDragState(): void {
    this.draggingGroupId = undefined;
    document.querySelectorAll(".settings-list__row--dragging, .settings-list__row--drop-target").forEach((element) => {
      element.classList.remove("settings-list__row--dragging", "settings-list__row--drop-target");
    });
  }

  private getSettingsSections() {
    const sections: Array<{ id: string; title: string }> = SETTINGS_SECTIONS
      .filter((section) => section.id !== "managed")
      .map((section) => ({
      id: section.id,
      title: section.title
      }));

    if (isCompanyMode(this.state)) {
      const syncIndex = sections.findIndex((section) => section.id === "sync");
      sections.splice(syncIndex >= 0 ? syncIndex + 1 : sections.length - 1, 0, { id: "company", title: "Company" }, { id: "managed", title: "Company source" });
    }

    return sections;
  }

  private renderNav(): void {
    if (!this.nav) {
      return;
    }

    replaceHtml(
      this.nav,
      this.getSettingsSections()
        .map((section) => `<a href="#${section.id}" class="settings-nav__link">${escapeHtml(section.title)}</a>`)
        .join("")
    );
  }

  private renderPanels(): void {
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
    const managedPayload = companyMode ? getEffectiveManagedPayload(state) : undefined;
    const managedSettings = companyMode ? getEffectiveManagedSettings(state) : state.managed.settings;
    const allowedOriginsSummary = managedSettings.allowedOrigins.length
      ? managedSettings.allowedOrigins.join(", ")
      : "Internal/private host only";
    const managedContentVisible = shouldShowManagedContent(state);
    const companySourceConfigured = Boolean(managedSettings.endpointUrl || managedPayload);
    const canRefreshCompanySource = Boolean(managedSettings.endpointUrl);
    const bundledOrigin = new URL(chrome.runtime.getURL("")).origin;
    const usingBundledCompanySample =
      !policyManaged &&
      Boolean(managedPayload) &&
      managedPayload?.sourceOrigin === bundledOrigin &&
      !managedSettings.endpointUrl;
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
    const effectiveWallpaperOverlay = managedWallpaperActive
      ? Math.round((managedPayload?.wallpaper?.overlayOpacity ?? 0.22) * 100)
      : Math.round(prefs.wallpaper.overlayOpacity * 100);
    const groupCounts = new Map(personalGroups.map((group) => [group.id, state.personal.cards.filter((card) => card.groupId === group.id).length]));
    const onboardingCompleted = state.personal.onboarding.completed;
    const companyModeLock = state.personal.security.companyModeLock;
    const localCompanyLockActive = companyModeLock.enabled && Boolean(companyModeLock.passcodeHash) && !policyManaged;
    const brandMonogram = getMonogram(managedBranding?.shortName || managedBranding?.companyName, "DD");
    const brandName = managedBranding?.companyName || "DeckDuck company brand";
    const brandSubtitle = managedBranding?.companyName
      ? `Shown as the main workspace title, with a smaller Powered by DeckDuck line beneath it.`
      : "Add an optional company name or logo in the managed JSON to brand the workspace header.";
    const companyStatusHeading = policyManaged
      ? policySource === "policy-config"
        ? "Organization content is managed by policy"
        : policySource === "policy-endpoint"
          ? managedPayload
            ? "Organization source is connected"
            : "Organization source is ready"
          : "Company mode is managed by policy"
      : usingBundledCompanySample
        ? "Sample company preview is active"
        : managedPayload
          ? "Company mode is active"
          : companySourceConfigured
            ? "Company mode is ready to connect"
            : "Company mode is waiting for a source";
    const companyStatusBody = policyManaged
      ? policySource === "policy-config"
        ? "DeckDuck is receiving approved company branding and read-only resources directly from browser policy. Personal groups remain local and editable."
        : policySource === "policy-endpoint"
          ? managedPayload
            ? "DeckDuck is using the policy-managed company endpoint to layer approved branding and read-only resources on top of the local personal workspace."
            : "Your organization has already supplied the company endpoint. Refresh below when you want DeckDuck to load the latest managed workspace."
          : "Your organization is locking DeckDuck into Company mode. Managed content will appear here when policy later supplies either a config payload or an approved company endpoint."
      : usingBundledCompanySample
        ? "DeckDuck is showing the bundled sample company workspace so you can preview the rollout experience without a live endpoint."
        : managedPayload
          ? "DeckDuck is layering approved company branding and read-only managed content on top of the local personal workspace."
          : companySourceConfigured
            ? "A company source is saved. Refresh it below when you want DeckDuck to load or update the company workspace."
            : "Add your organization's DeckDuck setup URL below when you want branding and managed groups to appear.";
    const companyConnectionLabel = policyManaged
      ? policySource === "policy-config"
        ? "Managed by policy"
        : policySource === "policy-endpoint"
          ? managedPayload
            ? "Connected"
            : "Policy endpoint ready"
          : "Policy lock only"
      : usingBundledCompanySample
        ? "Sample loaded"
        : managedPayload
          ? "Connected"
          : companySourceConfigured
            ? "Source saved"
            : "Not connected yet";
    const appearanceControls = companyMode
      ? ""
      : `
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
    const appearanceTitle = companyMode
      ? "Workspace mode, theme, and wallpaper"
      : "Workspace mode, theme, and accent";
    const appearanceNote = companyMode
      ? `<p class="settings-panel__note">${
          policyForceCompanyMode
            ? "Your organization is locking DeckDuck into Company mode. Theme and wallpaper controls stay here, while company delivery details live below."
            : policyManaged
              ? "Organization policy is available for Company mode. Theme and wallpaper controls stay here, while company delivery details live below."
            : "Company mode keeps theme and wallpaper controls here. Branding preview and the company source live in the sections below."
        }</p>`
      : `<p class="settings-panel__note">DeckDuck starts as a personal product. Company setup stays hidden unless you deliberately switch Workspace mode to Company.</p>`;
    const wallpaperControls = companyMode
      ? `
        <p class="settings-panel__note">
          ${
            managedWallpaperActive
              ? `Wallpaper is currently managed from ${escapeHtml(managedPayload?.sourceOrigin || "the approved company origin")}. Switch back to Individual mode when you want to edit your personal wallpaper settings directly.`
              : managedPayload?.wallpaper
                ? "No managed wallpaper is taking over right now, so your personal wallpaper settings still define the background."
                : "No managed wallpaper is loaded yet. If one is supplied later, it will override the personal image while Company mode is active."
          }
        </p>
      `
      : `
        <div class="inline-row">
          <button type="button" class="primary-button" data-action="upload-wallpaper">Upload wallpaper</button>
          <button type="button" class="ghost-button" data-action="clear-wallpaper">Clear wallpaper</button>
          ${
            managedPayload?.wallpaper
              ? `<span class="status-chip">Managed wallpaper available from ${escapeHtml(managedPayload.sourceOrigin)}</span>`
              : ""
          }
        </div>
      `;
    const companyLayoutNote = companyMode
      ? `
        <p class="settings-panel__note">
          ${
            managedCardSizeActive || managedDensityActive
              ? "Company mode is applying managed layout overrides where they are provided."
              : "Company mode is on, but layout is still using your personal sizing preferences because no managed override is loaded yet."
          }
        </p>
      `
      : "";
    const managedSectionIntro = companyMode
      ? `<p class="settings-panel__note">${
          policyManaged
            ? "This company source is being delivered by browser policy, so the controls below are read-only for end users."
            : "Most people only need this once. If your organization gave you a DeckDuck setup URL, save it here and DeckDuck can load the approved brand, groups, and optional layout overrides."
        }</p>`
      : "";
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
            companyMode
              ? "Company mode is active, but DeckDuck still behaves like personal boards first."
              : "DeckDuck starts in Individual mode so people can begin using it immediately."
          )}</strong>
          <p>${escapeHtml(
            companyMode
              ? "Managed groups can layer on top, but your own groups, cards, and layout preferences remain local to this browser."
              : "Create groups for contexts, add cards into each group, and tune the layout once the board shape feels right."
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
                companyMode
                  ? "Your workspace can now show approved company groups, branding, and announcements without replacing your personal setup."
                  : "Most personal users never need this. Turn it on only if your organization gives you a DeckDuck rollout or policy install."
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
    const companySection = companyMode
      ? `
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
              ${
                managedBranding?.logoUrl
                  ? `<img src="${escapeHtml(managedBranding.logoUrl)}" alt="" />`
                  : escapeHtml(brandMonogram)
              }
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
                policyManaged
                  ? policySource === "policy-config"
                    ? "Managed groups and branding are coming from browser policy, so there is no URL for end users to edit here."
                    : policySource === "policy-endpoint"
                      ? managedPayload
                        ? "Managed groups appear on the new-tab page as read-only company resources from the organization endpoint."
                        : "The organization endpoint is present, but the managed payload has not been loaded yet."
                      : "Browser policy is controlling Company mode, but no managed company payload has been delivered yet."
                  : usingBundledCompanySample
                    ? "The bundled sample company config is loaded locally so you can preview the managed workspace."
                    : managedPayload
                      ? "Managed groups appear on the new-tab page as read-only company resources."
                      : companySourceConfigured
                        ? "The source is saved, but the company payload has not been loaded yet."
                        : "Company source controls stay below, ready for a setup URL when you need one."
              )}</p>
            </article>
          </div>
          <p class="settings-panel__note">
            ${
              policyManaged
                ? "Company mode never replaces personal data. It layers approved branding and managed resources on top while browser policy controls the company delivery details."
                : "Company mode never replaces personal data. It layers approved branding and managed resources on top, and the Company source section below is where admins or pilot users connect the rollout."
            }
          </p>
        </section>
      `
      : "";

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
            note: policyForceCompanyMode
              ? "Your organization is locking DeckDuck into Company mode."
              : policyManaged
                ? "Organization policy is available. Switch to Company when you want the managed workspace to appear."
                : "Switch between a personal setup and company-managed branding.",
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
            note: managedWallpaperActive
              ? "This is currently managed by company settings."
              : "Choose how uploaded wallpapers scale behind the interface.",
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
            note: managedCardSizeActive
              ? "This is currently managed by company settings."
              : "Pick how wide and visually prominent each bookmark card should feel.",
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
            note: managedCardShapeActive
              ? "This is currently managed by company settings."
              : "Choose how much thumbnail presence each bookmark card should carry, or turn it off for text-first cards.",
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
            note: managedDensityActive
              ? "This is currently managed by company settings."
              : "Controls how tightly cards and interface elements are spaced.",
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
          ${personalGroups
            .map(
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
            )
            .join("")}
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
                    ${this.bookmarkFolders
                      .map(
                        (folder) =>
                          `<option value="${folder.id}">${escapeHtml(folder.path)} (${folder.itemCount})</option>`
                      )
                      .join("")}
                  </select>
                </div>
                <div class="field">
                  <label for="bookmark-target">Import into</label>
                  <select id="bookmark-target" name="targetGroupId">
                    ${personalGroups
                      .map((group) => `<option value="${group.id}">${escapeHtml(group.name)}</option>`)
                      .join("")}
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
        ${
          policyManaged
            ? `
              <div class="status-box">
                <strong>${escapeHtml(
                  policySource === "policy-config"
                    ? "Managed directly by your organization"
                    : policySource === "policy-endpoint"
                      ? managedPayload
                        ? "Organization endpoint connected"
                        : "Organization endpoint configured"
                      : "Company mode is locked by policy"
                )}</strong>
                <p>${escapeHtml(
                  policySource === "policy-config"
                    ? "DeckDuck is reading company branding and managed groups directly from browser policy. End users do not need to paste a setup URL."
                    : policySource === "policy-endpoint"
                      ? managedPayload
                        ? "DeckDuck is using the organization-managed endpoint supplied by browser policy. Refresh is available, but the URL itself is read-only."
                        : "Your organization has supplied the company endpoint through browser policy. Refresh it when you want to pull the latest company workspace."
                      : "DeckDuck is being held in Company mode by browser policy, but no company config payload or endpoint is present yet."
                )}</p>
              </div>
              <div class="field-grid">
                <div class="field">
                  <label>Delivery</label>
                  <div class="status-chip">${escapeHtml(
                    policySource === "policy-config"
                      ? "Inline policy config"
                      : policySource === "policy-endpoint"
                        ? "Policy-managed endpoint"
                        : "Policy-managed mode"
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
            `
            : `
              <form id="managed-settings-form" class="managed-form">
                <div class="status-box">
                  <strong>${escapeHtml(
                    usingBundledCompanySample
                      ? "Sample company loaded"
                      : managedPayload
                        ? "Connected to a company source"
                        : companySourceConfigured
                          ? "Company source saved"
                          : "No company source saved yet"
                  )}</strong>
                  <p>${escapeHtml(
                    usingBundledCompanySample
                      ? "DeckDuck is using the bundled sample company config for testing. Save a real organization URL when you are ready to connect a live rollout."
                      : managedPayload
                        ? "DeckDuck is using the saved source to show managed groups and branding in Company mode."
                        : companySourceConfigured
                          ? "The source is saved. Use Refresh now to pull the latest company workspace."
                          : "Only add a source here if your organization gave you a DeckDuck setup URL, or load the sample company below to test the managed experience."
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
            `
        }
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
          ${
            policyManaged
              ? "This company source is centrally managed. End users do not need to paste or edit a company URL here."
              : "This URL should use HTTPS and come from your organization. In Individual mode this section disappears and no company content is shown."
          }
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
              <p>${
                policyManaged
                  ? "Browser policy is already stronger than a local passcode, so end users do not need an extra company-mode lock here."
                  : companyMode
                    ? "Use a local admin passcode if you do not want people switching back to Individual mode or changing the company source casually."
                    : "Switch to Company mode first if you want to add a local admin passcode for pilot setups."
              }</p>
            </div>
            <div class="field-grid field-grid--tight">
              <div class="field">
                <label>Status</label>
                <div class="status-chip ${localCompanyLockActive ? "status-chip--accent" : ""}">
                  ${escapeHtml(
                    policyManaged
                      ? "Policy managed"
                      : localCompanyLockActive
                        ? "Local lock on"
                        : "No local lock"
                  )}
                </div>
              </div>
              <div class="field">
                <label>Hint</label>
                <div class="status-chip">${escapeHtml(companyModeLock.hint || "None")}</div>
              </div>
            </div>
            <div class="inline-row">
              ${
                policyManaged
                  ? `<span class="status-chip">Policy already controls company mode</span>`
                  : companyMode
                    ? localCompanyLockActive
                      ? `
                        <button type="button" class="ghost-button" data-action="change-company-lock">Change passcode</button>
                        <button type="button" class="ghost-button" data-action="disable-company-lock">Turn off lock</button>
                      `
                      : `<button type="button" class="primary-button" data-action="enable-company-lock">Turn on lock</button>`
                    : `<button type="button" class="ghost-button" data-action="jump-section" data-section-id="appearance">Enable Company mode first</button>`
              }
            </div>
          </article>
        </div>
      </section>
    `);
  }

  private renderToggle(id: string, label: string, checked: boolean): string {
    return `
      <label class="settings-toggle" for="${id}">
        <span>${escapeHtml(label)}</span>
        <input id="${id}" type="checkbox" ${checked ? "checked" : ""} />
      </label>
    `;
  }

  private async moveGroup(groupId: string, direction: -1 | 1): Promise<void> {
    const groups = [...this.state.personal.groups];
    const currentIndex = groups.findIndex((group) => group.id === groupId);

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
      direction < 0
        ? `${group.name} moved earlier in the tab order.`
        : `${group.name} moved later in the tab order.`,
      "success"
    );
  }

  private renderSegmentedPicker(params: {
    label: string;
    action: string;
    currentValue: string;
    options: Array<{ value: string; title: string; summary: string; badge?: string }>;
    note?: string;
    disabled?: boolean;
  }): string {
    return `
      <section class="segmented-picker ${params.disabled ? "segmented-picker--disabled" : ""}">
        <div class="segmented-picker__header">
          <p class="segmented-picker__label">${escapeHtml(params.label)}</p>
          ${params.note ? `<p>${escapeHtml(params.note)}</p>` : ""}
        </div>
        <div class="segmented-picker__options" role="group" aria-label="${escapeHtml(params.label)}">
          ${params.options
            .map(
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
            )
            .join("")}
        </div>
      </section>
    `;
  }

  private getThemeModeMeta(mode: typeof this.state.personal.preferences.themeMode): { title: string; summary: string } {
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

  private getWorkspaceModeMeta(mode: typeof this.state.personal.preferences.workspaceMode): { title: string; summary: string } {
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

  private getSearchEngineMeta(engineId: SearchEngineId): { title: string; summary: string } {
    const engine = getSearchEngineDefinition(engineId);
    return {
      title: engine.title,
      summary: engine.summary
    };
  }

  private getSyncStatusMeta(status: SyncStatus): { label: string; summary: string; chipClass: string } {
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

  private getSyncDirectionLabel(direction?: SyncDirection): string {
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

  private renderPersonalSyncSection(): string {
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
    const setupToneTitle =
      usingCustomConfig
        ? "Connected with a local override"
        : usingBuiltInConfig
          ? "OneDrive preview is ready"
          : "OneDrive sign-in needs configuration";
    const setupToneSummary =
      usingCustomConfig
        ? "This browser is using a locally saved Microsoft app ID. Personal sync still writes only to your private OneDrive app folder."
        : usingBuiltInConfig
          ? "Connect your Microsoft account when you want a manual personal backup. This preview stays manual and writes only to DeckDuck's private app folder in OneDrive."
          : "Add a built-in DeckDuck Microsoft app ID, or use a local override in a development build.";
    const statusDetail =
      sync.lastError ||
      (providerValue === "none"
        ? "Personal sync is optional and off by default."
        : providerValue === "onedrive" && !syncConfigured
          ? showAdvancedOneDriveOverride
            ? "This build still needs a DeckDuck Microsoft app ID. A local override is available if you want to use your own app registration."
            : "This build still needs a bundled DeckDuck Microsoft app ID before users can connect OneDrive."
          : providerValue === "onedrive" && !syncConnected
            ? "The preview is configured. Sign in when you want to start using manual sync."
            : statusMeta.summary);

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
              <p>${
                escapeHtml(
                  showAdvancedOneDriveOverride
                    ? "Connect your Microsoft account below. OneDrive sync is an early preview, and advanced app details stay tucked away unless you intentionally expose them for testing or custom enterprise wiring."
                    : "Connect your Microsoft account below. OneDrive sync is an early preview that stays manual, local-first, and limited to DeckDuck's private app folder."
                )
              }</p>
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
            ${
              showAdvancedOneDriveOverride
                ? `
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
                `
                : ""
            }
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
            ${
              sync.onedrive.remoteFileWebUrl
                ? `<p class="settings-panel__note">Latest remote file: <a class="mono" href="${escapeHtml(sync.onedrive.remoteFileWebUrl)}" target="_blank" rel="noreferrer">${escapeHtml(remoteFileLabel)}</a></p>`
                : `<p class="settings-panel__note">The first successful push creates <span class="mono">${escapeHtml(remoteFileLabel)}</span> in your OneDrive app folder.</p>`
            }
          </article>

          ${
            sync.conflict
              ? `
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
              `
              : `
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
              `
          }
        </div>
      </section>
    `;
  }

  private getWallpaperFitMeta(fit: typeof this.state.personal.preferences.wallpaper.fit): { title: string; summary: string } {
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

  private getCardShapeMeta(shape: CardShape): {
    title: string;
    summary: string;
    emphasisLabel: string;
    emphasisSummary: string;
  } {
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

  private getCardSizeMeta(size: CardSize): { title: string; summary: string } {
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

  private getDensityMeta(density: LayoutDensity): { title: string; summary: string } {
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

  private getRecentStripStyleMeta(style: RecentStripStyle): { title: string; summary: string } {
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

  private getRowLimitMeta(limit: CardRowLimit): { title: string; summary: string } {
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

  private renderSearchEngineToggleGrid(): string {
    const prefs = this.state.personal.preferences;
    const allEnginesHidden = !prefs.enabledSearchEngines.length;

    return `
      <section class="search-engine-panel">
        <div class="segmented-picker__header">
          <p class="segmented-picker__label">Visible web engines</p>
          <p>Choose which engines appear under the top search bar when you type a query. Turn them all off if you want local-only search.</p>
        </div>
        <div class="search-engine-grid">
          ${SEARCH_ENGINE_DEFINITIONS
            .map((engine) => {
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
            })
            .join("")}
        </div>
        <p class="search-engine-panel__note">
          ${
            allEnginesHidden
              ? "Web launchers are currently off. The top search bar will stay local-only until you turn an engine back on."
              : "DeckDuck keeps filtering your local cards instantly. The web launchers only appear when a query is present."
          }
        </p>
      </section>
    `;
  }

  private getSortModeMeta(mode: typeof this.state.personal.preferences.smartSort): { title: string; summary: string } {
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

  private renderLayoutPreview(
    cardShape: CardShape,
    cardSize: CardSize,
    density: LayoutDensity,
    rowLimit: CardRowLimit,
    showNotes: boolean,
    showUrls: boolean,
    managedCardShapeActive: boolean,
    managedCardSizeActive: boolean,
    managedDensityActive: boolean
  ): string {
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
            ${previewCards
              .map(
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
                    ${
                      showUrls
                      ? `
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
                        `
                      : ""
                    }
                  </article>
                `
              )
              .join("")}
          </div>
        </div>
      </section>
    `;
  }

  private handleDragStart(event: DragEvent): void {
    const target = event.target as HTMLElement | null;
    const row = target?.closest<HTMLElement>(".settings-list__row[data-group-id]");

    if (!row?.dataset.groupId || !event.dataTransfer) {
      return;
    }

    this.draggingGroupId = row.dataset.groupId;
    row.classList.add("settings-list__row--dragging");
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", row.dataset.groupId);
  }

  private handleDragOver(event: DragEvent): void {
    const target = event.target as HTMLElement | null;
    const row = target?.closest<HTMLElement>(".settings-list__row[data-group-id]");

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

  private async handleDrop(event: DragEvent): Promise<void> {
    const target = event.target as HTMLElement | null;
    const row = target?.closest<HTMLElement>(".settings-list__row[data-group-id]");
    const targetGroupId = row?.dataset.groupId;
    const draggingGroupId = this.draggingGroupId;
    this.clearGroupDragState();

    if (!targetGroupId || !draggingGroupId || targetGroupId === draggingGroupId) {
      return;
    }

    event.preventDefault();
    const groups = [...this.state.personal.groups];
    const fromIndex = groups.findIndex((group) => group.id === draggingGroupId);
    const toIndex = groups.findIndex((group) => group.id === targetGroupId);

    if (fromIndex < 0 || toIndex < 0) {
      return;
    }

    const [group] = groups.splice(fromIndex, 1);
    groups.splice(toIndex, 0, group);
    await this.service.reorderGroups(groups.map((item) => item.id));
    this.setStatus(`${group.name} moved to position ${toIndex + 1}.`, "success");
  }

  private async handleClick(event: Event): Promise<void> {
    const target = event.target as HTMLElement | null;

    if (!target) {
      return;
    }

    const button = target.closest<HTMLElement>("[data-action]");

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
        const filename = `deckduck-backup-${new Date().toISOString().slice(0, 10)}.json`;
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
            getResolvedOneDriveConfig(this.state.sync).clientId
              ? "OneDrive selected for personal sync. You can connect your Microsoft account whenever you are ready."
              : "OneDrive selected, but this build still needs a DeckDuck Microsoft sign-in setup before users can connect.",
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
          hasBuiltInOneDriveClientId()
            ? "Custom OneDrive override cleared. DeckDuck will use its built-in Microsoft sign-in again."
            : "Custom OneDrive override cleared. This build still needs a bundled DeckDuck Microsoft sign-in before the standard connect flow can work.",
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
            action === "sync-keep-local"
              ? "Local DeckDuck data was pushed to OneDrive and the conflict was resolved in favor of this browser."
              : "Local DeckDuck data was pushed to OneDrive.",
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
            action === "sync-use-cloud"
              ? "The OneDrive copy replaced local DeckDuck data on this browser."
              : "The latest OneDrive DeckDuck snapshot was pulled into this browser.",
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
            themeMode: button.dataset.value as typeof this.state.personal.preferences.themeMode
          });
          this.setStatus(
            button.dataset.value === "system"
              ? "Theme mode set to System. DeckDuck will follow the browser or OS preference."
              : `Theme mode set to ${button.dataset.value[0].toUpperCase()}${button.dataset.value.slice(1)}.`,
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

          const nextMode = button.dataset.value as typeof this.state.personal.preferences.workspaceMode;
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
            nextMode === "company"
              ? effectiveManagedSettings.endpointUrl
                ? policyManaged
                  ? "Company mode enabled. DeckDuck can now use the organization-managed company source."
                  : "Company mode enabled. DeckDuck can now use your saved organization source."
                : policyManaged
                  ? "Company mode enabled. Organization-managed company content will appear when policy delivers it."
                  : "Company mode enabled. Add your organization's setup URL or load the sample company when you are ready to connect company content."
              : "Individual mode enabled. Company setup is tucked away and only personal content is shown.",
            nextMode === "company" ? "warning" : "success"
          );
        }
        return;
      case "set-wallpaper-fit":
        if (button.dataset.value) {
          await this.service.setPreferences({
            wallpaper: {
              ...this.state.personal.preferences.wallpaper,
              fit: button.dataset.value as typeof this.state.personal.preferences.wallpaper.fit
            }
          });
          this.setStatus("Wallpaper fit updated.", "success");
        }
        return;
      case "set-card-shape":
        if (button.dataset.value) {
          await this.service.setPreferences({ cardShape: button.dataset.value as typeof this.state.personal.preferences.cardShape });
          this.setStatus(
            button.dataset.value === "off"
              ? "Thumbnail emphasis set to Off. Bookmark cards are now text-first with no image band."
              : button.dataset.value === "compact"
                ? "Thumbnail emphasis set to Compact. Thumbnails stay visible but take up less vertical space."
                : button.dataset.value === "rich"
                  ? "Thumbnail emphasis set to Rich. Preview imagery now carries more visual weight."
                  : "Thumbnail emphasis set to Balanced. Bookmark cards keep a clean visual rhythm without growing too tall.",
            "success"
          );
        }
        return;
      case "set-card-size":
        if (button.dataset.value) {
          await this.service.setPreferences({ cardSize: button.dataset.value as typeof this.state.personal.preferences.cardSize });
          this.setStatus(
            button.dataset.value === "compact"
              ? "Card size set to Compact. More bookmarks will fit across the page."
              : button.dataset.value === "large"
                ? "Card size set to Large. Bookmarks now have more room for imagery and copy."
                : "Card size set to Normal. DeckDuck is using the balanced default layout.",
            "success"
          );
        }
        return;
      case "set-smart-sort":
        if (button.dataset.value) {
          await this.service.setPreferences({ smartSort: button.dataset.value as typeof this.state.personal.preferences.smartSort });
          this.setStatus(
            button.dataset.value === "recent"
              ? "Sort mode set to Recently used. Cards can rise based on use."
              : "Sort mode set to Manual. Your ordering remains in control.",
            "success"
          );
        }
        return;
      case "set-recent-strip-style":
        if (button.dataset.value) {
          const style = button.dataset.value as typeof this.state.personal.preferences.recentStripStyle;
          await this.service.setPreferences({
            recentStripStyle: style,
            recentSectionEnabled: style !== "hidden"
          });
          this.setStatus(
            style === "slim"
              ? "Recent strip set to Slim. Recent items stay visible with less vertical weight."
              : style === "hidden"
                ? "Recent strip hidden. The top of the page is now cleaner and more compact."
                : "Recent strip set to Full. Recent items use the richer visual layout again.",
            "success"
          );
        }
        return;
      case "set-density":
        if (button.dataset.value) {
          await this.service.setPreferences({ density: button.dataset.value as typeof this.state.personal.preferences.density });
          this.setStatus(
            button.dataset.value === "comfortable"
              ? "Density set to Comfortable. Spacing has been opened up across the layout."
              : button.dataset.value === "compact"
                ? "Density set to Compact. Spacing is tighter so more content fits at once."
                : "Density set to Cozy. Spacing stays tidy without feeling cramped.",
            "success"
          );
        }
        return;
      case "set-max-cards-per-row":
        if (button.dataset.value) {
          await this.service.setPreferences({ maxCardsPerRow: button.dataset.value as typeof this.state.personal.preferences.maxCardsPerRow });
          this.setStatus(
            button.dataset.value === "auto"
              ? "Cards per row set to Auto. DeckDuck will adapt the grid naturally to the available width."
              : `Cards per row capped at ${button.dataset.value}. Wide screens will stop stretching beyond that layout.`,
            "success"
          );
        }
        return;
      case "set-default-search-engine":
        if (button.dataset.value && isSearchEngineId(button.dataset.value)) {
          const nextDefault = button.dataset.value;
          const nextEnabled = SEARCH_ENGINE_OPTIONS.filter((engineId) =>
            this.state.personal.preferences.enabledSearchEngines.includes(engineId) || engineId === nextDefault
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
          const nextEnabled = SEARCH_ENGINE_OPTIONS.filter((candidate) =>
            currentlyEnabled
              ? candidate !== engineId && prefs.enabledSearchEngines.includes(candidate)
              : prefs.enabledSearchEngines.includes(candidate) || candidate === engineId
          );
          const nextDefault = nextEnabled.length
            ? nextEnabled.includes(prefs.defaultSearchEngine)
              ? prefs.defaultSearchEngine
              : nextEnabled[0]
            : prefs.defaultSearchEngine;

          await this.service.setPreferences({
            enabledSearchEngines: nextEnabled,
            defaultSearchEngine: nextDefault
          });
          this.setStatus(
            currentlyEnabled
              ? `${getSearchEngineDefinition(engineId).title} removed from the top search launcher.`
              : `${getSearchEngineDefinition(engineId).title} added to the top search launcher.`,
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
          replaceHtml(this.dialog!, renderConfirmDialog({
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
        replaceHtml(this.dialog!, renderConfirmDialog({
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
        this.pendingProtectedAction = undefined;
        this.dialog?.close();
        return;
    }
  }

  private async handleChange(event: Event): Promise<void> {
    const target = event.target as HTMLInputElement | HTMLSelectElement | null;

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
        const checkbox = target as HTMLInputElement;
        await this.service.setPreferences({ showNotes: checkbox.checked });
        break;
      }
      case "show-urls": {
        const checkbox = target as HTMLInputElement;
        await this.service.setPreferences({ showUrls: checkbox.checked });
        break;
      }
      case "recent-section": {
        const checkbox = target as HTMLInputElement;
        await this.service.setPreferences({
          recentSectionEnabled: checkbox.checked,
          recentStripStyle: checkbox.checked ? "full" : "hidden"
        });
        break;
      }
      case "palette-tips": {
        const checkbox = target as HTMLInputElement;
        await this.service.setPreferences({ commandPaletteTips: checkbox.checked });
        break;
      }
      case "focus-mode": {
        const checkbox = target as HTMLInputElement;
        await this.service.setPreferences({ focusMode: checkbox.checked });
        break;
        break;
      }
    }
  }

  private async handleInput(event: Event): Promise<void> {
    const target = event.target as HTMLInputElement | null;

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

  private async handleSubmit(event: Event): Promise<void> {
    const target = event.target as HTMLFormElement | null;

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

      if (
        mode === "change" &&
        !(await verifyPasscode(currentPasscode, this.state.personal.security.companyModeLock.passcodeHash))
      ) {
        this.setStatus("The current company passcode did not match.", "danger");
        return;
      }

      const passcodeHash = await hashPasscode(passcode);
      await this.service.setCompanyModeLock(passcodeHash, hint || undefined);
      this.dialog?.close();
      this.setStatus(
        mode === "enable"
          ? "Company mode lock turned on for this browser."
          : "Company mode passcode updated.",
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
      this.pendingProtectedAction = undefined;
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
        targetGroupId === "__new__" ? undefined : targetGroupId,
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
        clientId
          ? "OneDrive app override saved. This browser will use your custom Microsoft app registration for sync."
          : hasBuiltInOneDriveClientId()
            ? "OneDrive app override cleared. DeckDuck will use its built-in Microsoft sign-in."
            : "OneDrive override cleared. This build still needs a bundled DeckDuck Microsoft sign-in before standard sign-in can work.",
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
      let allowedOrigins: string[] = [];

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

  private async handleManagedRefresh(): Promise<void> {
    if (!isCompanyMode(this.state)) {
      this.setStatus("Switch to Company mode before connecting an organization source.", "info");
      return;
    }

    const policyManaged = isPolicyManaged(this.state);
    const effectiveManagedSettings = getEffectiveManagedSettings(this.state);

    if (!effectiveManagedSettings.endpointUrl) {
      this.setStatus(
        policyManaged
          ? "This organization config is delivered directly by policy, so there is nothing to refresh here."
          : this.state.managed.payload
            ? "The bundled sample company is loaded locally. Save a real organization URL if you want refresh support."
            : "Add your organization's setup URL first.",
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
        const warningSuffix = result.warnings.length
          ? ` ${result.warnings.length} warning${result.warnings.length === 1 ? "" : "s"} skipped invalid items.`
          : "";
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

  private showGroupDialog(group?: GroupRecord): void {
    if (!this.dialog) {
      return;
    }

    this.setDialogVariant();
    this.dialog.dataset.groupId = group?.id || "";
    replaceHtml(this.dialog, renderGroupEditorDialog({
      mode: group ? "edit" : "create",
      group,
      initial: group
        ? undefined
        : {
            accentColor: this.state.personal.preferences.accentColor
          }
    }));
    this.dialog.showModal();
  }

  private async copyText(value: string): Promise<void> {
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

  private async fileToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Unable to read file."));
      reader.onload = () => resolve(String(reader.result || ""));
      reader.readAsDataURL(file);
    });
  }
}

const app = new DeckDuckOptionsApp();
void app.init();
