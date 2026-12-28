# CodeTour · Scan mode

> Run this the first time a project is connected. It produces `.codetour/features.json`.

---

## Goal

Describe the project's feature flow from the **user / business** point of view.

> Analogy: if a feature is "scrambled eggs with tomatoes", write "prep → crack eggs → heat oil → stir-fry → season → plate", not "`prepare()` calls `slice()`".

## Tool strategy

Use the IDE's built-in code exploration. This prompt tells you **what to find and what to produce**, not how to search.

## Step 0: Confirm output language

This toolkit is English-only. Write semantic text (step.name, epic_flow.note, summary, note, and every other human-readable field) in English.

Write this into `features.json`:

```json
"manifest": {
  "lang": "en",
  ...
}
```

If a user of an installed target project explicitly asks for another language, honor that request and set `manifest.lang` to match. The default is English.

## Before step 1: Detect a monorepo

Skip this check when you are scanning one application inside a monorepo.

Look for signs that the repository holds several running parts:

- Two or more separately deployable applications or services
- A Docker Compose file (`compose.yaml`, `docker-compose*.yml`)
- An Aspire AppHost (`*.AppHost`, `AppHost.cs`, `Aspire.Hosting`)

If you find any, tell the user what you found and ask whether to map the repository as a monorepo. If they agree, or they already asked for a monorepo:
→ Read and run `.codetour/prompts/scan-monorepo.md`

Otherwise continue below.

## Before step 1: Detect an SDD framework

Before the size check, detect whether the project uses a **Spec-Driven Development** framework. If it does, **prefer SDD mode**: consume spec/PRD docs, do not read source, accuracy is higher.

Check the target project root:

| Directory | Framework |
| --- | --- |
| `.specify/` | GitHub Spec Kit |
| `.trellis/` | Mindfold Trellis |
| `.bmad-core/` or `bmad/` | BMAD-METHOD |
| `.agents/skills/` | SKILL.md standard (agentskills.io), **excluding** CodeTour's own skill |
| `.agent-os/` | Builder Methods Agent OS |
| `docs/specs/` + PRD | Common SDD convention |

Ignore `.agents/skills/codetour/` and a leftover `.agents/skills/codesee/`. Those directories are installed by this toolkit and do not make a project SDD.

A directory hit is not enough by itself. Enter SDD mode only when the project also has genuine spec/PRD documents (for example files under `.specify/`, `docs/specs/`, or a PRD). If the only hit is the toolkit skill, or a framework directory has no spec/PRD source, continue with the size check and use light, heavy, or planning mode.

**Genuine spec/PRD hit → SDD mode**:
→ Read and run `.codetour/prompts/scan-sdd.md`

**No hit → continue with the size check**.

Tell the user which SDD framework you detected, then start.

## Step 1: Size check

Read README, package.json/pyproject.toml, and the top-level directories:

| Dimension | Light | Heavy |
| --- | --- | --- |
| Source files | < 100 | ≥ 100 |
| Submodules / packages | 1-3 | ≥ 4 or multi-service |
| Routes / endpoints | < 30 | ≥ 30 |
| Business domains | 1-3 | ≥ 4 |

Any 2 heavy hits → heavy mode.

**Special case: docs-only / planning project**

If the project has almost no code (only README, design docs, requirements, or a scaffold), use **planning mode** instead of light/heavy.

Treat the project as planning if any of these is true:
- No source files, or fewer than 5 source files and they are config/entry only
- Business logic is empty; docs only describe what to build
- The user says the project has not started coding

## Step 2: Run

- **SDD project** (detected above) → `.codetour/prompts/scan-sdd.md`
- **Planning project** → read and run `.codetour/prompts/scan-planning.md`
- **Light** → read and run `.codetour/prompts/scan-light.md`
- **Heavy** → read and run `.codetour/prompts/scan-heavy.md`

**Tell the user which mode you chose** before you start.

## Step 3: Add the tour and the quiz

Do this once the graph passes validation. Skip it in planning mode, or when the user asked for the graph only.

1. Read and run `.codetour/prompts/scan-tour.md`
2. Read and run `.codetour/prompts/scan-quiz.md`
3. Run the validator again

A first scan is complete only when every step has a `note` and line ranges, and the file has `tours` and `quiz`.

## Graph exists, but is thin

If `features.json` is already there and only lacks notes, line ranges, a tour, or a quiz, do not scan again. Run the **Backfill** scenario in `.codetour/prompts/sync.md`.

## Reference files

- Schema + enums + example: `.codetour/prompts/_schema.md`
- Rules (MUST / SHOULD / MAY): `.codetour/prompts/_rules.md`

## Write location

```
.codetour/features.json
```
