# Phase — vidagent console (web dashboard)

**Status: QUEUED — after distribution. No code yet. Full proposal below.**

## Why a console
The CLI covers everything; the console adds a **visual surface** for the same
operations, cross-platform via any browser tab (Linux/WSL/mac/win32). Both call
`packages/core` — behaviors never drift (decision 0005's shared-control layer).

## Name
`apps/ui` — served by `vidagent ui` on a loopback port, opens the browser
(ocproxy dashboard pattern).

## Shape (deliberately NOT react/vite)
- Single-file static HTML (vanilla JS / preact-via-ESM import, no bundler, no node_modules)
- Bun.serve() in apps/cli: static files + JSON endpoints calling packages/core handlers
- Envelope responses (same as CLI exit codes)

## Views
1. **Setup chooser** — lane presets w/ detail, install plan preview, apply button (streaming log)
2. **Uninstall picker** — app/data checkboxes, delete-all toggle, confirm
3. **Doctor view** — health table auto-refreshing, fix buttons per row
4. **ocproxy pair** — dashboard link, token status, upstream list
5. **Managed env editor** — KEY=VALUE list, set/unset, cross-shell apply

## Endpoints (all envelope)
```
GET  /api/doctor        POST /api/install        POST /api/uninstall
GET  /api/plan?lane=a   GET  /api/lane           POST /api/wire/{driver}
GET  /api/config/env    POST /api/config/env     GET  /api/upgrade/check
```

## Security
- Loopback bind only (127.0.0.1), session token like ocproxy's pair flow
- No remote exposure by default; pairing/Tailscale is ocproxy's job, not ours

## Acceptance
- Console and CLI produce identical plans/results for the same inputs
- No build step: bun serves files directly, works offline after first load
