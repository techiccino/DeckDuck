# Policy Testing

DeckDuck now supports two practical company test paths:

1. Quick local preview from the bundled sample company config
2. Real browser-managed rollout through `chrome.storage.managed`

## Fastest Test

If you just want to preview the company experience:

1. Reload the unpacked extension.
2. Open `Settings`.
3. Switch `Workspace mode` to `Company`.
4. In `Company source`, click `Load sample company`.

That loads [company-policy.json](../samples/company-policy.json) from the extension package and applies it locally without requiring a live HTTPS endpoint or browser policy.

If you want to mimic a lightly-administered pilot, you can then turn on the local `Company mode lock` in Settings > Security and verify that switching back to `Individual` or changing the source asks for the passcode.

## Manual Endpoint Pilot

If you want to test the pilot flow that a small company would use:

1. Host [managed-config.json](../samples/managed-config.json) on an approved HTTPS origin.
2. Keep any remote media on that same origin.
3. Switch DeckDuck to `Company`.
4. Save the HTTPS URL in `Company source`.
5. If the host is not obviously internal or private, add its origin to `Approved origins` first.
6. Click `Refresh now`.

DeckDuck validates the payload and then layers managed groups and branding on top of the local personal workspace.

## Policy-Managed Rollout

If the company wants to push DeckDuck to managed laptops:

1. Force-install the extension through Chrome or Edge enterprise policy.
2. Use [managed-storage-schema.json](../managed-storage-schema.json) as the managed storage schema declared in the manifest.
3. Push a managed payload that matches [company-policy.json](../samples/company-policy.json).
4. Open `chrome://policy` or `edge://policy` and confirm the browser sees the extension policy.
5. Open DeckDuck and confirm it enters `Company` mode and shows the managed groups.

The policy sample supports two rollout styles:

- Inline config: set `config` directly in managed storage for a static company rollout
- Policy-managed endpoint: set `endpointUrl` and optionally `forceCompanyMode` if the company wants the backend to stay dynamic

## Notes

- `file://` is still not the managed rollout path.
- Production endpoints should stay on HTTPS.
- Manual endpoints should either stay on an internal/private host or use an explicit approved-origin allowlist.
- The bundled sample is only for testing and evaluation.
- Personal groups and cards stay local even when company content is active.
