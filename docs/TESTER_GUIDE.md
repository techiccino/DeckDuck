# DeckDuck Tester Guide

## What Testers Need

- A Chromium browser:
  - Google Chrome
  - Microsoft Edge
- The unpacked test build folder, or the tester zip prepared from it
- If OneDrive sync is part of the beta, use the provided `DeckDuck-tester.zip` or `DeckDuck-private-beta.zip` package rather than a raw `dist` folder so every tester gets the same stable beta extension ID

## Recommended Setup

- Use a separate browser profile if possible, because DeckDuck replaces the browser's default new tab page.
- Close any existing DeckDuck new-tab pages before reloading a fresh build.

## Install In Chrome

1. Extract the tester zip if you received one.
2. Open `chrome://extensions`.
3. Turn on `Developer mode`.
4. Click `Load unpacked`.
5. Select the extracted folder that contains `manifest.json`.
6. Open a brand-new tab.

## Install In Edge

1. Extract the tester zip if you received one.
2. Open `edge://extensions`.
3. Turn on `Developer mode`.
4. Click `Load unpacked`.
5. Select the extracted folder that contains `manifest.json`.
6. Open a brand-new tab.

## Quick Smoke Test

1. Create a new group and rename it.
2. Add a bookmark with only title and URL.
3. Add a bookmark with a thumbnail URL or uploaded image.
4. Drag a card within a group.
5. Move a card to another group.
6. Open the card menu and click outside it to confirm it closes.
7. Use the top search bar for local search.
8. Press `Ctrl/Cmd + K` for the command palette.
9. Open `Settings` and test:
   - theme
   - card size
   - thumbnail emphasis
   - density
   - wallpaper upload
10. Toggle `Focus` on and off.
11. Export a backup, then import it back if you want to test restore.

## Optional OneDrive Sync Test

Only run this if the build owner says the beta package includes OneDrive personal sync.

1. Open `Settings -> Personal sync`.
2. Select `OneDrive`.
3. Click `Connect OneDrive`.
4. Run `Sync now`.
5. Change a bookmark title or note, then run `Push local`.
6. If you have another test browser/profile signed into the same OneDrive account, run `Pull latest` there.
7. If a conflict appears, test:
   - `Keep local`
   - `Use cloud`
   - `Save local copy as backup`

## What To Report

- Browser and version
- Operating system
- What you clicked
- What you expected
- What happened instead
- Screenshot or short screen recording if possible

## Known Product Rules

- DeckDuck stores personal data locally in browser extension storage.
- There is no analytics or telemetry.
- Remote fetches should only happen when a user triggers them, when an approved managed company endpoint is enabled, or when you explicitly run OneDrive personal sync.
