# Codex CLI (agentcut Studio driver) — maintainer notes

## Facts
- npm: `@openai/codex` — **free install**
- agentcut Studio detects `codex` on PATH as its second built-in driver

## Free-lane wiring (what vidagent's `codexdriver` component does)
1. ocproxy client token: `token add codex-studio <secret> --upstream freeai --protocol openai`
   (upstream preference: `freeai` if present, else `go`)
2. `%USERPROFILE%\.codex\config.toml`:
   ```toml
   model_provider = "ocproxy"
   [model_providers.ocproxy]
   name = "ocproxy"
   base_url = "http://127.0.0.1:<port>/v1"
   env_key = "OCPROXY_API_KEY"
   ```
3. User-scope env: `OCPROXY_API_KEY=<secret>`

## Quirks
- If `~/.codex/config.toml` already exists we **never clobber** — we print the manual snippet
  (users may have their own providers there)
- `env_key` means the API key lives in the env var, not in the toml — rotate by re-running the
  component or editing the env var
- **Upcoming:** ocproxy will translate client formats natively (anthropic↔openai), so the
  `--protocol` flag becomes unnecessary — our token add already feature-detects and treats
  protocol as optional. See phases/002-ocproxy-format-translation.md
