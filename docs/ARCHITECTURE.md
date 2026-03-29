# DeckDuck Architecture

DeckDuck uses a small MV3 codebase with a strict local-first boundary. The goal is to keep the core product fast and simple while leaving room for managed content and future sync providers without forcing cloud complexity into the main user path.

## Main Modules

- `src/background/index.ts`
  Seeds the local application state on install and startup.

- `src/shared/storage.ts`
  Normalizes reads and writes to `chrome.storage.local`, merges in optional `chrome.storage.managed` policy data, handles reset, and broadcasts state updates across pages.

- `src/shared/defaults.ts`
  Defines the seeded personal groups, sample cards, default preferences, and the initial workspace placeholders.

- `src/shared/state-service.ts`
  Owns CRUD, drag-and-drop ordering, recents, import/export, browser bookmark import, managed content refresh, and manual personal sync orchestration.

- `src/shared/managed-config.ts`
  Validates the configured managed endpoint and normalizes the optional managed JSON payload.

- `src/shared/personal-sync.ts`
  Serializes the personal-only sync snapshot, parses remote sync data, and hashes it for conflict detection without treating timestamps as changes.

- `src/shared/sync-provider.ts`
  Defines the provider contract for personal sync transports.

- `src/shared/onedrive-sync.ts`
  Implements the manual OneDrive auth and app-folder file operations used by the current `Personal sync` settings section.

- `src/newtab/main.ts`
  Drives the new-tab UI, group switching, search, command palette, onboarding, card launch flows, responsive recent-card trimming, and explicit URL preview fetching in the bookmark editor.

- `src/shared/preview-fetch.ts`
  Handles user-triggered page metadata fetches, requests per-origin host access, downloads preview images, and converts them into local data URLs.

- `options.html`
  Settings page shell for appearance, layout, personal sync, company mode, backup, managed configuration, and data management.

## Data Model

Personal data lives in one local state record in `chrome.storage.local`.

- `personal.groups`
- `personal.cards`
- `personal.preferences`
- `personal.onboarding`
- `personal.metadata`
- `recent.cardIds`
- `managed.settings`
- `managed.payload`
- `managed.policy`
- `sync`
- `workspace`

Personal content is editable. Managed content is read-only by design and stays clearly separated in the state model and the UI.

## Managed Content Flow

1. Company content can arrive either through browser policy or a user-saved HTTPS endpoint.
2. Policy-managed installs can force DeckDuck into `Company` mode and optionally provide inline managed config or an approved HTTPS endpoint.
3. Endpoint-managed installs require the user to switch to `Company` mode and save an approved HTTPS URL.
4. Manual endpoints must either live on an internal/private host or match an explicit approved-origin allowlist saved in settings.
5. When an endpoint is used, the app fetches it with `cache: "no-store"` and `Accept: application/json`.
6. The JSON is validated into managed groups, cards, banner content, optional company branding, and optional wallpaper/theme overrides.
7. Managed content is rendered separately from personal content.
8. If the fetch fails, the personal launchpad still works normally.

The managed endpoint can be global for the whole company or tailored per user. The recommended approach is to keep the response schema unchanged and let the server decide which managed groups and cards a given user should receive.

That keeps the client thin:

- DeckDuck handles rendering and local personal state.
- Browser policy can handle company-mode enforcement and static org-wide rollout.
- The managed endpoint handles dynamic company policy, branding, and optional per-user targeting.
- A future identity-aware backend can return user-specific app sets without changing the client data model.

## Preview Fetch Flow

1. The user enters a bookmark URL and clicks `Fetch preview from URL`.
2. DeckDuck requests host access for that origin at click time.
3. The page HTML is fetched once and parsed for title, description, and preview-image metadata.
4. If an image is found, it is fetched once, resized, and stored locally as a data URL.
5. Future renders use the stored local image, so DeckDuck does not keep re-requesting that remote image in the background.

## User Flow

1. `background.js` ensures a baseline state exists.
2. New-tab and options pages load state through the shared storage service.
3. The new-tab page renders the active group, recent items, and search results immediately.
4. User edits are committed locally and re-rendered from the normalized state.
5. Import/export and browser bookmark import modify only the personal state branch.
6. Personal sync, when enabled, serializes only the personal branch plus selected preferences and pushes or pulls that snapshot manually through the provider interface.

## Personal Sync Flow

1. The user opens `Settings -> Personal sync`.
2. They choose `OneDrive`, sign in explicitly, and only use the advanced client ID override when testing a build that does not yet include the bundled DeckDuck Microsoft app setup.
3. `state-service.ts` creates a `PersonalSyncSnapshot` that includes only personal groups, cards, onboarding, and sync-safe preferences.
4. `onedrive-sync.ts` signs in through `chrome.identity.launchWebAuthFlow`, stores the refresh token locally, and reads or writes the snapshot in the user's private OneDrive app folder.
5. `state-service.ts` compares the current local hash, the last synced hash, and the current remote hash to decide whether to push, pull, noop, or surface a conflict.
6. Conflicts are resolved explicitly by the user through `Keep local`, `Use cloud`, or `Save local copy as backup`.

This keeps sync opt-in, manual, and personal-only. Managed company content still uses its own separate delivery lane.

## Future Sync Providers

- Google Drive
- enterprise roaming profile sync
- team spaces

The provider abstraction now exists for future transports, but only OneDrive is implemented today. Additional providers should keep the same personal-only snapshot model and explicit conflict handling.

## Packaging Notes

The extension is intended to run unpacked in Chrome and Edge for development. A packaged build can be produced from the same source tree by zipping the contents of `dist` without changing the data model or the managed-content split.

For release review, use:

- [NETWORK_BEHAVIOR.md](NETWORK_BEHAVIOR.md)
- [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md)
