# CodeTour · Scan · SDD mode (Spec-Driven Development)

> Prerequisite: the project uses a Spec-Driven Development framework (spec-kit / Trellis / BMAD / Superpowers / Agent OS / Spec Kit Plus, and similar).
> Advantage: **forward-project** from spec / PRD / tasks docs into features.json. Do not read source. Do not reverse-engineer.
> References: `_schema.md`, `_rules.md`

---

## When to use

Any of these directories at the project root (detection priority order):

```
.specify/                 GitHub Spec Kit
.trellis/                 Mindfold Trellis
.bmad-core/ or bmad/      BMAD-METHOD
.agents/skills/           SKILL.md standard (agentskills.io), excluding `.agents/skills/codetour/`
.agent-os/                Builder Methods Agent OS
docs/specs/ + docs/prds/  Common SDD convention
```

Not on this list? If the project still has structured spec/PRD docs (for example `docs/architecture.md` + `docs/prd/*.md`), use this mode.

## Why SDD mode

```
Code scan (scan-light / scan-heavy) → reverse engineering
  - Infer meaning from functions / classes / routes
  - Easy to lose "why"
  - Easy to mistake scaffold code for a business feature

SDD mode → forward projection
  - Read intent from spec / PRD the user already wrote
  - Granularity lines up (task ≈ feature, spec section ≈ epic)
  - Higher accuracy, fewer tokens, more precise refs
```

If the project has both code and SDD docs, **prefer SDD mode**, and fill refs with the matching source files.

## Steps

### Step 0: Confirm output language

Same as `scan.md`: default `manifest.lang` to `en` and write English semantic text unless the user explicitly asks otherwise.

### Step 1: Identify the SDD framework and directory convention

Use the extraction rules for the detected directory:

#### A. spec-kit (`.specify/`)

```
.specify/
├── memory/               Project-level constants (architecture, stack, constraints)
└── specs/<feature-id>/   One directory per feature
    ├── spec.md           Requirements
    ├── plan.md           Technical plan
    └── tasks.md          Implementation task list
```

Extraction:
- `memory/` → infer epic split (business domain / submodule)
- Each `specs/<feature-id>/` → one Feature
  - Top of `spec.md` → feature.name + summary
  - Acceptance criteria / user stories in `spec.md` → steps
  - Ordered tasks in `tasks.md` → extra steps if `spec.md` is thin
  - File paths in `plan.md` → step.refs

#### B. Trellis (`.trellis/`)

```
.trellis/
├── spec/                 Team specs (directories by domain)
├── tasks/<MM-DD-name>/   One directory per task
│   ├── task.json         Metadata (status / branch)
│   ├── prd.md            Requirements
│   ├── implement.jsonl   Implementation context
│   └── check.jsonl       Verification context
├── workspace/            Developer journals
└── workflow.md           Workflow definition
```

Extraction:
- `spec/<domain>/` directory name → Epic (for example `spec/auth/` → "Authentication")
- Each `tasks/<MM-DD-name>/prd.md` → one Feature
  - Top of prd.md → feature.name + summary
  - Steps / phases in prd.md → steps
  - `task.json.status` → tags (active / done / archived)
  - Archived tasks may be kept as historical features (confidence 0.6)

#### C. BMAD-METHOD (`.bmad-core/` or `bmad/`)

```
bmad-core/
├── agents/               BMAD roles (Analyst / PM / Architect / SM / Dev, and others)
├── workflows/
└── stories/<epic>/<story>.md   or docs/stories/

docs/
├── prd.md / brief.md     High-level PRD
├── architecture.md
└── stories/              User stories
```

Extraction:
- Top-level sections of `docs/prd.md` → Epics
- `docs/stories/<epic-id>.<story-id>.md` → Features
  - Story title → feature.name
  - Acceptance criteria → steps
  - Files named in the story → step.refs

#### D. Agent Skills (`.agents/skills/`)

```
.agents/skills/<skill-name>/
└── SKILL.md              YAML frontmatter + Markdown instructions
```

Extraction:
- Each SKILL.md is a **capability**, not necessarily a feature — usually supporting
- Ignore `.agents/skills/codetour/` and leftover `.agents/skills/codesee/`; those are toolkit installs, not product specs
- Use this only when no other SDD source exists: treat each remaining skill as a Feature candidate and ask the user to review

#### E. Generic SDD (`docs/specs/`, `docs/prds/`)

Infer from directory structure. No hard convention.

#### F. Nothing detected

Return to `scan.md` and take the light / heavy / planning path.

### Step 2: Read every spec / PRD

Do not write while reading. Build the global model first.

### Step 3: Produce features.json

In this order:

1. **Epic** — from spec directory structure / top-level doc sections
   - Set `order` (user-journey stage)
   - Optional `importance`

2. **Feature** — one spec directory / one task PRD = one Feature
   - feature.name from the doc title
   - summary from the first paragraph
   - confidence:
     - 1.0: user wrote it explicitly, status=done
     - 0.85: spec is complete, status=in-progress
     - 0.5: title only, status=planned
   - tags:
     - `'planned'`: not implemented yet (status != done, or plan/tasks empty)
     - `'sdd'`: came from an SDD source

3. **Steps + Flow** — from PRD acceptance criteria / tasks / phases
   - Even if the source says "implement module X", rewrite it as an action phrase (see `_rules.md` MUST #4)
   - `flow.kind` is required
   - Handle async / error / branches per `_rules.md` SHOULD

   - `note`: 1-2 sentences per step, taken from the spec: what happens, what it reads or changes, and the outcome

4. **refs** — source files named in spec/plan
   - For implemented features, open the named files only to find the exact `lines` of each step
   - Leave empty if the spec does not name files
   - Do not invent paths

5. **cross_feature** — from spec cross-references or task dependencies
   - Trellis: `task.json` may list dependencies
   - spec-kit: `plan.md` may reference other specs

6. **epic_flow** — user-journey main line between epics
   - Prefer README / overview.md / architecture.md
   - If missing, use a sensible default (Auth → core business → reports/admin)

### Step 4: Record the data source

Add a hint in manifest:

```json
"manifest": {
  "lang": "en",
  "generator": "ai@<model> via SDD/<framework-name>",
  "generated_at": "..."
}
```

The user should be able to see which SDD source produced this file.

## Self-check

- [ ] Every feature traces to a concrete spec/PRD file
- [ ] Every `step.name` is a verb phrase, not "implement X" / "build Y"
- [ ] Every step has a `note` that says more than its name
- [ ] Refs of implemented features have `lines`
- [ ] Every `flow.kind` is filled
- [ ] Confidence is not the same value everywhere
- [ ] `'sdd'` tag is present
- [ ] Unimplemented features are tagged `'planned'`

## Done

1. Write `.codetour/features.json`
2. Run `node .codetour/scripts/validate-features.mjs`
3. Continue with step 3 of `scan.md` (tour and quiz), unless everything is still planned
4. Brief summary:
   - Detected SDD framework / directories
   - N epics / M features from X spec files
   - Which features are planned / which are implemented

## After that

- User changes spec or code → run `sync.md` (scenario B uses git diff; scenario C handles planned → implemented)
- User adds a task/spec → add a feature and fill refs
- Spec deleted → tag the feature `tags: ['deprecated']`; do not delete it

## Hard constraint

**Do not read more source than necessary.** The value of SDD mode is that it does not reverse-engineer. If a spec is missing or weak, **tell the user to fill spec X** instead of reading code to fill the gap. Looking up line numbers in files the spec already names is fine.
