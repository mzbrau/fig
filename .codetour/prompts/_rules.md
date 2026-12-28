# Rules reference (constraint levels)

> MUST = breaking this crashes the canvas or makes the data unusable
> SHOULD = breaking this lowers quality but does not crash
> MAY = optional improvement

---

## MUST (hard constraints)

1. **Do not invent enum values.** Use only the values listed in `_schema.md`. When unsure, use the fallback (`role=other`, `trigger=unknown`, `flow=next`).
2. **`flow.kind` is required.** Do not omit it or leave it undefined.
3. **`epic_flow.note` is required.** Write a semantic phrase in the language set by `manifest.lang`. Do not write technical tokens.
4. **`step.name` must be a verb phrase in the user-specified language** (`manifest.lang`, default English). Forbidden: code identifiers, function-call form, copied event names, "Call X" followed by a code identifier.
5. **Do not modify a feature with `locked: true`.**
6. **Do not rename existing ids.** Deprecate with `tags: ['deprecated']`.
7. **Run `validate-features.mjs` after writing.** Exit code 1 must be fixed.

## SHOULD (quality constraints)

1. **Every feature with external input should consider at least one error branch.**
2. **Async side effects use `flow.kind=async`:** push / enqueue / WebSocket / fire-and-forget / mutation.
3. **Branches use `conditional` + a `condition` description.**
4. **cross_feature should not be all `triggers`.** If the project has events / data flow / async notification, `kind="flow"` should appear; add `mode="async"` when async.
5. **Do not give every feature the same confidence.** Distinguish by certainty.
6. **`epic.order` is a stage number.** Parallel modules share a stage. Do not increment every epic.
7. **Feature vs component:** ask "Can a user say this in one sentence?" If not, it is a component, not a feature.
8. **Every step has at least one ref, with `lines`.** The viewer opens the file at those lines and marks them. Read the numbers from the file; never estimate them.
9. **Every step has a `note`**: 1-2 plain sentences on what happens, what it reads or changes, and the outcome. It must add something to `step.name`. See "Step notes" in `_schema.md`.
10. **The graph has a tour and a quiz** (`scan-tour.md`, `scan-quiz.md`), except in planning mode.

## MAY (optional improvements)

1. Mark `epic.importance` (core/auxiliary).
2. Mark feature status with `tags` (unverified/future/deprecated).
3. Explain a relation with `cross_feature.note`.

---

## "Call → semantic" counterexamples

| Do not write | Write |
| --- | --- |
| Call bcrypt.compare | Compare password |
| Run SQL select | Look up user |
| Parse body with zod | Validate input |
| await fetch(...) | Call payment gateway |
| setState(...) | Update view state |
| Push tick_advanced | Push progress event |
| Build RECONNECT_BACKOFF_MS | Compute reconnect wait |

---

## Validate command

```bash
node .codetour/scripts/validate-features.mjs
```

Exit codes: 0=pass, 1=errors (must fix), 2=file problem.
