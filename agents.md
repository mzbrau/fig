# Agents Guide

## Solution overview
- Fig is a .NET 11 microservices configuration management solution.
- Projects live under src/ (API, web, client, common, hosting, integrations, tools, tests).
- Examples and documentation live under examples/ and doc/.

## JSON serialization guidance
- Prefer Newtonsoft.Json over System.Text.Json throughout the solution.
- Use shared settings from Fig.Common.NetStandard.Json (e.g., JsonSettings) when applicable to keep compatibility with existing contracts and the .NET Standard client.
- Avoid introducing System.Text.Json usage in new code.
- **TypeNameHandling.Objects is required** for API controllers (default), `JsonSettings.FigDefault` / `FigHttp`, and Fig.Client HTTP. Do **not** use `TypeNameHandling.Auto` on shared or HTTP settings — Auto emits `$type` for LINQ iterators assigned to `IEnumerable` properties (e.g. deferred changes) and breaks clients.
- **Exception — `GET /clients` only:** use [`FigWebLoadJsonSettings`](src/common/Fig.Contracts/Json/FigWebLoadJsonSettings.cs) (`TypeNameHandling.None` + [`SettingValueCompactJsonConverter`](src/common/Fig.Contracts/Json/SettingValueCompactJsonConverter.cs)) for Fig.Web / Fig.Mcp load. Polymorphic `SettingValueBaseDataContract` values use short `t`/`v` discriminators instead of `$type`. Do not apply this dialect to Fig.Client register/get-settings.
- Keep `FigSerializationBinder` allow-listing for TypeNameHandling deserialize paths.

## Notes for changes
- API Newtonsoft settings must stay consistent with the client and shared contracts (`TypeNameHandling.Objects` + binder), except the documented `GET /clients` FigWebLoad path.
- For user-provided JSON, use safe JsonSerializerSettings (`TypeNameHandling.None` or whitelisted binders as needed).

## Stryker / report Razor stubs
- Mutation testing sets `STRYKER_RUNNING=1`. Under that flag, Fig.Api disables Razor compilation (the .NET 11 Razor source generator cannot load in Stryker) and compiles type stubs instead.
- When adding a report `.razor` view under `src/api/Fig.Api/Reports/Rendering/`, also add a matching stub class in [`src/api/Fig.Api/Reports/StrykerStubs/RazorComponentStubs.cs`](src/api/Fig.Api/Reports/StrykerStubs/RazorComponentStubs.cs) (same name and namespace as the generated component).
- Smoke-check before pushing report UI changes: `STRYKER_RUNNING=1 dotnet build src/api/Fig.Api/Fig.Api.csproj -c Release`.

## Testing Strategy

Fig uses a layered testing strategy. Different types of tests exist for different purposes, and they should complement rather than replace one another. When adding tests, think about *why* a test belongs at a particular level instead of adding tests indiscriminately.

### API Tests (Highest Priority)

The API is the primary integration point for the application.

Whenever functionality is added or modified, comprehensive API tests should normally be added. These tests should exercise behaviour through the public API and provide confidence that the system continues to function correctly after changes.

API tests should verify:

- successful (happy path) behaviour
- validation
- authorisation/security
- error handling
- business rules
- persistence
- interactions between components

The API test suite should be considered the main regression safety net for the product.

### Unit Tests

Unit tests remain essential even when API tests exist.

They should focus on:

- business logic in isolation
- algorithms
- edge cases
- null handling
- invalid inputs
- exceptional conditions
- behaviour that would be difficult or cumbersome to exercise through API tests

Unit tests should execute quickly and provide precise failure information.

They are especially important in the Client and Web projects where there is less integration-style coverage than the API.

Developers should generally add unit tests whenever introducing non-trivial logic.

### Client and Web Testing

The Client and Web applications should have good unit test coverage.

Since these projects are not exercised as comprehensively through API tests, unit tests become more important for:

- UI state management
- view models
- client-side services
- JavaScript interop wrappers
- helper classes
- data transformation logic

Avoid relying solely on manual testing for client-side behaviour.

### End-to-End (Playwright) Tests

Playwright tests exist to verify that complete user workflows function correctly.

These tests should intentionally remain relatively small in number because they are:

- slower
- more expensive to execute
- potentially more brittle than lower-level tests

Use Playwright to validate:

- critical user journeys
- application startup
- authentication
- navigation
- integration between major components
- browser-specific behaviour

Avoid using Playwright to exhaustively test business rules that can be covered more reliably by API or unit tests.

### Choosing the Right Test

When implementing a feature, think in terms of the testing pyramid.

Typically:

- add or update API tests for externally observable behaviour
- add unit tests for new logic and edge cases
- add Playwright tests only if the change affects an important end-to-end workflow

Most features should result in API tests and unit tests. Only user-visible workflows generally require Playwright coverage.

### General Principles

- Tests should be deterministic and independent.
- Tests should avoid unnecessary duplication while providing confidence at the appropriate level.
- Fast-running tests are preferred where they provide equivalent confidence.
- Every bug fix should ideally include a regression test at the most appropriate level.
- When deciding where a test belongs, favour the lowest level that can effectively verify the behaviour.

<!-- BEGIN: CodeTour integration -->
## CodeTour feature graph

This project uses CodeTour to show feature logic as a semantic flow graph.
The data lives in `.codetour/features.json`. You (the AI) maintain it.

### Triggers

**Trigger 1: First scan**
If `.codetour/features.json` is missing or has no `version` field, and there is no `.codetour/monorepo.json`:
→ Run `.codetour/prompts/scan.md` (it routes to monorepo / light / heavy / planning / SDD, then adds a tour and a quiz)

**Trigger 2: After every code change**
After you finish a change, before you reply:
→ Run `.codetour/prompts/sync.md` (it also keeps step notes, line ranges, the tour, and the quiz up to date)

Skip when the change is style/refactor/rename only (but correct paths and line ranges of code that moved), or the user asked you to skip.

**Trigger 3: Explicit user request**
"Refresh the feature graph", "update codetour", "scan the project" → follow the strategy above.

**Trigger 4: Fill in or redo one part**
"Backfill codetour" → run the Backfill scenario in `.codetour/prompts/sync.md` (notes, line ranges, and a missing tour or quiz)
"Generate a tour" → run `.codetour/prompts/scan-tour.md`
"Generate a quiz" → run `.codetour/prompts/scan-quiz.md`
"Scan application X" in a monorepo → run the application step in `.codetour/prompts/scan-monorepo.md`

**Trigger 5: Hosted viewer setup**
If `.codetour/viewer.json` has `setup: "pending"`:
→ Run `.codetour/prompts/setup-viewer.md` to connect the viewer to a docs site or GitHub Pages

### Project stage

CodeTour supports four stages:

- **SDD project** (`.specify/` / `.trellis/` / `.bmad-core/` / non-toolkit `.agents/skills/` and similar, with genuine spec/PRD docs) → `scan.md` routes to `scan-sdd.md` and **consumes spec/PRD docs**, not source (most accurate, fewest tokens). Ignore `.agents/skills/codetour/`.
- **Planning stage** (docs only, no code) → `scan.md` routes to `scan-planning.md` and writes a planning graph; every feature is tagged `planned`
- **Implementation stage** (code exists) → `scan.md` routes to light/heavy and writes the real graph
- **Mixed stage** (partly implemented) → `sync.md` upgrades `planned` features that this turn actually implemented

### Checkpoint protocol (important)

Large tasks (5+ files) must be split into checkpoints. **Sync after each logical closure.** Do not wait until the whole task is done.

- A logical closure is a user-visible, independently verifiable slice (for example "add cart API + table + button")
- Flow: implement closure 1 → sync → implement closure 2 → sync → ... → final integrity check
- After everything is done, check coverage / relations / epic_flow / refs / validator

See the Checkpoint protocol section in `.codetour/prompts/sync.md`.

### Core constraints

- Do not modify files under `.codetour/prompts/` or `.codetour/scripts/`
- Do not modify a feature with `locked: true`
- Do not rename existing ids (deprecate with `tags: ['deprecated']`)
- Do not skip validation
- `step.name` must be a verb phrase in the language set by `manifest.lang` (default English)
- `flow.kind` is required
- Every step has a `note` (1-2 plain sentences) and refs with exact `lines`
- After writing, run `node .codetour/scripts/validate-features.mjs`; exit code 1 must be fixed

### Reference files

- Schema + example: `.codetour/prompts/_schema.md`
- Rules: `.codetour/prompts/_rules.md`
- Scan: `.codetour/prompts/scan.md`
- Monorepo: `.codetour/prompts/scan-monorepo.md` (data in `.codetour/monorepo.json`, checked by `.codetour/scripts/validate-monorepo.mjs`)
- Hosted viewer: `.codetour/prompts/setup-viewer.md`
- Sync: `.codetour/prompts/sync.md`
- Tour: `.codetour/prompts/scan-tour.md`
- Quiz: `.codetour/prompts/scan-quiz.md`
- Validator: `.codetour/scripts/validate-features.mjs`
- Incremental patch: `.codetour/scripts/apply-patch.mjs` (preferred sync output)
- Data: `.codetour/features.json`
- Hooks (optional reminders): `.codetour/hooks/README.md`

> Before you scan or sync, tell the user what you are about to do.
<!-- END: CodeTour integration -->
