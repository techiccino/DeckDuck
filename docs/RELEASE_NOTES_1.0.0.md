# DeckDuck 1.0.0 Release Notes

DeckDuck 1.0.0 delivers the core local-first launchpad experience for Chrome and Microsoft Edge.

## Highlights

- Replaces the new tab page with large bookmark cards and fast top-group switching
- Supports personal groups, notes, tags, pinned cards, drag-and-drop ordering, and browser bookmark import
- Includes a command palette, combined local-and-web search, onboarding, focus mode, and a polished settings page
- Keeps personal data local by default in browser extension storage
- Supports optional manual OneDrive personal sync preview through a private app folder
- Supports optional managed company content without replacing personal data

## Privacy And Security

- No analytics
- No telemetry
- No tracking pixels
- No hidden external calls
- No background sync loop

## Network Behavior

DeckDuck only makes outbound calls for:

- sites the user explicitly opens
- optional managed company endpoint fetches
- explicit user-triggered preview and image imports
- explicit OneDrive sign-in and manual sync actions
- browser-native favicon behavior
