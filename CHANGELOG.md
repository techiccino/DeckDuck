# Changelog

All notable changes to DeckDuck will be documented in this file.

## 1.0.0 - 2026-03-27

### Added

- Chrome and Microsoft Edge Manifest V3 new-tab replacement with a local-first bookmark launchpad
- Personal groups, bookmark cards, notes, tags, drag-and-drop ordering, and browser bookmark import
- Command palette, combined local-and-web search bar, onboarding, focus mode, and responsive settings page
- Manual OneDrive personal sync with explicit connect, sync, pull, push, sign-out, and conflict handling
- Optional managed company content through an internal HTTPS JSON endpoint or browser policy
- Import/export backup flows, wallpaper controls, and private beta/store packaging artifacts

### Changed

- Refined the top group rail, card layout, recent strip, and filter utility surfaces for a tighter daily-use experience
- Hardened remote thumbnail handling so explicit fetches import media locally instead of recurring hotlinks
- Tightened settings-page layout, live previews, sync wording, and release-oriented packaging guidance

### Security

- Kept all personal data local in `chrome.storage.local` by default
- Removed non-HTTPS preview host access and documented the remaining outbound-call surface
- Restricted OneDrive sync to explicit manual actions with no background sync loop
