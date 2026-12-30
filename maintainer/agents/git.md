# Git conventions (vidagent)

Author identity is global: `zamdevio <me@zamdev.io>` (never set local overrides).
Commit messages follow **Conventional Commits**, one line, imperative, ≤72 chars —
same style as ocproxy. Scope = the area touched. No "phase 00X:" prefixes (the phase
lives in the body or maintainer docs, not the subject).

## Format
```
<type>(<scope>): <imperative summary, <=72 chars, no trailing period>
```

## Types
| Type | Use for |
|---|---|
| `feat` | new capability (CLI command, engine slice, component) |
| `fix` | bug fix (regression, wrong behavior) |
| `refactor` | structure change, no behavior change |
| `docs` | documentation only |
| `test` | tests only |
| `chore` | tooling, deps, housekeeping |
| `ci` | workflow changes |
| `release` | version bumps + tags |

## Scopes
`cli` (apps/cli) · `manifest` (packages/manifest) · `engine` (planner/runner) ·
`ui` (CLI look/help) · `win32` (platforms/win32) · `maintainer` (docs/brain) ·
`web` (dashboard) · `pipeline` (workflows/release) · omit for cross-cutting

## Examples (good)
```
feat(cli): add install command with dry-run planner
fix(manifest): allow cross-section id reuse (cuthol installs and uninstalls)
refactor(engine): make planner platform-injected for testability
docs(maintainer): record translation smoke matrix findings
ci(pipeline): add bun test job for manifest contract
chore: bump VERSION to 1.0.3
```

## Examples (bad — don't do this)
```
stage 2 slice 1: engine planner+runner ...      ← essay, no type
phase 008: correct npm name-hold receipt ...    ← phase as type
fix: drop wt -w 0 handoff (closed whole ...)    ← missing scope, parenthetical rant
```

## Anti-drift rules
1. One logical change per commit; subject describes THAT change.
2. Details go in the body (blank line after subject) when they must live in history;
   otherwise in `maintainer/` docs, which stay authoritative.
3. `release` + `VERSION` bump commits stay terse: `release: v1.0.4`.
4. History rewrites: only before collaborators clone; use filter-branch with
   both author AND committer env; delete `refs/original` + reflog + gc after.
