# CodeTour · Scan · Light project

> Prerequisite: you already read `scan.md` and classified the project as light.
> References: `_schema.md` (schema + example), `_rules.md` (constraint levels)

---

## Steps

### 1. Read the project end to end

Use IDE tools to read the README, route table, CLI entry, scheduled jobs, and main UI pages.
Build a mental model first. Do not write while you are still reading.

### 2. Draw epics

- 3-6 modules in user language
- Set `order` (stage number; parallel modules share a stage; do not increment every epic)
- Optionally set `importance` (core/auxiliary)

### 3. Extract features

- One endpoint ≈ one feature; split CRUD apart
- Background jobs, timers, event subscribers, CLI commands, and key UI actions all count
- Ask: "Can a user say this in one sentence?" If not, it is a component, not a feature

### 4. Write steps + flow

- 3-10 steps; English verb phrases
- `flow.kind` is required (see `_rules.md` MUST #2)
- Async side effects → `async`; branches → `conditional` + `condition`; failures → `error`
- Every feature with external input should have at least one error branch

### 5. Write notes and attach refs

Do this for each step while its file is open:

- `note`: 1-2 plain sentences on what happens, what it reads or changes, and the outcome
- `refs`: at least one file, with the exact `lines` that do this step

See "Step notes" and "Step refs" in `_schema.md`.

### 6. cross_feature

- Three kinds: `triggers` / `flow` / `depends_on` (v0.2; publishes/subscribes merged into flow)
- User navigation chains use `triggers`
- Data flow / event notification / async side effects → `kind="flow"`; add `mode="async"` when async
- Static dependency (must exist first, not necessarily a runtime call) → `depends_on`
- See the cross_feature table in `_schema.md`

### 7. epic_flow

- Draw the main line between epics from the user point of view (3-8 edges)
- Prefer `next` (next step in the user journey)
- `note` is required; English semantic phrase

### 8. confidence

- ≥ 0.9: simple CRUD
- 0.7-0.85: spans files but is clear
- 0.5-0.7: dynamic / async / cross-thread
- < 0.5: guessed from names only

## Self-check

- [ ] Every `step.name` is an English verb phrase
- [ ] Every step has a `note` that says more than its name
- [ ] Every ref has `lines`, read from the file
- [ ] Every `flow.kind` is filled
- [ ] Async edges exist if the project has async work
- [ ] Error branches exist if there is external input
- [ ] Confidence is not the same value everywhere
- [ ] Every `epic_flow.note` is filled

## Done

1. Write `.codetour/features.json`
2. Run `node .codetour/scripts/validate-features.mjs`; exit code 1 must be fixed
3. Continue with step 3 of `scan.md` (tour and quiz)
4. Brief summary: N epics / M features / hard spots / uncertain spots
