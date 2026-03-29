import { buildBackupPayload, mergeImportedState, parseBackupPayload } from "./core/import-export.js";
import {
  fetchManagedConfig,
  hasManagedOriginPermission,
  requestManagedOriginPermission,
  shouldRefreshManagedCache,
  validateManagedEndpoint
} from "./core/managed.js";
import { loadState, resetState, saveState, subscribeState, updateState } from "./core/storage.js";
import { describeSyncProviders } from "./core/sync-providers.js";
import { WALLPAPER_PRESETS } from "./core/defaults.js";
import {
  applyRootAppearance,
  compressImageFile,
  debounce,
  downloadJson,
  formatRelativeTime,
  uid
} from "./core/utils.js";

const dom = {
  themeModeField: document.querySelector("#themeModeField"),
  cardSizeField: document.querySelector("#cardSizeField"),
  densityField: document.querySelector("#densityField"),
  showNotesField: document.querySelector("#showNotesField"),
  showUrlsField: document.querySelector("#showUrlsField"),
  showPaletteTipsField: document.querySelector("#showPaletteTipsField"),
  wallpaperKindField: document.querySelector("#wallpaperKindField"),
  wallpaperPresetField: document.querySelector("#wallpaperPresetField"),
  wallpaperFitField: document.querySelector("#wallpaperFitField"),
  wallpaperBlurField: document.querySelector("#wallpaperBlurField"),
  wallpaperOverlayField: document.querySelector("#wallpaperOverlayField"),
  wallpaperDimnessField: document.querySelector("#wallpaperDimnessField"),
  uploadWallpaperButton: document.querySelector("#uploadWallpaperButton"),
  clearWallpaperButton: document.querySelector("#clearWallpaperButton"),
  wallpaperPreview: document.querySelector("#wallpaperPreview"),
  wallpaperUploadInput: document.querySelector("#wallpaperUploadInput"),
  groupManagerList: document.querySelector("#groupManagerList"),
  addSettingsGroupButton: document.querySelector("#addSettingsGroupButton"),
  managedEnabledField: document.querySelector("#managedEnabledField"),
  managedEndpointField: document.querySelector("#managedEndpointField"),
  managedRefreshField: document.querySelector("#managedRefreshField"),
  managedTtlField: document.querySelector("#managedTtlField"),
  requestManagedPermissionButton: document.querySelector("#requestManagedPermissionButton"),
  refreshManagedSettingsButton: document.querySelector("#refreshManagedSettingsButton"),
  managedStatusBox: document.querySelector("#managedStatusBox"),
  storageSummary: document.querySelector("#storageSummary"),
  providerList: document.querySelector("#providerList"),
  openNewTabButton: document.querySelector("#openNewTabButton"),
  exportBackupButton: document.querySelector("#exportBackupButton"),
  exportBackupButtonSecondary: document.querySelector("#exportBackupButtonSecondary"),
  importBackupButton: document.querySelector("#importBackupButton"),
  resetDefaultsButton: document.querySelector("#resetDefaultsButton"),
  importBackupDialog: document.querySelector("#importBackupDialog"),
  importBackupForm: document.querySelector("#importBackupForm"),
  backupImportModeField: document.querySelector("#backupImportModeField"),
  backupFileField: document.querySelector("#backupFileField"),
  optionsConfirmDialog: document.querySelector("#optionsConfirmDialog"),
  optionsConfirmForm: document.querySelector("#optionsConfirmForm"),
  optionsConfirmTitle: document.querySelector("#optionsConfirmTitle"),
  optionsConfirmDescription: document.querySelector("#optionsConfirmDescription"),
  optionsConfirmAcceptButton: document.querySelector("#optionsConfirmAcceptButton")
};

let state = null;
let unsubscribe = null;
let toastStack = null;
let confirmResolver = null;
let managedPermissionGranted = false;

function encodeHtml(value) {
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
  toast.innerHTML = `<strong>${encodeHtml(title)}</strong><span>${encodeHtml(message)}</span>`;
  stack.append(toast);
  window.setTimeout(() => toast.remove(), 3600);
}

function getPersonalGroups() {
  return state.groups ?? [];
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

async function persist(nextStateOrUpdater) {
  state =
    typeof nextStateOrUpdater === "function"
      ? await updateState(nextStateOrUpdater)
      : await saveState(nextStateOrUpdater);
  await refreshManagedPermissionStatus();
  render();
}

function renderWallpaperPreview() {
  const wallpaper = state.preferences.wallpaper;
  if (wallpaper.kind === "image" && wallpaper.imageDataUrl) {
    dom.wallpaperPreview.innerHTML = `<img src="${wallpaper.imageDataUrl}" alt="">`;
  } else {
    const preset = WALLPAPER_PRESETS.find((item) => item.id === wallpaper.preset) ?? WALLPAPER_PRESETS[0];
    dom.wallpaperPreview.innerHTML = `<div style="width:100%; height:100%; background:${preset.value};"></div>`;
  }
}

function renderGroupManager() {
  dom.groupManagerList.innerHTML = getPersonalGroups()
    .map(
      (group, index) => `
        <section class="group-manager-item">
          <div class="group-manager-item-head">
            <strong>${encodeHtml(group.title)}</strong>
            <span class="status-badge">${group.pinned ? "Pinned" : "Group"}</span>
          </div>
          <label class="field">
            <span>Name</span>
            <input type="text" value="${encodeHtml(group.title)}" data-group-input="${group.id}">
          </label>
          <div class="group-manager-controls">
            <label class="checkbox-field">
              <input type="checkbox" data-group-pin="${group.id}" ${group.pinned ? "checked" : ""}>
              <span>Pin</span>
            </label>
            <button class="ghost-button" type="button" data-group-move="up" data-group-id="${group.id}" ${index === 0 ? "disabled" : ""}>Up</button>
            <button class="ghost-button" type="button" data-group-move="down" data-group-id="${group.id}" ${index === getPersonalGroups().length - 1 ? "disabled" : ""}>Down</button>
            <button class="danger-button" type="button" data-group-delete="${group.id}">Delete</button>
          </div>
        </section>
      `
    )
    .join("");
}

function renderProviderList() {
  dom.providerList.innerHTML = describeSyncProviders()
    .map(
      (provider) => `
        <section class="provider-item">
          <div class="provider-item-head">
            <strong>${encodeHtml(provider.title)}</strong>
            <span class="status-badge">${encodeHtml(provider.status)}</span>
          </div>
          <p>${encodeHtml(provider.notes)}</p>
        </section>
      `
    )
    .join("");
}

function renderManagedStatus() {
  const cache = state.managed.cache;
  const endpoint = state.preferences.managed.endpoint;
  const statusLines = [
    `Enabled: ${state.preferences.managed.enabled ? "yes" : "no"}`,
    `Permission: ${managedPermissionGranted ? "granted" : "not granted"}`,
    `Status: ${cache.status}`,
    `Endpoint: ${endpoint || "not configured"}`
  ];

  if (cache.fetchedAt) {
    statusLines.push(`Last fetch: ${formatRelativeTime(cache.fetchedAt)}`);
  }

  if (cache.error) {
    statusLines.push(`Error: ${cache.error}`);
  }

  dom.managedStatusBox.innerHTML = statusLines.map((line) => `<p>${encodeHtml(line)}</p>`).join("");
}

function renderStorageSummary() {
  const lines = [
    `Personal groups: ${getPersonalGroups().length}`,
    `Personal cards: ${state.cards.length}`,
    `Managed cached groups: ${state.managed.cache.groups.length}`,
    `Managed cached cards: ${state.managed.cache.cards.length}`,
    `Backups exported: ${state.meta.exportCount}`
  ];
  dom.storageSummary.innerHTML = lines.map((line) => `<p>${encodeHtml(line)}</p>`).join("");
}

function syncControlValues() {
  const prefs = state.preferences;
  dom.themeModeField.value = prefs.themeMode;
  dom.cardSizeField.value = prefs.cardSize;
  dom.densityField.value = prefs.density;
  dom.showNotesField.checked = prefs.showNotes;
  dom.showUrlsField.checked = prefs.showUrls;
  dom.showPaletteTipsField.checked = prefs.showPaletteTips;
  dom.wallpaperKindField.value = prefs.wallpaper.kind;
  dom.wallpaperPresetField.value = prefs.wallpaper.preset;
  dom.wallpaperFitField.value = prefs.wallpaper.fit;
  dom.wallpaperBlurField.value = String(prefs.wallpaper.blur);
  dom.wallpaperOverlayField.value = String(prefs.wallpaper.overlay);
  dom.wallpaperDimnessField.value = String(prefs.wallpaper.dimness);
  dom.managedEnabledField.checked = prefs.managed.enabled;
  dom.managedEndpointField.value = prefs.managed.endpoint;
  dom.managedRefreshField.checked = prefs.managed.refreshOnStartup;
  dom.managedTtlField.value = String(prefs.managed.cacheTtlMinutes);
}

function render() {
  applyRootAppearance(state.preferences);
  syncControlValues();
  renderWallpaperPreview();
  renderGroupManager();
  renderProviderList();
  renderManagedStatus();
  renderStorageSummary();
}

async function refreshManagedPermissionStatus() {
  const endpoint = state.preferences.managed.endpoint;
  if (!endpoint) {
    managedPermissionGranted = false;
    return;
  }

  try {
    managedPermissionGranted = await hasManagedOriginPermission(endpoint);
  } catch {
    managedPermissionGranted = false;
  }
}

function showConfirm({ title, description, confirmLabel = "Continue", destructive = false }) {
  dom.optionsConfirmTitle.textContent = title;
  dom.optionsConfirmDescription.textContent = description;
  dom.optionsConfirmAcceptButton.textContent = confirmLabel;
  dom.optionsConfirmAcceptButton.className = destructive ? "danger-button" : "primary-button";
  dom.optionsConfirmDialog.showModal();
  return new Promise((resolve) => {
    confirmResolver = resolve;
  });
}

async function exportBackup() {
  downloadJson(`deckduck-backup-${new Date().toISOString().slice(0, 10)}.json`, buildBackupPayload(state));
  await persist((draft) => {
    draft.meta.exportCount += 1;
    draft.meta.lastBackupAt = new Date().toISOString();
  });
  showToast("Backup exported", "Your DeckDuck JSON backup has been downloaded.");
}

async function refreshManagedNow(force = true) {
  const settings = state.preferences.managed;
  if (!settings.enabled || !settings.endpoint) {
    showToast("Managed content is disabled", "Set an endpoint and enable managed content first.");
    return;
  }

  if (!managedPermissionGranted) {
    showToast("Permission required", "Grant exact-origin access before refreshing managed content.");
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
    showToast("Managed content refreshed", "The cached internal JSON feed is up to date.");
  } catch (error) {
    await persist((draft) => {
      draft.managed.cache.status = "error";
      draft.managed.cache.error = error.message;
    });
    showToast("Managed refresh failed", error.message);
  }
}

async function addGroupFromSettings() {
  const id = uid("grp");
  await persist((draft) => {
    draft.groups.push({
      id,
      title: "New Group",
      order: draft.groups.length,
      pinned: false,
      source: "personal",
      locked: false,
      workspaceId: "workspace-personal",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
  });
  showToast("Group added", "Rename it from the settings list.");
}

async function deleteGroupFromSettings(groupId) {
  const group = getPersonalGroups().find((item) => item.id === groupId);
  if (!group) {
    return;
  }

  const confirmed = await showConfirm({
    title: "Delete group?",
    description: getPersonalGroups().length > 1
      ? `Cards from ${group.title} will move into another personal group.`
      : `A replacement Inbox group will be created so cards are not lost.`,
    confirmLabel: "Delete group",
    destructive: true
  });

  if (!confirmed) {
    return;
  }

  await persist((draft) => {
    if (draft.groups.length === 1) {
      draft.groups.push({
        id: uid("grp"),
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

    const moveToGroupId = draft.groups.find((item) => item.id !== groupId)?.id;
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

  showToast("Group deleted", group.title);
}

async function moveGroup(groupId, direction) {
  await persist((draft) => {
    const groups = [...draft.groups];
    const index = groups.findIndex((group) => group.id === groupId);
    if (index < 0) {
      return draft;
    }
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= groups.length) {
      return draft;
    }
    const [item] = groups.splice(index, 1);
    groups.splice(targetIndex, 0, item);
    draft.groups = groups.map((group, nextIndex) => ({
      ...group,
      order: nextIndex,
      updatedAt: new Date().toISOString()
    }));
  });
}

async function importBackupFile() {
  const file = dom.backupFileField.files?.[0];
  if (!file) {
    throw new Error("Choose a JSON backup file first.");
  }

  const text = await file.text();
  const imported = parseBackupPayload(text);
  const nextState =
    dom.backupImportModeField.value === "merge"
      ? mergeImportedState(state, imported)
      : {
          ...imported,
          managed: {
            ...imported.managed,
            cache: state.managed.cache
          }
        };

  await persist(nextState);
  dom.importBackupDialog.close();
  showToast("Backup imported", dom.backupImportModeField.value === "merge" ? "Data was merged into the current deck." : "Current personal data was replaced.");
}

async function bindEvents() {
  const persistAppearance = async () => {
    await persist((draft) => {
      draft.preferences.themeMode = dom.themeModeField.value;
      draft.preferences.cardSize = dom.cardSizeField.value;
      draft.preferences.density = dom.densityField.value;
      draft.preferences.showNotes = dom.showNotesField.checked;
      draft.preferences.showUrls = dom.showUrlsField.checked;
      draft.preferences.showPaletteTips = dom.showPaletteTipsField.checked;
      draft.preferences.wallpaper.kind = dom.wallpaperKindField.value;
      draft.preferences.wallpaper.preset = dom.wallpaperPresetField.value;
      draft.preferences.wallpaper.fit = dom.wallpaperFitField.value;
      draft.preferences.wallpaper.blur = Number(dom.wallpaperBlurField.value);
      draft.preferences.wallpaper.overlay = Number(dom.wallpaperOverlayField.value);
      draft.preferences.wallpaper.dimness = Number(dom.wallpaperDimnessField.value);
    });
  };

  const persistManagedSettings = debounce(async () => {
    try {
      const endpoint = dom.managedEndpointField.value.trim();
      if (endpoint) {
        validateManagedEndpoint(endpoint);
      }
      await persist((draft) => {
        draft.preferences.managed.enabled = dom.managedEnabledField.checked;
        draft.preferences.managed.endpoint = endpoint;
        draft.preferences.managed.refreshOnStartup = dom.managedRefreshField.checked;
        draft.preferences.managed.cacheTtlMinutes = Number(dom.managedTtlField.value);
      });
    } catch (error) {
      showToast("Managed endpoint error", error.message);
    }
  }, 120);

  [
    dom.themeModeField,
    dom.cardSizeField,
    dom.densityField,
    dom.showNotesField,
    dom.showUrlsField,
    dom.showPaletteTipsField,
    dom.wallpaperKindField,
    dom.wallpaperPresetField,
    dom.wallpaperFitField,
    dom.wallpaperBlurField,
    dom.wallpaperOverlayField,
    dom.wallpaperDimnessField
  ].forEach((input) => {
    input.addEventListener("change", persistAppearance);
    input.addEventListener("input", input.type === "range" ? persistAppearance : () => {});
  });

  [
    dom.managedEnabledField,
    dom.managedEndpointField,
    dom.managedRefreshField,
    dom.managedTtlField
  ].forEach((input) => {
    input.addEventListener("change", persistManagedSettings);
    input.addEventListener("input", persistManagedSettings);
  });

  dom.uploadWallpaperButton.addEventListener("click", () => dom.wallpaperUploadInput.click());
  dom.wallpaperUploadInput.addEventListener("change", async () => {
    const file = dom.wallpaperUploadInput.files?.[0];
    if (!file) {
      return;
    }
    const dataUrl = await compressImageFile(file, {
      maxWidth: 1920,
      maxHeight: 1080,
      quality: 0.84,
      mimeType: "image/webp"
    });
    await persist((draft) => {
      draft.preferences.wallpaper.kind = "image";
      draft.preferences.wallpaper.imageDataUrl = dataUrl;
    });
    dom.wallpaperUploadInput.value = "";
    showToast("Wallpaper updated", "The uploaded image is stored locally.");
  });

  dom.clearWallpaperButton.addEventListener("click", async () => {
    await persist((draft) => {
      draft.preferences.wallpaper.kind = "gradient";
      draft.preferences.wallpaper.imageDataUrl = "";
    });
  });

  dom.addSettingsGroupButton.addEventListener("click", () => addGroupFromSettings());
  dom.groupManagerList.addEventListener("change", async (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }
    if (target instanceof HTMLInputElement && target.dataset.groupInput) {
      const groupId = target.dataset.groupInput;
      await persist((draft) => {
        draft.groups = draft.groups.map((group) =>
          group.id === groupId
            ? {
                ...group,
                title: target.value.trim() || "Untitled Group",
                updatedAt: new Date().toISOString()
              }
            : group
        );
      });
    }
    if (target instanceof HTMLInputElement && target.dataset.groupPin) {
      const groupId = target.dataset.groupPin;
      await persist((draft) => {
        draft.groups = draft.groups.map((group) =>
          group.id === groupId
            ? {
                ...group,
                pinned: target.checked,
                updatedAt: new Date().toISOString()
              }
            : group
        );
      });
    }
  });

  dom.groupManagerList.addEventListener("click", async (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }
    const moveButton = target.closest("[data-group-move]");
    if (moveButton instanceof HTMLElement) {
      await moveGroup(moveButton.dataset.groupId, moveButton.dataset.groupMove);
      return;
    }
    const deleteButton = target.closest("[data-group-delete]");
    if (deleteButton instanceof HTMLElement) {
      await deleteGroupFromSettings(deleteButton.dataset.groupDelete);
    }
  });

  dom.requestManagedPermissionButton.addEventListener("click", async () => {
    try {
      const endpoint = dom.managedEndpointField.value.trim();
      validateManagedEndpoint(endpoint);
      const granted = await requestManagedOriginPermission(endpoint);
      await refreshManagedPermissionStatus();
      renderManagedStatus();
      showToast(granted ? "Permission granted" : "Permission not granted", endpoint);
    } catch (error) {
      showToast("Could not request permission", error.message);
    }
  });

  dom.refreshManagedSettingsButton.addEventListener("click", () => refreshManagedNow(true));
  dom.openNewTabButton.addEventListener("click", () => chrome.tabs.create({ url: chrome.runtime.getURL("newtab.html") }));
  dom.exportBackupButton.addEventListener("click", () => exportBackup());
  dom.exportBackupButtonSecondary.addEventListener("click", () => exportBackup());
  dom.importBackupButton.addEventListener("click", () => dom.importBackupDialog.showModal());

  dom.importBackupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await importBackupFile();
    } catch (error) {
      showToast("Import failed", error.message);
    }
  });

  dom.resetDefaultsButton.addEventListener("click", async () => {
    const confirmed = await showConfirm({
      title: "Reset DeckDuck?",
      description: "This restores default groups, cards, and preferences for personal data.",
      confirmLabel: "Reset",
      destructive: true
    });

    if (!confirmed) {
      return;
    }

    state = await resetState();
    await refreshManagedPermissionStatus();
    render();
    showToast("DeckDuck reset", "Defaults were restored.");
  });

  dom.optionsConfirmForm.addEventListener("close", () => {
    if (!confirmResolver) {
      return;
    }
    const accepted = dom.optionsConfirmDialog.returnValue === "confirm";
    const resolve = confirmResolver;
    confirmResolver = null;
    resolve(accepted);
  });
}

async function init() {
  dom.wallpaperPresetField.innerHTML = WALLPAPER_PRESETS.map(
    (preset) => `<option value="${preset.id}">${encodeHtml(preset.label)}</option>`
  ).join("");

  state = await loadState();
  await refreshManagedPermissionStatus();
  render();
  await bindEvents();

  if (state.preferences.managed.enabled && shouldRefreshManagedCache(state.managed.cache, state.preferences.managed)) {
    await refreshManagedNow(false);
  }

  unsubscribe = subscribeState(async (nextState) => {
    state = nextState;
    await refreshManagedPermissionStatus();
    render();
  });
}

window.addEventListener("pagehide", () => {
  unsubscribe?.();
});

init().catch((error) => {
  console.error(error);
  showToast("Settings failed to initialize", error.message);
});
