# apps/ui — vidagent console (stage 3)

Cross-platform GUI **without a react/vite build pipeline**: a single-file static
dashboard (vanilla JS / preact-via-ESM, no bundler) served by the Bun CLI.

```
vidagent ui     # serves http://127.0.0.1:<port> and opens your browser (stage 3)
```

Why this shape (decision 0009):
- The heavy lifting already lives in packages/core — handlers return Result objects.
- The console is a thin consumer: setup chooser, uninstall picker, doctor view, pair flow.
- A browser tab IS the cross-platform GUI (linux/wsl/mac/win32) — no native window
  toolkit, no bundler, no node_modules for the frontend.
- CLI and console call the same control layer, so behaviors never drift.

Endpoints (stage 3): /api/plan, /api/install, /api/uninstall, /api/doctor, /api/lane
— each returns the shared Result/envelope shapes from packages/core.
