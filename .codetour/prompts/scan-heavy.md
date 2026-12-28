# CodeTour · Scan · Heavy project

> Prerequisite: you already read `scan.md` and classified the project as heavy.
> References: `_schema.md` (schema + example), `_rules.md` (constraint levels)

---

## Overall strategy

```
Phase 1: Build an index (skeleton only)
Phase 2: Deep dive one epic at a time
Phase 3: Cross-feature links + epic_flow
Phase 4: Self-check
Phase 5: Validate
Phase 6: Tour and quiz
```

Before each phase, say what you are about to do. After each phase, say what you did.
If something is uncertain, **ask**. On a heavy project, asking beats guessing.

---

## Phase 1: Build an index

**Read only. Do not write steps/flow yet.**

1. Read README, top-level config, directory structure, and route entries
2. Draw epics (5-12):
   - Set `order` (stage number; parallel modules share a stage)
   - Optionally set `importance`
3. List feature skeletons (id/name/summary/epicId/triggers/tags only; steps=[], flow=[])
4. Write `.codetour/features.json`

Report: N epics, M feature skeletons.

---

## Phase 2: Deep dive

Process one epic at a time. Start with the epics that have the fewest features.

**Rules for this phase** (see `_rules.md`):
- MUST #4: `step.name` is an English verb phrase
- MUST #2: `flow.kind` is required
- SHOULD #1-3: error branches / async / conditional

For each feature:
1. Read the entry → follow dependencies → write steps + flow (action chain, not call chain)
2. 3-10 steps
3. Attach refs (at least 1 per step) with the exact `lines` that do the step
4. Write a `note` for every step: 1-2 plain sentences on what happens, what it reads or changes, and the outcome
5. Update features.json

Write notes and line ranges in this phase, while the file is open. Coming back for them later means reading everything twice.

**Edge cases**:
- Component vs feature: ask "Can a user say this in one sentence?"
- Multi-tab UI: at least one feature per tab
- Shared middleware: do not make it its own feature; repeat the same step name inside each feature
- Client robustness (reconnect, and similar): its own feature

After each epic, report: "epic X done N/N, hard spots: ..."

---

## Phase 3: Cross-feature links + epic_flow

**Rules for this phase**:
- SHOULD #4: cross_feature should not be all `triggers`
- If the project has events / data flow → `flow` links must exist (add `mode="async"` when async)

### cross_feature

Three kinds: `triggers` / `flow` / `depends_on` (v0.2)
- User navigation / active call → `triggers`
- Data/event flow (A produces → B consumes) → `flow`; async uses `mode="async"`
- Infrastructure dependency (must exist first, not necessarily a runtime call) → `depends_on` (1-2 representative links)
- See the cross_feature table in `_schema.md`
- Do not write `publishes` / `subscribes` — they merged into `flow`; direction is `from→to`

### epic_flow

- Draw the main line from the user point of view (3-8 edges)
- Two kinds: `next` (next step in the user journey) / `depends_on` (A needs B to exist first)
- `note` is required; English semantic phrase
- Do not write `enables` — if you mean "A makes B possible", write `B depends_on A`

---

## Phase 4: Self-check

- [ ] Every route has a feature (fill gaps)
- [ ] CLI / scheduled jobs / event consumers are covered
- [ ] Every `step.name` is an English verb phrase
- [ ] Every step has a `note` that says more than its name
- [ ] Every ref has `lines`, read from the file
- [ ] Every `flow.kind` is filled
- [ ] Async edges exist
- [ ] Error branches exist
- [ ] Confidence is not the same value everywhere
- [ ] cross_feature is not all `triggers`
- [ ] Every `epic_flow.note` is filled

---

## Phase 5: Validate

```bash
node .codetour/scripts/validate-features.mjs
```

Exit code 1 → fix and re-run until it passes.

---

## Phase 6: Tour and quiz

Continue with step 3 of `scan.md`. Write quiz questions one epic at a time, so the code is fresh.

Summary: N epics / M features / average K steps / hard spots / uncertain spots.

---

## Token rhythm

- Persist once you have accumulated about 8KB
- Ask when uncertain
- Confirm at the end of each phase before continuing
