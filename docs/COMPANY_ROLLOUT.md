# DeckDuck Company Rollout

DeckDuck's recommended enterprise model is simple:

1. Keep personal bookmarks local and editable.
2. Deliver company config either through browser policy or an approved managed HTTPS endpoint.
3. Turn on `Company` mode for branding, managed groups, and optional layout overrides.
4. If you need per-user app sets later, make that same endpoint user-aware on the server side and keep the response schema unchanged.

## What Company Mode Does

Company mode layers managed content on top of the user's personal workspace.

- Managed groups and cards are read-only in the UI.
- Managed branding can supply `companyName`, `shortName`, and `logoUrl`.
- Managed theme overrides can set `accentColor`, `cardSize`, and `density`.
- Managed wallpaper can take priority over the user's personal wallpaper.
- Personal groups, cards, and preferences are not deleted or overwritten.

DeckDuck stays personal-first by default:

- a fresh store install starts in `Individual` mode
- company setup controls stay hidden until the user switches to `Company`
- managed groups and company branding are only shown while `Company` mode is active

DeckDuck also supports two company delivery styles:

- `Policy-managed`: best for force-installed enterprise deployments
- `Endpoint-managed`: best for pilots and smaller rollouts

For pilot setups where policy is not available yet, DeckDuck can also enable a local company-mode passcode lock. That lock is meant to stop casual changes on a shared browser, not replace browser policy.

## Minimum Rollout Checklist

1. Decide whether the company will use browser policy, an HTTPS endpoint, or both.
2. If using an endpoint, host a JSON document that matches [samples/managed-config.json](../samples/managed-config.json).
3. If using browser policy, push a payload that matches [samples/company-policy.json](../samples/company-policy.json).
4. Keep all remote media on the same origin as the managed endpoint.
5. Enable CORS for the extension to fetch the JSON and media when an endpoint is used.
6. Switch affected users to `Company` mode when you want the managed brand and managed tabs to appear, unless policy is forcing Company mode automatically.
7. For manual endpoints, either use an internal/private host or pre-approve the endpoint origin in DeckDuck's `Approved origins` field.

DeckDuck still defaults to `Individual` on first run. Company branding only appears after the managed endpoint is configured and the user or rollout policy enables `Company` mode.

## Delivery Options

### Policy-Managed Rollout

Use this when the company already manages the browser or device fleet.

- force-install the extension
- provide managed storage values that match [managed-storage-schema.json](../managed-storage-schema.json)
- optionally set `forceCompanyMode` so end users never see the personal/company decision
- choose either inline `config` for static rollout or `endpointUrl` for dynamic rollout

This path is ideal when the company does not want to host an internal site just to deliver a small static workspace.

### Endpoint-Managed Rollout

Use this when:

- you are piloting with a smaller group
- the company is not ready to push browser policy yet
- you want one URL that can later become user-aware

This path keeps the extension simple and lets the server decide which managed groups or cards a user receives.

## Pilot Rollout Path

Recommended first pilot:

1. Start with one managed `Start Here` group and one or two core internal tools.
2. Add a subtle company accent color and optional logo.
3. Leave card size and density unmanaged for the pilot unless standardization is required.
4. Test missing logo, missing wallpaper, invalid media URL, and failed endpoint behavior before broad rollout.
5. Roll out to a small group first and confirm that personal groups still feel separate and editable.
6. Use the bundled sample company in Settings if you want to preview the managed experience before standing up real company infrastructure.

## Recommended Endpoint Shape

The response shape should stay the same whether it is global for the whole company or tailored per user:

- `version`
- `banner`
- `branding`
- `themeOverrides`
- `wallpaper`
- `groups`

Each managed group can include:

- `id`
- `name`
- `accentColor`
- `pinned`
- `locked`
- `cards`

Each managed card can include:

- `id`
- `title`
- `url`
- `note`
- `tag`
- `accentColor`
- `thumbnailUrl`
- `pinned`
- `locked`
- `openMode`

In the current client, managed groups and cards are always rendered read-only. The optional `locked` flag is still accepted so admins can explicitly label those entries as locked in the UI and preserve room for future richer policy semantics.

## User-Aware Rollout Contract

If you later want users to receive different apps based on role, region, or department, do that on the backend instead of changing the extension data model.

Recommended pattern:

1. The company backend identifies the signed-in user.
2. The backend decides which managed groups and cards that user should receive.
3. The backend still returns the same DeckDuck managed JSON schema.
4. DeckDuck renders that response without needing a second company-specific client path.

That keeps the extension simple while still supporting:

- role-based app sets
- department-specific groups
- location-specific links
- staged rollouts
- temporary campaigns or banners

Recommended identity model:

1. Keep DeckDuck pointed at one approved company endpoint.
2. Let the backend identify the signed-in user through your existing company auth stack.
3. Return the same DeckDuck JSON shape, but tailored to that user.

That can sit behind Microsoft Entra ID or another existing company identity layer without putting directory-specific logic inside the extension itself.

## Hosting Notes

- Use HTTPS only.
- Keep remote media on the same origin as the JSON endpoint.
- Prefer short cache lifetimes or explicit refresh controls for urgent updates.
- Treat the JSON as product configuration, not as a writeback store.
- Keep internal links stable so managed cards remain dependable for end users.
- Prefer responses that degrade cleanly when branding fields are omitted, because DeckDuck falls back to its built-in styling automatically.

## Admin Guidance

Start with a small rollout:

1. Add a `Start Here` group with the most important internal links.
2. Add subtle branding and an approved accent color.
3. Leave card size and density unmanaged at first unless the company has a strong reason to standardize them.
4. Test missing-logo, missing-wallpaper, and failed-endpoint behavior before a wider rollout.

Once the base rollout feels stable, the next safe step is a user-aware endpoint that returns different managed groups per signed-in user while preserving the same JSON contract.

## Failure And Fallback Behavior

DeckDuck is designed to fail softly:

- if the endpoint fails, personal groups still work normally
- if branding fields are missing, DeckDuck branding remains in place
- if wallpaper overrides are missing, personal wallpaper settings remain available
- if managed layout overrides are missing, personal size and density preferences stay active

That lets companies roll out incrementally instead of having to ship a perfect managed payload on day one.
