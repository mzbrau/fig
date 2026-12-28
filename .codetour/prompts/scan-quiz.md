# CodeTour · Quiz generation

> Runs after a scan has produced a valid `features.json`, or when the user asks for a quiz.
> Writes the top-level `quiz` array. The viewer turns it into a quiz about the repository
> that a reader can take for the whole project, one area, or one feature.
> This is separate from the 1-2 predictions inside a tour.

---

## Goal

Someone who answers these questions well could safely change this codebase.
Ask about behavior, consequences, and location. Do not ask about trivia.

Read the code while you write. A question written only from step names tests reading, not understanding.

## Schema

See the Quiz section in `_schema.md`. All text uses the language in `manifest.lang`.

## How many

- About 2 questions per feature
- At least 15 and at most 60 for the whole repository
- Every epic is covered. Core epics get more questions than auxiliary ones
- Skip features tagged `planned` or `deprecated`

## Mix

| Type | Asks | Share |
| --- | --- | --- |
| `flow` | What happens next, and why in that order | ~25% |
| `branch` | What happens when something fails or a condition is not met | ~25% |
| `impact` | What else is affected when this changes | ~20% |
| `location` | Where you would make a given change | ~15% |
| `architecture` | How areas fit together, and why they are split this way | ~15% |

Difficulty: about 30% `easy`, 45% `medium`, 25% `hard`.

- `easy`: answered by the map (which area, which step comes first)
- `medium`: needs the step descriptions or one file
- `hard`: needs several features, an edge case, or a design reason

## Writing a question

1. Pick one thing a newcomer would get wrong. Find it in branches, fallbacks, async work, shared code, and order that matters.
2. Ask it as a situation, not as a definition.
3. Write the right answer from the code. Open the file and check it.
4. Write 2-3 wrong options that someone who half understands the project would choose.
5. Explain why the right answer is right in 1-2 sentences. Mention the most tempting wrong option when that helps.

```
Bad:  "What does the login feature do?"
      (The title answers it.)
Bad:  "What is the timeout in milliseconds?"
      (Trivia. Nobody needs to remember it.)

Good: "The payment provider confirms the same order twice. What happens to the stock?"
      options: ["It is reduced once", "It is reduced twice", "The order is cancelled"]
      explanation: "Each confirmation is stored by its id first, so the second one is recognised and ignored."

Good: "You need to add a new export format. Where do you start?"
      options: ["src/export/formats.ts", "src/export/download.ts", "src/routes/export.ts"]
      explanation: "Formats are registered in formats.ts. The route and the download code read that list."
```

## Hard rules

1. Exactly one option is right. If you can argue for a second one, rewrite the question.
2. 3-4 options. The viewer shuffles them, so never write "all of the above", "both A and B", or refer to an option by position.
3. Options have a similar length and style. The right one must not stand out as the longest.
4. The question must not contain its own answer. Check it against the name of the feature it cites.
5. `refs` is never empty. Cite the most specific thing: `feature-id:step-id`, then a feature id, then an epic id. The viewer uses the first step ref for "Show on map" and "View code".
6. Ids are stable slugs (`q-login-wrong-password`). The viewer remembers results by id.
7. Vary the position of the right answer.
8. After writing, run `node .codetour/scripts/validate-features.mjs`. Errors must be 0.

## Keeping a quiz up to date

- Behavior behind a question changed → fix that question and keep its id
- The question now asks something different → give it a new id
- A cited feature or step is gone → point the ref at its replacement, or delete the question
- New feature → add about 2 questions
- Do not rewrite questions that are still right

## Self-check

- [ ] Every answer was checked against the code
- [ ] No question can be answered from its own wording
- [ ] Wrong options are believable
- [ ] All five types appear, and every epic is covered
- [ ] Validator reports 0 errors
