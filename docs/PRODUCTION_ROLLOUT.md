# DeckDuck Production Rollout

This note covers the final production tasks that happen outside the repo once the extension code, docs, and packaging are ready.

## Repo-Side Ready State

These should already be true before rollout starts:

- `npm run typecheck` passes
- `npm run build` passes
- `npm run package:release` produces fresh store zips
- `npm run package:beta` produces the private-beta package when needed
- OneDrive personal sync works with the built-in DeckDuck Microsoft app registration

## External Production Tasks

### 1. Microsoft App Registration

Before public release, the DeckDuck Microsoft app registration should include:

- the Chrome Web Store production redirect URI
- the Microsoft Edge Add-ons production redirect URI
- the existing beta redirect URI if private-beta testing should continue

The app should keep these delegated Microsoft Graph permissions:

- `User.Read`
- `Files.ReadWrite.AppFolder`

Recommended production polish:

- add app branding and publisher details so the Microsoft consent screen feels less alarming
- keep client secrets out of the extension; DeckDuck is a public client

### 2. Store Metadata

Prepare:

- final title and short description
- full listing description
- screenshots of the real extension
- support email or support URL
- privacy policy URL

### 3. Store Submission

Use:

- `artifacts/DeckDuck-chrome-store.zip`
- `artifacts/DeckDuck-edge-store.zip`

Those packages are generated from `dist` and should be the only archives used for public submission.

## Suggested Launch Order

1. Finish private beta and collect only release-blocking fixes
2. Update the Microsoft app registration with final production redirect URIs
3. Submit Chrome and Edge packages
4. Keep the private-beta package available only for controlled testing

## Private Beta Notes

For file-based private beta with stable OneDrive redirect behavior, use:

- `artifacts/DeckDuck-tester.zip`
- `artifacts/DeckDuck-private-beta.zip`

Both carry the stable beta extension ID used for the beta OneDrive redirect URI.
