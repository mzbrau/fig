# CodeTour · Tour generation

> Runs at the end of a first scan (`scan.md`, step 3), or when the user asks for a tour.
> `sync.md` keeps an existing tour up to date.
> Purpose: after `features.json` exists and passes validation, write a guided tour into the `tours` field.
> The viewer plays the tour as a step-by-step journey: ask a question → (optional) ask the user to predict →
> reveal the answer, light the nodes, and move the camera. Free exploration unlocks only after the walk.
>
> The user can also ask for one: "generate a tour", "add a tour", or "make a newcomer guide".

---

## What you are writing

You are not writing docs. You are writing a **guide script**. The reader has never seen this project.
After 6-10 steps they should be able to say the system main line in their own words.

Cognitive constraints (these are working-memory limits, not style preferences):

1. **Working memory holds 4±1 chunks.** Light at most 3 nodes per step. Keep the tour to 6-10 steps.
2. **Understanding comes from sequence, not the whole map.** Each reveal should lead into the next gap.
3. **Curiosity is a gap.** Ask first, answer second. Do not reverse that order.
4. **People remember what they generate.** Put a quiz at 1-2 forks.

## Schema

See the Tour section in `_schema.md`. Write into the top-level `tours` array.
All human-facing text uses the language in `manifest.lang`.

## Writing flow

### Step 1: Find the main line

Read epic `order` and `epic_flow`. Find the user-journey main line —
usually 2-4 `importance: core` epics in a causal chain.
Ignore auxiliary epics (they may appear as one step at the end at most).

### Step 2: Write the skeleton step (`steps[0]`, the most important step)

- `focus`: 2-3 core epics on the main line (**epic ids only, no features** —
  an all-epic step plays in Overview, where epic names, summaries, and main-line edges are visible)
- `reveal`: **three-beat main line**, template: "First A (…), then B (…), finally C (…)"

Skeleton step comparison:

```
Bad:  "The system has auth, orders, payment, notifications, and admin."
      (A flat list is not a schema. No direction. Later details have nowhere to hang.)

Good: "Three-beat main line: the user signs in (auth), places an order (orders),
      then money and goods settle (payment). Everything else orbits that line."
      (Order and cause. Later steps know where they belong.)
```

### Step 3: Walk the main line

Each step lights 1-3 features (feature ids), following the skeleton's causal direction.
Write gap first, then reveal:

**`gap` must be a real question** — create "I had not thought of that", not a transition:

```
Bad:  "Next we look at the payment module."     (statement, no gap)
Bad:  "How does payment work?"                  (too vague)
Good: "The order exists but the money is not taken yet — how does the system keep the user from walking away?"
Good: "Does a 40-file app get scanned the same way as a 2,000-file monorepo?"
```

**`reveal` ≤120 characters, with a causal direction**:

```
Bad:  "The payment module handles payment logic, including third-party calls,
      callbacks, and order status updates."     (list, no direction)
Good: "Checkout freezes stock first; the payment callback is what actually decrements it —
      two phases keep goods from disappearing before money arrives."
```

### Step 4: Place quizzes (1-2, no more)

Put them where **intuition is likely wrong**: branches, fallback paths, async behavior, counter-intuitive design.
Do not quiz rote facts ("which of these is a legal step role").

- `options`: 2-3; distractors must be plausible wrong intuitions
- `wrong_note`: one-sentence correction, "You thought X, actually Y — because Z"

```
Good gap: "The code changes every day. Won't this graph be stale tomorrow?"
  options: ["Sync once after all code is done", "Sync after each logical closure", "The user re-scans everything by hand"]
  answer: 1
  wrong_note: "You thought sync waits until the end. The checkpoint protocol keeps the graph within one closure of the code."
```

### Step 5: Closing step

The last step usually lands on quality / fallback features (validation, error handling). Gap shape:
"If the AI, the user, or the network fails, who catches it?" — leave the user with a closed loop.

## Hard rules

1. `focus` may cite only existing epic ids / feature ids (the validator reports broken refs as errors)
2. Each step focus ≤3 nodes
3. The tour is 6-10 steps; the first step must be a skeleton step
4. `gap` must contain a question mark
5. `reveal` ≤120 characters
6. 1-2 quizzes; `answer` is a 0-based index
7. After writing, run `node .codetour/scripts/validate-features.mjs`; errors must be 0

## Self-check

- [ ] Read every gap in order: is it a story with suspense, or a table of contents?
- [ ] Read every reveal in order: can a newcomer retell the main line?
- [ ] Is each quiz distractor a plausible wrong intuition?
- [ ] Does any reveal talk about a feature outside that step's focus?
- [ ] Validator reports 0 errors
