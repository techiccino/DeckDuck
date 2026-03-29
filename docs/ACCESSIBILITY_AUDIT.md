# DeckDuck Accessibility Audit

This note captures the current accessibility-focused implementation pass for DeckDuck and the manual checks still worth doing in Chrome and Edge.

## Implemented In The Current Pass

- keyboard focus styling for cards, search launchers, card actions, empty-state actions, and palette items
- `Escape` closes open card menus and clears an active top search when appropriate
- `ArrowDown` from the card menu toggle moves focus into the first menu action
- `Ctrl/Cmd + Enter` opens a focused card in a new tab
- `e` edits a focused personal card
- search empty states now expose keyboard-reachable recovery actions
- pinned, managed, and locked card states use icon treatment with labels and titles instead of crowding the badge row

## Manual Browser Checks

1. Tab through the top search bar, search launchers, group rail, cards, card actions, dialogs, and options page.
2. Confirm `Ctrl/Cmd + K`, `/`, `n`, `g`, `e`, `Ctrl/Cmd + Enter`, and `Escape` behave consistently in Chrome and Edge.
3. Confirm search-launcher buttons and card actions remain visible on busy wallpapers in both themes.
4. Confirm dialog focus stays trapped and returns sensibly after close.
5. Confirm drag-and-drop remains usable with zoomed text and common laptop resolutions.

## Residual Risks

- Card drag-and-drop is still primarily mouse-first; keyboard reordering is not implemented yet.
- Browser-native favicon rendering depends on the browser favicon pipeline and may vary across sites.
- Rich thumbnail content can still vary a lot by source page, so visual consistency should be spot-checked with mixed real-world sites.
