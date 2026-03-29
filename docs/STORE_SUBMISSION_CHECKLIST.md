# DeckDuck Store Submission Checklist

## Package Prep

1. Run `npm run build`.
2. Run `npm run package:release`.
3. Confirm the extension payload is in `dist`.
4. Use `artifacts/DeckDuck-chrome-store.zip` and `artifacts/DeckDuck-edge-store.zip`, or zip the contents of `dist` so `manifest.json` is at the root of the archive.
5. Do not use the beta tester package for store submission; `DeckDuck-tester.zip` is reserved for file-based beta installs with a stable beta extension ID.
6. Smoke test the exact packaged build in both Chrome and Edge before submission.

## Common Listing Prep

1. Finalize extension name, short description, and full description.
   Starter copy is available in `docs/STORE_LISTING_DRAFT.md`.
2. Prepare store screenshots that show:
   - new-tab experience
   - group rail
   - bookmark cards
   - command palette
   - settings page
3. Prepare store artwork:
   - icon
   - promotional tile / hero art if the store listing uses it
4. Prepare privacy and security answers:
   - local-first storage only
   - no analytics
   - no telemetry
   - no hidden external calls
   - optional managed company endpoint only when explicitly enabled
5. Prepare support links:
   - homepage or product page
   - support email or support URL
   - privacy policy URL if required by the store workflow

## Chrome Web Store

1. Create the upload zip from `dist`.
2. Upload the package in the Chrome Web Store Developer Dashboard.
3. Fill in listing metadata and screenshots.
4. Complete the privacy and single-purpose declarations carefully.
5. Set visibility:
   - `Public` for broad release
   - `Unlisted` for direct-link testing
   - `Private` for organization-restricted release
6. Submit for review and address any policy feedback.

Official Chrome references:
- https://developer.chrome.com/docs/extensions/how-to/distribute
- https://developer.chrome.com/docs/webstore/cws-dashboard-distribution
- https://developer.chrome.com/docs/webstore/images

## Microsoft Edge Add-ons

1. Reuse the same upload zip from `dist`.
2. Upload the package in Partner Center for Microsoft Edge Add-ons.
3. Fill in store metadata, screenshots, categories, and support details.
4. Complete permissions, privacy, and certification details.
5. Set visibility:
   - public listing for normal release
   - hidden listing for link-only testing
6. Submit for certification and address any issues raised in review.

Official Edge references:
- https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension
- https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/hosting-and-updating

## DeckDuck-Specific Submission Notes

1. Be explicit that DeckDuck replaces the new tab page.
2. Document all network behavior:
   - user-opened websites
   - optional managed config fetch
   - user-triggered preview/image fetches
   - optional manual Microsoft sign-in and Microsoft Graph calls for OneDrive personal sync
   - browser favicon behavior if applicable
3. Mention that personal data stays in browser extension storage.
4. Include managed-content behavior in reviewer notes:
   - optional
   - secondary
   - allowlisted internal endpoint only
   - local-first fallback if managed fetch fails
5. Test new-tab override, search, command palette, settings, import/export, and managed mode before each submission.
6. Add the final Chrome Web Store and Edge Add-ons redirect URIs to the DeckDuck Microsoft app registration before shipping OneDrive personal sync to store-installed users.
