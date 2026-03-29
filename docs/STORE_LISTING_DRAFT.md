# DeckDuck Store Listing Draft

## Short Description

Premium local-first speed dial and new-tab launchpad for Chrome and Microsoft Edge.

## Full Description

DeckDuck replaces the default new tab page with a clean, fast, local-first launchpad built for work and personal browsing.

Use large bookmark cards, top-level groups, quick search, and a command palette to keep your daily links easy to reach without clutter.

### Core Features

- Beautiful custom new tab experience
- Large bookmark cards with thumbnails, favicons, notes, and tags
- Fast top-group switching with drag-and-drop organization
- Local search plus optional web search shortcuts
- Command palette for bookmarks, groups, and actions
- Browser bookmark import
- Backup export and restore
- Optional OneDrive personal sync preview with explicit manual actions
- Optional managed company content from an approved internal source

### Privacy And Security

- Local-first by default
- No analytics
- No telemetry
- No tracking pixels
- No third-party scripts
- No hidden background sync

Personal data stays in browser extension storage unless the user explicitly enables the OneDrive personal sync preview. Managed company content is optional and remains separate from the user's personal deck.

## Reviewer Notes

DeckDuck replaces the browser new tab page.

Allowed outbound behavior is limited to:

1. User-clicked bookmark and search launches
2. Optional internal managed JSON endpoint fetches when Company mode is enabled
3. Managed media on the same approved origin as the managed payload
4. Explicit user-triggered preview and image imports
5. Explicit Microsoft sign-in and manual Microsoft Graph calls for OneDrive personal sync
6. Browser-native favicon behavior
