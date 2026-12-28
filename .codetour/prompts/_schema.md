# FCG schema reference

> This file is the single source of truth for `features.json`. Other prompts reference it and do not redefine the schema.

## Top-level structure

```ts
type FeaturesFile = {
  version: '0'
  manifest: { repo?: string; commit?: string; generated_at: string; generator?: string; lang?: string }
  epics: Epic[]
  features: Feature[]
  cross_feature?: CrossFeatureLink[]
  epic_flow?: EpicFlow[]
  tours?: Tour[]
  quiz?: QuizQuestion[]
}
```

> `manifest.lang`: language of semantic text. This toolkit defaults to `"en"`.
> Every human-readable field (name, summary, note, condition, epic_flow.note, tour and quiz text) uses that language.

## Epic

```ts
type Epic = {
  id: string              // slug: 'user', 'order', 'infra'
  name: string            // language from manifest.lang
  summary?: string
  tags?: string[]
  order?: number          // stage number (parallel modules share a stage)
  importance?: 'core' | 'normal' | 'auxiliary'
}
```

## Feature

```ts
type Feature = {
  id: string              // 'f-xxx' prefix
  name: string            // language from manifest.lang, 2-10 words
  summary?: string        // ≤30 words
  epicId?: string
  triggers?: Trigger[]
  steps: Step[]
  flow: Flow[]
  confidence: number      // 0-1
  provenance: 'ai' | 'user'
  locked?: boolean
  tags?: string[]
  updated_at: string      // ISO
}
```

## Nested types

```ts
type Trigger = {
  kind: 'http' | 'cli' | 'cron' | 'event' | 'ui' | 'manual' | 'startup' | 'unknown'
  detail: string
}

type Step = {
  id: string
  name: string            // verb phrase in manifest.lang, 2-8 words
  role: 'input' | 'validation' | 'auth' | 'data-read' | 'data-write'
      | 'compute' | 'transform' | 'side-effect' | 'output' | 'error' | 'other'
  note: string            // SHOULD fill: 1-2 plain sentences, see "Step notes"
  refs?: { file: string; lines?: [number, number] }[]   // SHOULD include lines, see "Step refs"
}

type Flow = {
  from: string            // step.id
  to: string              // step.id
  kind: 'next' | 'async' | 'conditional' | 'loop' | 'error'  // MUST fill
  condition?: string      // SHOULD fill for conditional/loop
}

type CrossFeatureLink = {
  from: string; to: string
  kind: 'triggers' | 'flow' | 'depends_on'
  /** Sync/async nature of a flow link. Optional; missing means sync. */
  mode?: 'sync' | 'async'
  note?: string
}

type EpicFlow = {
  from: string; to: string
  kind: 'next' | 'depends_on'
  note: string            // MUST fill; semantic phrase in manifest.lang
}
```

### Step notes

The viewer shows `note` next to the code when a step is selected. Write 1-2 plain sentences (at most 300 characters) that say:

1. What happens in this step
2. What it reads or changes
3. The outcome, or what the next step gets

```
Bad:  "Validates the input."                       (repeats the step name)
Bad:  "Calls validateBody() with loginSchema."     (reads like code)
Good: "Checks that the email and password are present and well formed.
       A bad request stops here with a 400, before the database is touched."
```

### Step refs

- `file`: path from the project root, with forward slashes
- `lines`: first and last line of the code that **does this step**, 1-based and inclusive
- Take line numbers from the file you have open. Never estimate them
- Prefer the block that does the work over the whole function. 3-60 lines is typical
- Two steps in one function get two different ranges
- A step spread over several places gets several refs, most important first
- Leave `lines` out only when the whole file is the point (a config file, a template)

## Tour (guided walk)

> Design basis: people understand a system by walking a path in order, not by staring at the whole map.
> A tour turns the canvas into a stage that lights up one step at a time: ask a curiosity-gap question (`gap`), then reveal the answer (`reveal`), and ask the user to predict at key forks (`quiz`).

```ts
type Tour = {
  id: string               // slug: 'onboarding'
  title: string            // manifest.lang: "Newcomer tour: how this system runs"
  goal: string             // what the user should be able to answer after finishing
  steps: TourStep[]        // 6-10 steps; the first step must be a skeleton step
}

type TourStep = {
  focus: string[]          // nodes this step lights: epic id or feature id, 1-3
  gap: string              // curiosity-gap question. MUST be a question, not a statement
  reveal: string           // answer narrative, ≤120 characters, with a causal direction
  quiz?: {                 // optional prediction; 1-2 per tour
    options: string[]      // 2-3 options
    answer: number         // correct option index (0-based)
    wrong_note?: string    // one-sentence correction when the guess is wrong
  }
}
```

**Tour hard constraints**:

1. **6-10 steps**. More than 10 overloads working memory. Fewer than 6 cannot cover skeleton + main line.
2. **The first step is a skeleton step**: focus 2-3 core epics; reveal states the system main line in three beats ("first A, then B, finally C"), not a flat list. Later details hang on that frame.
3. **`gap` must be a question**: create the information gap before the answer. "Next is the payment module" is wrong. "The order exists but the money is not taken yet — how does the system keep the user from walking away?" is right.
4. **`focus` refs MUST exist**: epic ids must be in `epics[]`, feature ids must be in `features[]`. Step-level focus is not supported in v1.
   Playback follows the view automatically: a step whose focus is all epics plays in Overview; a step that includes a feature plays in Features. Skeleton steps should list epic ids only.
5. **Order has cause**: each reveal should naturally lead into the next gap, like a chapter hook.
6. **Put quizzes at forks**: branches, fallback paths, async behavior — places where intuition is likely wrong. Do not quiz rote facts.

## Quiz (repository quiz)

> A bank of questions about the whole repository. The reader picks an area, a difficulty, and a length.
> Writing rules: `scan-quiz.md`.

```ts
type QuizQuestion = {
  id: string               // stable slug: 'q-login-wrong-password'; results are remembered by id
  type: 'flow' | 'branch' | 'impact' | 'location' | 'architecture'
  difficulty: 'easy' | 'medium' | 'hard'
  question: string
  options: string[]        // 3-4 options, exactly one right; the viewer shuffles them
  answer: number           // index of the right option (0-based)
  explanation: string      // 1-2 sentences: why it is right
  refs: string[]           // epic id, feature id, or 'feature-id:step-id'; at least one
}
```

## Enum quick reference

```
trigger.kind:   http | cli | cron | event | ui | manual | startup | unknown
step.role:      input | validation | auth | data-read | data-write | compute | transform | side-effect | output | error | other
flow.kind:      next | async | conditional | loop | error
cross.kind:     triggers | flow | depends_on
cross.mode:     sync | async   (optional, flow only)
epic_flow.kind: next | depends_on
tour.steps:     6-10 steps; step.focus cites an epic id or feature id
quiz.type:      flow | branch | impact | location | architecture
quiz.difficulty: easy | medium | hard
importance:     core | normal | auxiliary
provenance:     ai | user
```

## Common mapping mistakes

```
| You meant                         | Correct value |
| --------------------------------- | ------------- |
| Business compute / algorithm      | role = 'compute' |
| Init / cleanup                    | role = 'other' |
| WebSocket / SSE                   | trigger = 'http' |
| App startup                       | trigger = 'startup' |
| Internal trigger                  | trigger = 'event' |
| Unsure                            | trigger = 'unknown' |
| Publish event / subscribe event   | cross.kind = 'flow' |
| WebSocket push                    | cross.kind = 'flow' + mode = 'async' |
| Unlock / make X possible          | epic_flow A enables B → rewrite as B depends_on A |
```

## cross_feature kinds (v0.2)

```
| Kind       | When to use                                              | Example |
| ---------- | -------------------------------------------------------- | ------- |
| triggers   | A user/external action actively starts another feature   | Login then open home / Save triggers sync |
| flow       | A produces data/events → B consumes them (sync or async) | Listing succeeds → list updates / payment callback → ship notice |
| depends_on | Static dependency: B must exist before A can work        | Business features depend on auth / cache middleware |
```

**Key rules**:
- `flow` uses `from→to` to say who is the source and who consumes — do not write symmetric publishes / subscribes edges
- Async side effects (queue, WebSocket push, fire-and-forget) must be `kind: 'flow'` + `mode: 'async'`
- Prefer `triggers` for the **user-journey main line**; everything else is `flow` or `depends_on`
- Do not use `publishes` / `subscribes` / `enables` (v0.1 legacy; the loader migrates them, but write the new values)

## Full example (2 features)

The second feature is shortened. In a real file every step has `note` and `refs`.

```json
{
  "version": "0",
  "manifest": { "repo": "example", "generated_at": "2026-05-15T00:00:00Z", "generator": "ai@claude", "lang": "en" },
  "epics": [
    { "id": "auth", "name": "Authentication", "order": 0, "importance": "normal" },
    { "id": "order", "name": "Orders", "order": 1, "importance": "core" }
  ],
  "features": [
    {
      "id": "f-login", "name": "User login", "epicId": "auth",
      "triggers": [{ "kind": "http", "detail": "POST /api/login" }],
      "steps": [
        { "id": "input", "name": "Receive request", "role": "input",
          "note": "Takes the email and password from the login form and passes them on unchanged.",
          "refs": [{ "file": "src/auth/login.ts", "lines": [12, 18] }] },
        { "id": "find", "name": "Look up user", "role": "data-read",
          "note": "Finds the account by email. An unknown email continues with an empty account, so the reply does not reveal which emails exist.",
          "refs": [{ "file": "src/auth/login.ts", "lines": [20, 27] }] },
        { "id": "verify", "name": "Compare password", "role": "auth",
          "note": "Compares the typed password with the stored hash. The result decides between issuing a token and refusing.",
          "refs": [{ "file": "src/auth/password.ts", "lines": [8, 21] }] },
        { "id": "token", "name": "Issue token", "role": "compute",
          "note": "Creates a signed token with the user id that is valid for one hour.",
          "refs": [{ "file": "src/auth/token.ts", "lines": [5, 16] }] },
        { "id": "ok", "name": "Return token", "role": "output",
          "note": "Sends the token back as a cookie, and the browser is signed in.",
          "refs": [{ "file": "src/auth/login.ts", "lines": [34, 38] }] },
        { "id": "fail", "name": "Return auth failure", "role": "error",
          "note": "Answers with a 401 and the same message for a wrong email and a wrong password.",
          "refs": [{ "file": "src/auth/login.ts", "lines": [29, 32] }] }
      ],
      "flow": [
        { "from": "input", "to": "find", "kind": "next" },
        { "from": "find", "to": "verify", "kind": "next" },
        { "from": "verify", "to": "token", "kind": "conditional", "condition": "password matches" },
        { "from": "verify", "to": "fail", "kind": "conditional", "condition": "password wrong" },
        { "from": "token", "to": "ok", "kind": "next" }
      ],
      "confidence": 0.95, "provenance": "ai", "updated_at": "2026-05-15T00:00:00Z"
    },
    {
      "id": "f-checkout", "name": "Place order", "epicId": "order",
      "triggers": [{ "kind": "http", "detail": "POST /api/orders" }],
      "steps": [
        { "id": "input", "name": "Receive order", "role": "input" },
        { "id": "calc", "name": "Compute total", "role": "compute" },
        { "id": "save", "name": "Create order", "role": "data-write" },
        { "id": "pay", "name": "Call payment", "role": "side-effect" },
        { "id": "ok", "name": "Return order id", "role": "output" }
      ],
      "flow": [
        { "from": "input", "to": "calc", "kind": "next" },
        { "from": "calc", "to": "save", "kind": "next" },
        { "from": "save", "to": "pay", "kind": "next" },
        { "from": "pay", "to": "ok", "kind": "async" }
      ],
      "confidence": 0.85, "provenance": "ai", "updated_at": "2026-05-15T00:00:00Z"
    }
  ],
  "cross_feature": [
    { "from": "f-login", "to": "f-checkout", "kind": "triggers", "note": "Checkout requires login" }
  ],
  "epic_flow": [
    { "from": "auth", "to": "order", "kind": "next", "note": "Login opens the order flow" }
  ],
  "quiz": [
    {
      "id": "q-login-unknown-email", "type": "branch", "difficulty": "medium",
      "question": "Someone tries to sign in with an email that has no account. What do they see?",
      "options": ["The same message as for a wrong password", "A message that the account does not exist", "The sign-up form"],
      "answer": 0,
      "explanation": "Both cases end in the same refusal, so nobody can find out which emails are registered.",
      "refs": ["f-login:fail"]
    }
  ]
}
```

## Monorepo (`monorepo.json`)

A repository is a monorepo when `.codetour/monorepo.json` exists at its root. Each mapped application keeps an ordinary graph in `<path>/.codetour/features.json`, whose refs are relative to `<path>`.

```ts
type MonorepoFile = {
  version: '0'
  manifest: { repo?: string; commit?: string; generated_at: string; generator?: string; lang?: string }
  components: MonorepoComponent[]
  relations: MonorepoRelation[]
}

type MonorepoComponent = {
  id: string              // slug
  name: string
  summary?: string
  kind: 'app' | 'service' | 'database' | 'cache' | 'queue' | 'storage' | 'external' | 'other'
  path?: string           // folder relative to the repository root; app and service only
  image?: string          // container image, e.g. 'postgres:16'
  refs?: SourceRef[]      // where it is defined (Compose or Aspire); relative to the repository root
  locked?: boolean
  tags?: string[]
}

type MonorepoRelation = {
  from: string            // component id
  to: string              // component id
  kind: 'calls' | 'reads' | 'writes' | 'publishes' | 'subscribes' | 'depends_on'
  note?: string
}
```

`from` is the component that acts: `api writes orders-db`, `worker subscribes events`.

```json
{
  "version": "0",
  "manifest": { "repo": "shop", "generated_at": "2026-01-01T00:00:00Z", "lang": "en" },
  "components": [
    { "id": "web", "name": "Storefront", "kind": "app", "path": "apps/web", "summary": "Customer shopping site" },
    { "id": "api", "name": "Orders API", "kind": "service", "path": "services/orders", "summary": "Takes and tracks orders" },
    { "id": "db", "name": "Orders database", "kind": "database", "image": "postgres:16", "refs": [{ "file": "compose.yaml", "lines": [20, 28] }] }
  ],
  "relations": [
    { "from": "web", "to": "api", "kind": "calls", "note": "Places orders" },
    { "from": "api", "to": "db", "kind": "writes", "note": "Stores orders" }
  ]
}
```
