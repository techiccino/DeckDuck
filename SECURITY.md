# Security And Network Notes

DeckDuck is designed to be corporate-safe and local-first. There is no analytics, no telemetry, no tracking pixels, no remote JavaScript, and no hidden background sync.

## Storage Model

Personal user data is stored locally in `chrome.storage.local` as the application state record. That includes:

- personal groups and group order
- personal cards and card order
- titles, URLs, notes, tags, accents, and pin state
- preferences, wallpaper settings, and onboarding state
- recents and backup metadata

If personal OneDrive sync is enabled explicitly by the user, DeckDuck also stores the sync provider state, OneDrive account label, remote file metadata, conflict metadata, and the OneDrive refresh token locally so manual sync can reconnect without repeated sign-in prompts.

Managed company content is stored separately from personal data and only exists when the managed feature is enabled. If managed fetch fails, the extension keeps working with local personal data only.

## Managed Content Rules

Managed content is optional and secondary.

- No managed request should occur unless the feature is enabled.
- Manual company endpoints must use an internal/private HTTPS host or match an explicit approved-origin allowlist.
- Policy-managed endpoints are treated as approved by browser policy and may also carry an explicit allowlist.
- The extension only fetches the configured endpoint.
- Managed tabs and cards are clearly separated from personal tabs and cards.
- Managed entries are rendered as read-only in the current client.
- If the endpoint is unreachable or invalid, local-only behavior remains intact.

## Allowed Network Behavior

DeckDuck intentionally limits outbound traffic to the following:

1. Opening websites the user explicitly clicks in the extension.
   This includes bookmark cards, top-search engine launches, command-palette search actions, banner links, and exact-URL launches.
2. Fetching the exact configured managed JSON endpoint when that feature is enabled.
3. Fetching managed logo, wallpaper, and card thumbnail media from the same approved origin as the managed payload.
4. Browser-native favicon retrieval through the extension favicon mechanism.
5. Explicit Microsoft sign-in and Microsoft Graph calls when the user enables Personal sync and clicks a OneDrive action such as `Sign in`, `Sync now`, `Pull latest`, or `Push local`.

The extension does not use third-party screenshot services or third-party asset hosts.

One additional outbound path exists by explicit user action:

6. When the user clicks `Fetch preview from URL` in the bookmark editor, or saves a bookmark with a manually entered remote thumbnail URL, DeckDuck may request host access for that site, fetch the image or page HTML, and store the result locally as a data URL. This is not performed silently or in the background.

The extension manifest includes `identity` permission for the explicit OneDrive sign-in flow and optional host permissions for HTTPS origins so the browser can prompt for a specific site at preview-fetch time. DeckDuck does not silently iterate those origins or pre-grant itself access.

## Hardening Notes

- Manifest V3 only
- no `eval`
- no remote code execution
- no inline scripting patterns for untrusted content
- strict normalization of imported JSON and managed JSON
- manual OneDrive sync only, with no background sync loop
- bookmarks are validated before use
- `javascript:` URLs are rejected in user content
- remote thumbnail URLs are treated cautiously and must stay within the managed-content model
- user-triggered preview scraping is explicit, permission-gated, and converted to local image data to avoid recurring hidden image requests

See [docs/NETWORK_BEHAVIOR.md](docs/NETWORK_BEHAVIOR.md) for the full outbound-call matrix and [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md) for the packaging and enterprise review checklist.

## Reporting Concerns

If you discover a security issue, document the browser version, extension version, steps to reproduce, and whether the issue affects personal data, managed data, or network behavior.
