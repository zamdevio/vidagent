# vidagent

Free local video editing with AI agents — one Bun CLI that installs the local
editing stack and wires a brain lane (OpenCode or ocproxy).

## Install

Requires [Bun](https://bun.sh) 1.1+ for the npm package:

```bash
npm install -g vidagent
vidagent install --yes
vidagent doctor
```

Prefer no runtime dependency? Use the standalone installer:

```bash
# Linux / macOS / WSL
curl -fsSL https://raw.githubusercontent.com/zamdevio/vidagent/main/scripts/install.sh | bash

# Windows (PowerShell)
irm https://raw.githubusercontent.com/zamdevio/vidagent/main/scripts/install.ps1 | iex
```

## Quick start

```bash
vidagent install          # pick a lane, install editing MCP servers + tools
vidagent doctor           # verify tools, services, drivers
vidagent wire codex       # or: vidagent wire claude  (ocproxy lane B)
vidagent upgrade          # check for a newer vidagent
```

## Docs

- [Guide](https://github.com/zamdevio/vidagent/blob/main/docs/guide.md)
- [Brain lanes](https://github.com/zamdevio/vidagent/blob/main/docs/brain-lane.md)
- [ocproxy](https://github.com/zamdevio/vidagent/blob/main/docs/ocproxy.md)
- [Troubleshooting](https://github.com/zamdevio/vidagent/blob/main/docs/troubleshooting.md)

MIT licensed.
