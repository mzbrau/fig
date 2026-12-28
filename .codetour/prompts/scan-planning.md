# CodeTour · Scan · Planning mode

> Prerequisite: the project is in a docs/planning stage and has no code, or almost none.
> Purpose: turn "what we intend to build" into a feature flow so people and AI can discuss, edit, and align.
> References: `_schema.md`, `_rules.md`

---

## When to use

- Only README, design docs, and requirements; no code yet
- A small scaffold exists, but business logic is not implemented
- The team is doing kickoff, stack choice, or architecture discussion

After this mode, switch to `sync.md` once coding starts.

## Steps

### 1. Read every document

Use IDE tools to read:
- README, CONTRIBUTING, design docs (`DESIGN.md` and similar)
- Requirements, PRD, architecture notes
- Interface contracts (OpenAPI / GraphQL schema, if present)
- TODO / ROADMAP files

### 2. Ask the user if the docs are thin

If the docs cannot support a feature graph, **ask**:
- What problem does this project solve?
- What are the key features?
- What does the user journey look like?

Do not invent features. A planning graph must reflect the user's real intent.

### 3. Draw epics

Follow the light-scan rules:
- 3-6 epics
- `order` is the stage
- Optional `importance`

### 4. Extract features

Write one feature per planned capability. **Coverage matters more than detail**:
- List every user-visible capability
- Write `feature.name` even if the implementation is undecided
- Uncertain features can be listed with `tags: ['planned', 'tbd']`

### 5. Write steps + flow (coarse)

Planning mode allows coarse steps:
- 3-6 steps is enough
- `step.name` is still a verb phrase
- `note`: one sentence on what the step is meant to do, when the docs say so
- `flow.kind` is required; use `next` when unsure
- Error branches can wait until implementation

### 6. Leave refs empty

There is no code yet. Omit `refs` or write an empty array.

After code lands, `sync.md` fills refs.

### 7. cross_feature and epic_flow

Draw these from design intent. This is the most valuable part of planning mode: the canvas shows how features should connect.

### 8. Keep confidence low

Every planning feature:
- `confidence: 0.3` or lower ("design intent only")
- `tags: ['planned']` is required

The canvas should make it obvious that this is a plan, not current reality.

## Required tags

```json
"tags": ["planned"]
```

Optional extras:
- `"tbd"`: even the feature name is unsettled
- `"v1"` / `"v2"`: version planning
- `"deferred"`: postponed

## Self-check

- [ ] Every feature has `tags: ['planned']`
- [ ] Every feature has confidence ≤ 0.3
- [ ] Every `step.name` is a verb phrase
- [ ] Every `flow.kind` is filled
- [ ] refs are empty (no code yet)
- [ ] `epic_flow` covers the user journey

## Done

1. Write `.codetour/features.json`
2. Run `node .codetour/scripts/validate-features.mjs`
3. Brief summary: N epics / M features / which features still need a clearer definition

No tour or quiz yet: there is nothing to walk through or to ask about. `sync.md` adds them once features are implemented.

## After that

When the user starts coding:
- After each finished feature, run `sync.md`
- Sync removes `planned`, fills refs, and raises confidence
- Unimplemented features stay `planned`, so the canvas can show implemented vs planned
