# DeckDuck Release Checklist

## Build

1. Run `npm install`.
2. Run `npm run typecheck`.
3. Run `npm run build`.
4. Confirm `dist/` contains `manifest.json`, `newtab.html`, `options.html`, scripts, styles, icons, and samples.
5. Run `npm run package:release` and confirm `artifacts/DeckDuck-chrome-store.zip` and `artifacts/DeckDuck-edge-store.zip` were regenerated from the latest build.

## Manual Product QA

1. Load `dist/` unpacked in Chrome.
2. Load `dist/` unpacked in Edge.
3. Open a fresh new tab and confirm DeckDuck replaces the default new-tab page.
4. Create, rename, reorder, pin, and delete personal groups.
5. Add, edit, duplicate, drag, move, and delete personal bookmarks.
6. Confirm managed cards stay read-only and clearly labeled in Company mode.
7. Test the top search bar for local filtering, top-match launching, default-engine submit, and alternate search engines.
8. Test quick search, `/`, `Ctrl/Cmd + K`, `n`, `g`, `e` on a focused personal card, `Ctrl/Cmd + Enter` on a focused card, and `Escape` to dismiss card menus or clear active search.
9. Test paste-to-quick-add and command-palette clipboard quick add.
10. Test the onboarding dialog and the Settings `Getting started` section.
11. Toggle thumbnail emphasis, card size, density, recent strip style, theme, and focus mode.
12. Test wallpaper upload, fit, blur, dimness, and overlay controls.

## Data QA

1. Export a backup and confirm the JSON looks correct.
2. Import that backup into a clean profile and confirm groups, cards, preferences, wallpaper, and onboarding state restore correctly.
3. Import browser bookmarks into a new group.
4. Confirm duplicate detection appears for repeated URLs.

## Personal Sync QA

1. In `Settings -> Personal sync`, confirm `Off` keeps the extension local-only.
2. Confirm the normal user flow shows `Connect OneDrive`, and only exposes the advanced override in builds where you intentionally allow it.
3. Sign in with Microsoft and confirm the account label appears.
4. Run `Sync now` for the first cloud upload.
5. Change local content and confirm `Push local` updates the OneDrive copy.
6. In another browser profile using the same OneDrive account, confirm `Pull latest` brings those changes down.
7. Force a conflict and confirm `Keep local`, `Use cloud`, and `Save local copy as backup` all behave as expected.
8. Confirm sync stays manual, with no background cloud traffic when the extension is idle.
9. Confirm the DeckDuck Microsoft app registration includes the final Chrome Web Store and Edge Add-ons redirect URIs before public submission.

## Managed Company QA

1. Load the bundled sample company config and confirm managed branding, groups, and cards appear without replacing personal content.
2. Test a manual managed endpoint on an internal/private HTTPS host.
3. Test a manual managed endpoint that uses `Approved origins`.
4. Confirm remote managed media stays on the same origin as the managed JSON.
5. Force a managed refresh failure and confirm the new-tab warning banner explains that personal bookmarks still work locally.
6. Confirm Settings shows the latest managed status, last fetch time, last error, and any warning counts from refresh.
7. If browser policy is available, verify `chrome.storage.managed` or `edge://policy` rollout using `managed-storage-schema.json`.

## Accessibility And UX

1. Confirm primary actions are reachable with keyboard only.
2. Confirm card menus close on outside click and `Escape`, and that `ArrowDown` from the menu toggle reaches the first menu action.
3. Confirm dialogs trap focus and close correctly.
4. Check light and dark themes.
5. Check common laptop widths plus a narrow window.
6. Check busy wallpapers and confirm text remains readable.

## Security Review

1. Review [NETWORK_BEHAVIOR.md](NETWORK_BEHAVIOR.md).
2. Confirm there is no analytics, telemetry, tracking pixel, or remote script path.
3. Confirm managed endpoint validation rejects non-HTTPS URLs.
4. Confirm manual managed endpoints require either an internal/private host or an approved origin allowlist.
5. Confirm preview fetch requires explicit user action and per-origin permission.
6. Confirm OneDrive sync requires explicit setup, explicit sign-in, and explicit manual actions.

## Packaging

1. Build the extension from a clean workspace.
2. Zip the contents of `dist/`, not the repo root directory.
3. Keep the zipped payload flat so `manifest.json` is at the archive root.
4. Capture store screenshots from the built extension, not from design mocks.
5. Prepare store metadata that matches the actual permissions and network behavior.

## Submission Assets

1. Extension icon set
2. New-tab screenshot with populated groups and cards in light theme
3. New-tab screenshot with search launchers visible
4. New-tab screenshot with focus mode or a richer wallpaper variant
5. Options page screenshots
6. Short privacy and network disclosure based on [SECURITY.md](../SECURITY.md) and [NETWORK_BEHAVIOR.md](NETWORK_BEHAVIOR.md)
