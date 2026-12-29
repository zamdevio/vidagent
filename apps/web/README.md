# apps/web — vidagent dashboard (phase 007, stage 3)

Local web dashboard UI, served by `apps/cli` on a loopback port. Pattern proven by
ocproxy's dashboard: one port serves the data plane + admin API + UI.

Planned views (parity with the win32 GUI flows):
- Setup chooser (components, force-reinstall, live log streaming)
- Uninstall picker (presence-detected, confirmations)
- Doctor view (health table + fix buttons)
- ocproxy pair flow (open dashboard, session-token links)

Not started — lands in stage 3 after the Bun CLI reaches engine parity (stage 2).
