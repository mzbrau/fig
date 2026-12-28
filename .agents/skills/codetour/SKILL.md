---
name: codetour
description: Maintain a semantic feature flow graph (.codetour/features.json) of this project. Activate when the user asks to scan / sync / refresh the feature map, when code changes are completed and the project has an AGENTS.md or .codetour/ directory, or when the user mentions CodeTour. Produces a JSON file describing Epics, Features, and Steps that a separate viewer renders as an interactive canvas.
---

# CodeTour Skill

Keep `.codetour/features.json` in sync with the project's actual functionality. The graph captures **what** the project does, not **how**, at three levels: Epic → Feature → Step.

## When to activate

- The user says "scan", "sync codetour", "backfill codetour", "refresh feature map", "generate a tour", "generate a quiz", or similar
- After completing a code change in a project that has `.codetour/` or `AGENTS.md` mentioning CodeTour
- When `.codetour/features.json` is missing/empty in a project that should have it
- When `.codetour/viewer.json` has `setup: "pending"`

## Quick decision tree

```
0. Does .codetour/viewer.json have setup "pending"?
   YES → Run .codetour/prompts/setup-viewer.md, then continue

1. Is .codetour/features.json missing or empty, with no .codetour/monorepo.json?
   YES → Run first-time scan: read .codetour/prompts/scan.md
   NO  → Continue to step 2

2. Did you just complete a code change?
   YES → Run incremental sync: read .codetour/prompts/sync.md
   NO  → Continue to step 3

3. Did the user ask for one part only?
   "backfill"        → the Backfill scenario in .codetour/prompts/sync.md
   "generate a tour" → .codetour/prompts/scan-tour.md
   "generate a quiz" → .codetour/prompts/scan-quiz.md
   "scan application X" → .codetour/prompts/scan-monorepo.md
   Otherwise         → Continue to step 4

4. Did the user explicitly ask to refresh?
   YES → Read .codetour/prompts/scan.md (force re-scan)
   NO  → Skip activation
```

## Project-stage awareness

`scan.md` auto-detects which sub-mode to use:

- **Monorepo** (several deployable applications, a Compose file, or an Aspire AppHost) → `scan-monorepo.md` writes `.codetour/monorepo.json` and one graph per application
- **SDD project** (has `.specify/`, `.trellis/`, `.bmad-core/`, non-toolkit `.agents/skills/`, and genuine spec/PRD docs) → `scan-sdd.md` (forward projection from spec/PRD). Ignore `.agents/skills/codetour/`.
- **Code-only light** (< 100 source files) → `scan-light.md`
- **Code-only heavy** (≥ 100 source files) → `scan-heavy.md` (6-phase)
- **Doc-only / planning** (no code yet) → `scan-planning.md`

Don't pick the sub-mode yourself. Read `scan.md` first; it routes for you, and adds a tour and a quiz at the end.

## Hard constraints (MUST)

- Never modify files under `.codetour/prompts/` or `.codetour/scripts/`
- Never modify a feature with `locked: true`
- Never rename existing IDs (deprecate via `tags: ['deprecated']` instead)
- Always run `node .codetour/scripts/validate-features.mjs` after writing — exit code 1 must be fixed
- `flow.kind` is required on every flow edge
- `step.name` must be a verb phrase in the language specified by `manifest.lang`

Every step should also have a `note` (1-2 plain sentences) and refs with exact `lines`. The viewer shows both next to the code.

See `.codetour/prompts/_rules.md` for the full constraint hierarchy (MUST / SHOULD / MAY).

## Checkpoint protocol (large tasks)

If the user's task touches 5+ files, don't wait until the end to sync. Split into logical closures (a "closure" = a user-perceivable, independently verifiable feature) and run `sync.md` after each. After all closures done, do a final integrity check (coverage / relations / epic_flow / refs / validator). See `.codetour/prompts/sync.md` § Checkpoint protocol.

## File locations in target project

| File                                         | Purpose                                     |
| -------------------------------------------- | ------------------------------------------- |
| `.codetour/features.json`                     | The data you maintain (your output)         |
| `.codetour/prompts/scan.md`                   | Entry router (read first when scanning)     |
| `.codetour/prompts/scan-sdd.md`               | SDD-mode (consume spec/PRD, no source code) |
| `.codetour/prompts/scan-light.md`             | Small project (one-shot)                    |
| `.codetour/prompts/scan-heavy.md`             | Large project (6-phase)                     |
| `.codetour/prompts/scan-planning.md`          | Doc-only project                            |
| `.codetour/prompts/scan-tour.md`              | Guided tour (end of a first scan)           |
| `.codetour/prompts/scan-quiz.md`              | Repository quiz (end of a first scan)       |
| `.codetour/monorepo.json`                     | Applications and infrastructure of a monorepo |
| `.codetour/prompts/scan-monorepo.md`          | Monorepo scan                               |
| `.codetour/prompts/setup-viewer.md`           | Hosted viewer setup                         |
| `.codetour/scripts/validate-monorepo.mjs`     | Monorepo validator                          |
| `.codetour/prompts/sync.md`                   | Incremental update and backfill             |
| `.codetour/prompts/_schema.md`                | features.json schema                        |
| `.codetour/prompts/_rules.md`                 | MUST / SHOULD / MAY constraints             |
| `.codetour/scripts/validate-features.mjs`     | Validator (run after every write)           |

## Before you act

Tell the user briefly:
1. Which path you'll take (sdd / light / heavy / planning / sync)
2. Why (e.g. "Detected `.specify/` directory → SDD mode")
3. What you'll write (e.g. "Will create features.json with N epics / M features")

Then proceed.

## Cross-platform compatibility

This skill follows the [agentskills.io](https://agentskills.io/) standard and works across Claude Code, Cursor, Codex, Gemini CLI, Copilot, Kiro, and 20+ other AI coding platforms. The `.codetour/` directory is platform-independent.
