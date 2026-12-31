# maintainer/

Maintainer-facing documentation. Public on purpose — contributors and curious users can
see where the project is going and why it is shaped the way it is.

| Dir | What lives here | Convention |
|---|---|---|
| `phases/` | Planned work, one file per phase, numbered | `NNN-kebab-name.md` with Status field; move to `shipped/` when done |
| `shipped/` | Completed phases + release records, kept as history | `vX.Y.Z-<name>.md` per release |
| `agents/` | Deep notes on each agent in the stack (versions seen, quirks, wiring) | one file per agent |
| `systems/` | The systems this repo manages: manifest contract, upgrade flow, CI, Windows quirks | one file per system |
| `decisions/` | ADR-style decision records | `NNNN-kebab-name.md` — context, decision, consequences |
| `HANDOFF.md` | Current bridge doc for the next agent/session | refresh each handoff; prompts stay copy-paste ready |

Rules of thumb:
- A phase file is a **plan**, not a diary. Status: `planned` / `in-progress` / `shipped` / `parked`.
- When you learn an upstream quirk the hard way, it goes in `agents/` or `systems/windows-quirks.md`
  **the same day** — future-you and contributors should never re-discover it.
- Decisions are cheap to write and expensive to re-litigate. If you argued about it, it's a decision record.
