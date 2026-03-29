# DeckDuck Network Behavior

DeckDuck is local-first. It does not ship analytics, telemetry, tracking pixels, remote scripts, or background sync.

## Outbound Call Matrix

1. User-clicked navigation
   Trigger: the user opens a bookmark card, banner CTA, a top-search web launch, a command-palette web search, or another explicit link.
   Destination: the URL attached to that user action.
   Notes: this is normal browser navigation, not background traffic.

2. Managed JSON fetch
   Trigger: Company mode is active and DeckDuck refreshes an approved managed endpoint.
   Destination: the exact configured `endpointUrl`, or a policy-managed endpoint delivered through `chrome.storage.managed`.
   Notes: manual endpoints must use HTTPS and either live on an internal/private host or match an explicit approved-origin allowlist. Policy-managed endpoints are treated as approved by policy.

3. Managed media fetch
   Trigger: a managed payload includes `logoUrl`, wallpaper `imageUrl`, or managed card `thumbnailUrl`.
   Destination: the same origin as the managed JSON payload.
   Notes: DeckDuck normalizes managed media URLs against the managed payload origin so company branding and managed thumbnails do not fan out to unrelated hosts.

4. Explicit preview or thumbnail import
   Trigger: the user clicks `Fetch preview from URL` in the bookmark editor, chooses a quick-add path that needs the same preview flow, or saves a bookmark with a manually entered remote thumbnail URL.
   Destination: the page URL the user entered, plus a discovered preview image URL or the manually entered image URL.
   Notes: DeckDuck requests per-origin host permission at action time, fetches the page or image once, then stores the image locally as a data URL.

5. Explicit OneDrive sign-in or sync
   Trigger: the user enables Personal sync, clicks `Sign in with Microsoft`, or runs `Sync now`, `Pull latest`, or `Push local`.
   Destination: Microsoft sign-in endpoints on `login.microsoftonline.com` and Microsoft Graph on `graph.microsoft.com`.
   Notes: this path is opt-in, manual, and only used for the personal OneDrive provider. There is no background sync loop.

6. Browser-native favicon lookup
   Trigger: cards render a favicon for their URL.
   Destination: handled by the browser favicon mechanism.
   Notes: this is browser-native behavior rather than a hidden DeckDuck telemetry call.

## Permissions Notes

- `storage`, `bookmarks`, `downloads`, `favicon`, and `identity` are always present in the extension manifest.
- `optional_host_permissions` cover `https://*/*` so Chrome or Edge can prompt for a specific site when the user explicitly triggers preview fetch.
- OneDrive sync requests Microsoft origins only when the user starts the personal sign-in or sync flow.
- DeckDuck does not pre-grant itself those origins and does not silently loop through them in the background.

## No-Traffic Areas

- Personal groups, cards, notes, preferences, wallpaper settings, onboarding state, recents, and backup metadata stay in `chrome.storage.local`.
- Import/export uses local JSON files only.
- The bundled sample company config is loaded from the extension package, not from the network.

## Enterprise Review Summary

If you need to justify outbound behavior to security reviewers, the short version is:

- no analytics or telemetry
- no third-party scripts
- no background sync
- personal OneDrive sync is manual and opt-in only
- company fetches only happen in Company mode
- manual company endpoints must be explicitly approved
- preview scraping is user-triggered, permission-gated, and converted into local image data
