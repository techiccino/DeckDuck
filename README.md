# DeckDuck

DeckDuck is a premium, local-first Manifest V3 new-tab extension for Chrome and Microsoft Edge. It replaces the default new tab page with large bookmark cards, fast top-group switching, a command palette, browser bookmark import, backup import/export, and optional managed company content from either a configured internal HTTPS JSON endpoint or browser-managed enterprise policy.

## What It Does

- Replaces the default new tab page with a polished launchpad
- Stores personal data locally in `chrome.storage.local`
- Supports personal groups, bookmarks, notes, ordering, and preferences
- Supports browser bookmark import into a DeckDuck group
- Supports backup export and restore as JSON
- Supports optional preview manual personal sync to OneDrive for personal groups, cards, and preferences
- Supports explicit user-triggered preview fetch from a bookmark URL to fill missing title, note, and thumbnail
- Supports manual remote thumbnail URLs by importing the image once and storing it locally on save
- Supports a combined local-and-web top search bar with enabled search engines plus command-palette web search actions
- Supports optional managed content separated from personal content
- Supports `Individual` and `Company` workspace modes, with optional company branding from managed JSON
- Keeps the default install path personal-first, with company setup hidden until `Company` mode is selected
- Supports browser-managed company rollout through `chrome.storage.managed` for force-installed enterprise deployments
- Includes live settings previews for card size and layout density so users can see the impact before leaving Settings
- Includes a first-run tutorial plus a `Getting started` section in Settings for teaching the board workflow
- Supports an optional local company-mode passcode lock for pilot rollouts when browser policy is not managing the install
- Avoids analytics, telemetry, tracking pixels, and third-party scripts

## Install In Chrome

1. Run `npm install`.
2. Run `npm run build`.
3. Open `chrome://extensions`.
4. Turn on Developer mode.
5. Click `Load unpacked`.
6. Select the `dist` folder.
7. Optional: run `npm run package:beta` for the private-beta package, `npm run package:release` for store zips, or `npm run package:artifacts` for both.

## Install In Microsoft Edge

1. Run `npm install`.
2. Run `npm run build`.
3. Open `edge://extensions`.
4. Turn on Developer mode.
5. Click `Load unpacked`.
6. Select the `dist` folder.
7. Optional: run `npm run package:beta` for the private-beta package, `npm run package:release` for store zips, or `npm run package:artifacts` for both.

## Package And Test

1. Run the extension unpacked first to confirm the new-tab override works.
2. Verify bookmark CRUD, drag-and-drop, search, command palette, and options page flows.
3. Verify the top search bar filters local cards instantly, offers the top deck match, and launches the chosen web engine only on explicit submit/click.
4. Check keyboard flows including `Ctrl/Cmd + K`, `/`, `n`, `g`, `e` on a focused personal card, `Ctrl/Cmd + Enter` on a focused card, and `Escape` for card menus or active search.
5. Check narrow widths and busy wallpapers so cards, groups, recents, and settings remain readable without scrollbars or clipped controls.
6. Test import/export with a throwaway backup file before using real data.
7. If managed content is enabled manually, confirm the endpoint is an approved internal HTTPS origin and that the extension still works when the fetch fails.
8. If Company mode is used, confirm the managed branding behaves well when accent, wallpaper, or logo overrides are missing.
9. If personal sync preview is enabled, use `Connect OneDrive` to sign in with Microsoft, then test `Sync now`, `Pull latest`, `Push local`, and conflict prompts before relying on it with real data.
10. If enterprise policy is used, confirm the managed browser policy is visible in `chrome://policy` or `edge://policy`.
11. For packaging, use the built `dist` directory as the unpacked extension payload or run:
    - `npm run package:beta` for the file-based private-beta package with a stable OneDrive test ID
    - `npm run package:release` for Chrome and Edge store zips
    - `npm run package:artifacts` for both

For a fuller QA and packaging path, use [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md).

## Data And Network

Personal data is stored locally in browser extension storage. Managed company content is optional and can come either from a configured HTTPS endpoint or from browser-managed policy. The extension does not send analytics or telemetry.

Allowed outbound activity is limited to:

1. Opening user-clicked websites, including bookmark launches, top-search engine launches, palette search actions, banner links, and explicit exact-URL actions.
2. Fetching the exact configured managed JSON endpoint when Company mode is enabled and a saved or policy-managed endpoint is present.
3. Requesting managed logo, wallpaper, and card thumbnail media from the same approved origin as the managed JSON payload.
4. Explicit user-triggered preview fetches for a bookmark URL, its discovered preview image, or a manually entered remote thumbnail URL, with host access requested at action time and the image then stored locally.
5. Explicit user-triggered Microsoft sign-in and Microsoft Graph calls when Personal sync is enabled and the user runs a OneDrive sync action.
6. Browser-native favicon lookup.

The manifest includes broad optional host permissions for preview fetch, but DeckDuck only requests access for a specific origin when the user clicks `Fetch preview from URL` or uses the clipboard quick-add path that needs it.

For the complete outbound-call matrix, use [docs/NETWORK_BEHAVIOR.md](docs/NETWORK_BEHAVIOR.md).

## Company Rollout

DeckDuck's recommended enterprise model is:

1. Keep personal bookmarks local and editable.
2. Use one of two company delivery paths:
   policy-managed config for org-wide rollout through browser policy
   HTTPS managed endpoint for pilot rollouts or dynamic delivery
3. Use `Company` mode for branding, managed tabs, and optional layout overrides.
4. If per-user app sets are needed later, make the backend user-aware while returning the same managed JSON shape.

The recommended path is to keep the extension simple and let company delivery happen outside the user's personal workspace. That means:

- org-wide rollout through browser policy when the company manages devices
- pilot rollout through a managed HTTPS endpoint when policy is not available yet
- optional per-user app sets later through the same endpoint, made user-aware behind company identity such as Microsoft Entra ID
- no direct directory or Active Directory integration inside the extension client

The intended user flow is:

- store install starts in `Individual` mode
- the first new tab teaches the basics of groups, cards, imports, and company mode
- personal users never need to see company-source setup or endpoint controls
- company rollout users switch to `Company` mode only when they have an approved setup URL or managed rollout
- once connected, managed groups and branding appear without replacing personal data

Manual company endpoints must use HTTPS and either:

- live on an internal/private host such as `.local`, single-label intranet names, or RFC1918 IP space
- match an explicit approved-origin allowlist saved in DeckDuck or supplied by browser policy

For the fastest preview, switch to `Company` mode and click `Load sample company` in Settings.

Start with:

- [samples/managed-config.json](samples/managed-config.json) for the HTTPS endpoint shape
- [samples/company-policy.json](samples/company-policy.json) for the browser-managed policy shape
- [docs/POLICY_TESTING.md](docs/POLICY_TESTING.md) for testing steps

## Project Layout

- `manifest.json`: MV3 manifest and new-tab override
- `newtab.html`: main launchpad UI
- `options.html`: settings and backup page
- `src/background/index.ts`: install/bootstrap worker source
- `src/shared/`: storage, defaults, managed config, export/import, search, and state services
- `src/newtab/`: new-tab rendering and interaction logic
- `options.html`: settings page shell
- `styles/`: shared UI styling
- `samples/managed-config.json`: sample internal managed configuration
- `samples/company-policy.json`: sample browser-managed company policy payload
- `managed-storage-schema.json`: managed storage schema for enterprise rollout
- `docs/ARCHITECTURE.md`: module and data-flow notes
- `docs/NETWORK_BEHAVIOR.md`: explicit outbound call matrix
- `docs/POLICY_TESTING.md`: local preview and enterprise policy test steps
- `docs/PRODUCTION_ROLLOUT.md`: final store and Microsoft app registration steps outside the repo
- `docs/RELEASE_CHECKLIST.md`: QA and store packaging checklist
- `SECURITY.md`: network and security posture
- `CHANGELOG.md`: release history

## Personal Sync

DeckDuck now includes an optional `Personal sync` settings section for OneDrive preview:

- off by default
- manual only
- personal data only
- no background sync
- no company-content crossover

The current implementation syncs a single personal DeckDuck snapshot through the user's private OneDrive app folder. This preview covers personal groups, cards, notes, ordering, wallpaper, onboarding state, and personal preferences.

It does not sync:

- managed/company content
- browser-policy state
- recent usage history
- company lock state
- device-local UI state such as the last active group

The intended end-user flow is a simple `Connect OneDrive` button. DeckDuck now ships with a built-in Microsoft app ID for its OneDrive personal-sync preview, while advanced override remains a hidden dev-only path. Google Drive and enterprise roaming remain future providers behind the same abstraction.

Before public store release, add the final Chrome Web Store and Edge Add-ons redirect URIs to the DeckDuck Microsoft app registration so store-installed builds can complete sign-in with the production extension IDs.

## More Reading

- [Architecture](docs/ARCHITECTURE.md)
- [Company Rollout](docs/COMPANY_ROLLOUT.md)
- [Network Behavior](docs/NETWORK_BEHAVIOR.md)
- [Policy Testing](docs/POLICY_TESTING.md)
- [Production Rollout](docs/PRODUCTION_ROLLOUT.md)
- [Release Checklist](docs/RELEASE_CHECKLIST.md)
- [Release Notes 1.0.0](docs/RELEASE_NOTES_1.0.0.md)
- [Store Listing Draft](docs/STORE_LISTING_DRAFT.md)
- [Security](SECURITY.md)
- [Changelog](CHANGELOG.md)
