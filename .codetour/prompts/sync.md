# CodeTour · Incremental sync

> Run after every code change. Update `.codetour/features.json` from git diff or from the feature you just finished.
> References: `_schema.md`, `_rules.md`

---

## Monorepos

If `.codetour/monorepo.json` exists, split the sync by application:

1. Find which component's `path` contains each changed file.
2. For each affected application that has `<path>/.codetour/features.json`, run the rest of this prompt against that file:
   - Read and write `<path>/.codetour/features.json` wherever this prompt says `.codetour/features.json`.
   - Keep refs relative to `<path>`.
   - Patch with `node .codetour/scripts/apply-patch.mjs --features <path>/.codetour/features.json`.
   - Validate with `node .codetour/scripts/validate-features.mjs <path>/.codetour/features.json`.
3. Leave applications that are not mapped yet alone, unless the user asks to scan them.
4. If a Compose file, the Aspire AppHost, or a connection between applications changed, update `.codetour/monorepo.json` following steps 1 and 2 of `scan-monorepo.md`. Keep existing ids and leave components with `locked: true` unchanged.
5. Finish with `node .codetour/scripts/validate-monorepo.mjs`.

## Choose a scenario

Pick a strategy from the current `features.json` state:

### Scenario A: Greenfield (`features.json` is empty or has only a few features)

You just helped the user finish a new feature. You do not need a diff — you know what you wrote.

1. Add the finished work as a new feature
2. If it is a new business domain, add an Epic
3. If it relates to existing features, add `cross_feature`
4. Update `epic_flow` if the epic structure changed

Advantage: you just wrote the code, so step grain and refs can be accurate to the line.

### Scenario B: Change an existing project

1. Read `.codetour/features.json` (use `manifest.lang` for output language)
2. Read `git diff HEAD~1` (or `git status` + `git diff`)
3. Infer affected features/steps
4. Write the smallest change

### Scenario C: Planning → implementation

**Trigger (all must be true)**:

1. `features.json` has a feature tagged `planned`
2. Code **you actually wrote or changed in this task** (in `git status` / `git diff`, or in this turn) implements that feature. Planned features usually have no refs yet, so compare your changes with the feature's name, summary and steps

**Hard constraints**:

- Do not upgrade a feature just because a refs file "happens to exist" — another agent may be implementing it
- Do not bulk-upgrade every planned feature — only the ones **this task** implemented
- The test is "did I implement this in this task?", not "does a file for it exist?"
- If unsure, leave it `planned`

**Upgrade actions** (only for features that meet the conditions):

1. Remove `'planned'` from `tags` (keep other tags)
2. Fill real refs (pointing at the code you just wrote)
3. Raise confidence from 0.3 to a sensible value (0.9+ for simple CRUD)
4. Refine coarse steps (3-6 → 5-10)
5. Add error branches that planning mode was allowed to skip

Unimplemented / out-of-scope planned features stay as they are, so the canvas can show implemented vs planned vs someone else's work.

**Multi-agent collaboration**: if you are one of several agents, touch only the features you own. Even if a planned feature's refs files already exist, do not assume it is implemented — another agent may have created a scaffold with no business logic yet. Upgrade only if the code is complete **and** you touched it in this task.

### Scenario D: Backfill

**Trigger**: the user says "backfill codetour", or the graph is sound but lacks step notes, line ranges, a tour, or a quiz.

Nothing in the flow changes. You only add what is missing.

1. Run the validator with `--all`. Its warnings list the steps without a note and the refs without lines
2. Work through one epic at a time. For every step in it:
   - Open the file it refers to and find the code that does this step
   - Add `lines` to each ref. If the step has no ref, add one
   - Write the `note` from what the code does, not from the step name
3. If the code no longer matches the step, fix the step as in Scenario B and mention it in the summary
4. Validate after each epic
5. No `tours` → run `scan-tour.md`. No `quiz` → run `scan-quiz.md`

Leave features with `locked: true` as they are, and list what they are missing. Skip `planned` features.

## Checkpoint protocol (important)

**Problem**: a user task can be large ("implement the whole cart module") and touch 20+ files. If you wait until everything is written before syncing, context is diluted, features are missed, grain drifts, and refs go stale.

**Protocol**: split large tasks into checkpoints. **Sync as soon as each logical closure is done.**

### What is a "logical closure"

A user-visible, independently verifiable slice. Examples:
- "Add cart API + table + frontend button" = 1 closure
- "The place-order step of checkout" = 1 closure
- "The whole cart module" = too big; split it
- "Database schema is done" = not enough; it cannot be verified on its own

### Flow

```
Task starts
  ↓
Implement closure 1 (write code + self-test)
  ↓
[checkpoint 1] sync features.json, add this feature
  ↓
Implement closure 2
  ↓
[checkpoint 2] sync features.json
  ↓
... continue until the task is done
  ↓
[final audit] overall consistency check
```

### Final audit

When the task is done, **do not reply "done" yet**. Audit first:

1. **Coverage**: did every user-visible capability from this task land in features.json? What is missing?
2. **Relations**: are there missing `cross_feature` links among new features, or between new and old features?
3. **epic_flow**: did this task change the user-journey main line? Does epic_flow need an update?
4. **Notes and refs**: does every new or changed step have a note? Do its `lines` still match the code after your last edit?
5. **Validator**: `node .codetour/scripts/validate-features.mjs`; errors must be 0
6. **Summary**: tell the user checkpoint count / total features / whether every feature passed validation

### When to skip checkpoints

- The task is small (one file, one feature tweak) → final audit is enough
- Style / refactor / rename only → no sync, except to correct paths and `lines` of code that moved
- The user explicitly says "finish everything, then update once" → follow the user

## Shared constraints

- **Touch only affected features**; leave the rest unchanged
- **Touch only features whose code this task actually changed** — do not assume a refs file belongs to you because it exists
- **Do not change `locked: true` features** (ask the user to review)
- **Do not rename existing ids** (deprecate with `tags: ['deprecated']`)
- New features use `provenance: 'ai'`
- `step.name` must be a verb phrase in `manifest.lang` (see `_rules.md` MUST #4)
- `flow.kind` is required (MUST #2)
- Every step you add or change has a `note` and refs with `lines` (see `_schema.md`)
- **Moved code**: when an edit shifts lines in a file, correct the `lines` of every step that cites that file, also in features you did not otherwise touch. This does not count as changing the feature
- Async → `async`; branch → `conditional`; failure → `error`

## Maintain epic_flow

Update epic_flow when epics are added/removed or the main line changes.
Prefer `next`. `note` is required and uses `manifest.lang`.
Do not rewrite the whole epic_flow for a small change.

## Maintain tours (if the file has a tours field)

When you delete/rename an epic or feature, check `tours[].steps[].focus`:

- Deleted feature has a same-kind replacement → point focus at the replacement
- The whole step loses meaning → delete that step (keep 6-10 steps; merge neighboring narrative if needed)
- A change makes a step's gap/reveal wrong → rewrite that copy

The validator reports broken focus refs as errors. Self-check before validating.
Do not rewrite the whole tour for a small change — fix only the affected steps.

If the file has no `tours` and at least 5 implemented features, run `scan-tour.md` once.

## Maintain the quiz

Follow "Keeping a quiz up to date" in `scan-quiz.md`:

- Behavior behind a question changed → fix the question, answer, or explanation and keep its id
- A cited feature or step is gone → move the ref or delete the question
- New feature → add about 2 questions

If the file has no `quiz` and at least 5 implemented features, run `scan-quiz.md` once.
The validator reports broken quiz refs as errors.

## Output protocol (prefer incremental patch / full rewrite as fallback)

There are two ways to write features.json. **Default to mode A** — fewer tokens, fewer errors, reversible. Fall back to mode B on failure.

### Mode A: Incremental patch (recommended)

Use when features.json already exists (almost every sync).

1. Think in diffs: which features / steps / flow / cross_feature entries will you add / change / delete this turn?
2. Write an [RFC 6902 JSON Patch](https://www.rfc-editor.org/rfc/rfc6902) array to `.codetour/cache/sync-patch.json`:

   ```json
   [
     { "op": "add", "path": "/features/-", "value": { complete new feature } },
     { "op": "replace", "path": "/features/3/confidence", "value": 0.95 },
     { "op": "replace", "path": "/features/3/steps/1/refs/0/lines", "value": [40, 58] },
     { "op": "add", "path": "/quiz/-", "value": { complete new question } },
     { "op": "add", "path": "/features/7/tags", "value": ["deprecated"] }
   ]
   ```

3. Run `node .codetour/scripts/apply-patch.mjs`:
   - The first stdout line is machine-readable JSON status
   - Exit code 0 → patch applied; go to step 4
   - Exit code 1 → read `failedOpIndex` / `failedOp` / `error`; fix the patch and retry (at most 2 times) → still failing, fall back to mode B
4. Run `node .codetour/scripts/validate-features.mjs`:
   - Exit code 0 → done
   - Exit code 1 → fix the problem (edit features.json directly; it is already valid JSON)

**JSON Patch quick reference**:

```
| op       | path                              | Use
|----------|-----------------------------------|---------------------------------
| add      | /features/-                        | append a feature
| add      | /features/3/steps/-                | append a step to the 4th feature
| add      | /features/3/tags/-                 | add a tag
| replace  | /features/3/confidence             | change a field
| replace  | /features/3/steps/2/name           | change a step name
| remove   | /features/3/steps/2                | delete a step whose code is gone
| remove   | /epic_flow/2                       | delete the 3rd epic_flow
| test     | /features/3/id, value: "f-login"   | assert (catch a wrong path)
```

Paths use array indexes, not ids. `/features/-` appends to the end.

### Mode B: Full rewrite (fallback / large change)

Use when:

- Mode A failed 2+ times (bad patch or schema change)
- This sync changes ≥ 50% of existing features (rewrite a whole epic, and similar)
- First scan (no old file to patch)

Overwrite `.codetour/features.json`, then run the validator.

### Done criteria

Whether you used mode A or B, **before** you tell the user "done":

1. `manifest.generated_at` is the current time. The staleness hook compares git history with it
2. Validator exit code 0
3. Change summary: added N / changed N / deprecated N / planned → implemented N, plus tour and quiz changes

## Edge cases

- Style / refactor only: leave the flow alone. If cited code moved, correct its path and `lines`; otherwise do not change features.json, and say it was not a semantic change
- Touches several features: update each (several ops in the patch array)
- New file not wired in: do not add it; mention it in the summary
- Feature code deleted: tag `deprecated`; do not delete the feature
