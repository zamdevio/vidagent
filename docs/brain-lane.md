# Which brain drives vidagent? (the lane choice)

vidagent installs the **editing engine** (MCP servers: cuthol, agentcut, kinocut, …).
Those servers don't think — an **AI agent client** drives them. You need exactly one
**brain lane**. Both are free to start:

```
                    ┌──────────────────────────────────────────┐
                    │   vidagent MCP servers (local, free)     │
                    │   cuthol · agentcut · kinocut · (yabbe)  │
                    └───────────────▲──────────────────────────┘
                                    │ wired directly
              ┌─────────────────────┴─────────────────────────┐
              │                                               │
    ┌─────────┴──────────┐                        ┌───────────┴────────────┐
    │ LANE A: OpenCode   │                        │ LANE B: ocproxy hub    │
    │ (recommended first)│                        │ (multi-client)         │
    │ free-lane built-in │                        │ free-lane (opt-in)     │
    │ opencode-go native │                        │ opencode-go / any      │
    │                    │                        │ provider upstream      │
    └────────────────────┘                        └───────────┬────────────┘
                                                              │ client tokens
                                              ┌───────────────┼───────────────┐
                                        │           │                 │
                                   OpenCode     Claude Code        Codex CLI
                                  (or TUI/Web/    (anthropic       (openai
                                   Desktop)        protocol)       protocol)
```

## Lane A — OpenCode CLI (start here)

**You get:** a full agent (TUI, Web UI, Desktop app) with the **free-lane already built
in** — test vidagent's whole workflow without paying anything or configuring anything.
Native **opencode-go** support too, if you later take their $10/mo plan.

- Setup: tick **"OpenCode CLI"** (it's the pre-checked default), or `vidagent install --lane a` / `--agents opencode`
- vidagent installs OpenCode, wires every MCP server into its config, and seeds the cuthol
  skills + vidagent playbook into its skills dir — you just open OpenCode and talk
- Create a project with `vidagent new my-short` and paste the prompt from `README.md`

**Pick A if:** you'll drive edits from OpenCode itself (most users).

## Lane B — ocproxy hub (multi-client)

**You get:** one local hub that turns your lanes into providers for **any** client:
- `opencode-free` — the free-lane as an **opt-in built-in upstream** (free testing)
- `opencode-go` — first-class upstream type (the generous $10/mo plan, shared)
- any openai / anthropic / gemini-compatible provider
- **client tokens** that hand those lanes to **Claude Code** and **Codex** — clients
  that normally can't touch OpenCode lanes at all (ocproxy translates the protocols)
- All agents share the same free voiceover extension (`ext:tts-command`, edge-tts — free,
  keyless, online) installed with every lane preset

- Setup: `vidagent install --lane b-claude|b-codex|b-both` (or `--agents claude,codex`)
- vidagent installs ocproxy + the chosen agent CLI(s), starts the hub, runs cuthol setup for
  each agent (cuthol MCP + 10 skills), adds the vidagent playbook skill, registers
  agentcut/kinocut (+ yabbe) MCP servers, and wires the provider env/model catalog
- `vidagent new my-short` creates a project; use `vidagent claude` / `vidagent codex`
  (zero-write launchers) or bare `claude` / `codex` after `vidagent wire ...`
- Dashboard at `http://127.0.0.1:7410`: upstreams, tokens, live request view

**Pick B if:** you want Claude Code or Codex to edit video directly (and/or in Studio
chat), or want one $10 opencode-go plan powering every client you own.

## Can I run both?

Yes — lanes are **not exclusive**. Common setup: Lane A for OpenCode (direct, zero
latency) + Lane B because you also live in Claude Code. Setup installs both happily;
exactly one is *required*.

## What vidagent does NOT do
- It never touches provider billing. opencode-go is OpenCode's own $10 plan, purchased
  on their site; ocproxy just speaks its protocol.
- It never needs a paid API key: the free-lane (both lanes) is enough to run the
  entire editing workflow.

## Quick answers
- **"I just want to try it free"** → Lane A. Done.
- **"I want Claude Code to edit my videos"** → Lane B + claude driver.
- **"I have the $10 opencode-go plan and want it everywhere"** → Lane B + `opencode-go`
  upstream; every client shares it.
- **"I already pay for some provider"** → either lane works; B routes it to all clients.
