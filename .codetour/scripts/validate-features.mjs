#!/usr/bin/env node
// CodeTour · features.json validator
//
// Check that .codetour/features.json matches the FCG schema.
// Does not judge business semantics (step order, missing features). That is a human review.
//
// Usage:
//   node .codetour/scripts/validate-features.mjs                   # default .codetour/features.json
//   node .codetour/scripts/validate-features.mjs path/to/features.json
//   node .codetour/scripts/validate-features.mjs --strict          # warnings fail the run
//   node .codetour/scripts/validate-features.mjs --all             # list every step in a warning
//   node .codetour/scripts/validate-features.mjs --root <dir>      # project root for checking step refs
//
// Exit codes:
//   0  pass (warnings allowed)
//   1  errors, must fix
//   2  file missing / JSON parse failed
//
// Design: zero-deps, single file, run with node.

import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

/* --------------------------------- enums --------------------------------- */

const TRIGGER_KINDS = [
  'http', 'cli', 'cron', 'event', 'ui', 'manual', 'startup', 'unknown',
]
const STEP_ROLES = [
  'input', 'validation', 'auth',
  'data-read', 'data-write',
  'compute', 'transform',
  'side-effect', 'output', 'error', 'other',
]
const FLOW_KINDS = ['next', 'async', 'conditional', 'loop', 'error']
const CROSS_KINDS = ['triggers', 'flow', 'depends_on']
// v0.1 legacy enums: warn and migrate, do not fail (loader converts them)
const CROSS_KINDS_LEGACY = ['publishes', 'subscribes']
const CROSS_MODES = ['sync', 'async']
const PROVENANCES = ['ai', 'user']
const QUIZ_TYPES = ['flow', 'branch', 'impact', 'location', 'architecture']
const QUIZ_DIFFICULTIES = ['easy', 'medium', 'hard']

/* --------------------------------- helpers ------------------------------- */

const isString = (x) => typeof x === 'string'
const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
const isArray = Array.isArray
const isNumber = (x) => typeof x === 'number' && Number.isFinite(x)
const isBoolean = (x) => typeof x === 'boolean'

function isIsoLike(s) {
  if (!isString(s)) return false
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(s) && !Number.isNaN(Date.parse(s))
}

/* --------------------------------- args ---------------------------------- */

function parseArgs(argv) {
  let target = '.codetour/features.json'
  let strict = false
  let root = null
  let all = false
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--strict') strict = true
    else if (a === '--all') all = true
    else if (a === '--root') {
      root = argv[++i]
      if (!root) {
        console.error('--root needs a directory')
        process.exit(2)
      }
    }
    else if (a === '-h' || a === '--help') {
      printHelp()
      process.exit(0)
    } else if (!a.startsWith('-')) {
      target = a
    } else {
      console.error(`Unknown argument: ${a}`)
      process.exit(2)
    }
  }
  return { target, strict, root, all }
}

function printHelp() {
  console.log(`
CodeTour · features.json validator

Usage:
  node validate-features.mjs [features.json path] [--strict] [--all] [--root <dir>]

Args:
  path       default .codetour/features.json
  --strict   treat warnings as failures (recommended in CI)
  --all      list every step in a warning instead of the first 12
  --root     project root, used to check that step refs exist
             (default: the folder that contains .codetour/)

Exit codes:
  0 pass; 1 errors; 2 file/JSON problem
`)
}

/* --------------------------------- core ---------------------------------- */

const issues = { errors: [], warnings: [] }
const err = (p, msg) => issues.errors.push({ path: p, msg })
const warn = (p, msg) => issues.warnings.push({ path: p, msg })

function validate(data) {
  if (!isObject(data)) {
    err('$', 'top level must be a JSON object')
    return
  }

  if (data.version !== '0') {
    err('$.version', `version must be "0", got ${JSON.stringify(data.version)}`)
  }

  // manifest
  if (!isObject(data.manifest)) {
    err('$.manifest', 'manifest must be an object')
  } else {
    const m = data.manifest
    if (m.generated_at !== undefined) {
      if (!isString(m.generated_at)) err('$.manifest.generated_at', 'must be a string')
      else if (!isIsoLike(m.generated_at)) warn('$.manifest.generated_at', `not a valid ISO timestamp: ${m.generated_at}`)
    } else {
      warn('$.manifest.generated_at', 'generated_at is recommended (ISO timestamp)')
    }
    for (const k of ['repo', 'commit', 'generator']) {
      if (m[k] !== undefined && !isString(m[k])) err(`$.manifest.${k}`, 'must be a string')
    }
  }

  // epics
  const epicIds = new Set()
  if (data.epics === undefined || !isArray(data.epics)) {
    err('$.epics', 'must be an array (empty is allowed)')
  } else {
    data.epics.forEach((e, i) => validateEpic(e, i, epicIds))
  }

  // features
  if (!isArray(data.features)) {
    err('$.features', 'must be an array')
    return
  }
  if (data.features.length === 0) {
    warn('$.features', 'features array is empty; the canvas will show no features')
  }
  const featureIds = new Set()
  data.features.forEach((f, i) => validateFeature(f, i, featureIds, epicIds))

  // cross_feature
  if (data.cross_feature !== undefined) {
    if (!isArray(data.cross_feature)) {
      err('$.cross_feature', 'must be an array if provided')
    } else {
      data.cross_feature.forEach((l, i) => validateCrossFeature(l, i, featureIds))
    }
  }

  // epic_flow
  if (data.epic_flow !== undefined) {
    if (!isArray(data.epic_flow)) {
      err('$.epic_flow', 'must be an array if provided')
    } else {
      const EPIC_FLOW_KINDS = ['next', 'depends_on']
      const EPIC_FLOW_KINDS_LEGACY = ['enables']
      data.epic_flow.forEach((ef, i) => {
        const p = `$.epic_flow[${i}]`
        if (!isObject(ef)) { err(p, 'must be an object'); return }
        if (!isString(ef.from) || !epicIds.has(ef.from)) {
          err(`${p}.from`, `points at a missing epic: ${JSON.stringify(ef.from)}`)
        }
        if (!isString(ef.to) || !epicIds.has(ef.to)) {
          err(`${p}.to`, `points at a missing epic: ${JSON.stringify(ef.to)}`)
        }
        if (EPIC_FLOW_KINDS_LEGACY.includes(ef.kind)) {
          warn(
            `${p}.kind`,
            `"${ef.kind}" is a v0.1 legacy enum. Change it to "depends_on" and reverse from/to (A enables B equals B depends_on A). The viewer migrates it, but the source file should use the new value.`,
          )
        } else if (!EPIC_FLOW_KINDS.includes(ef.kind)) {
          err(`${p}.kind`, `must be ${EPIC_FLOW_KINDS.join('/')}`)
        }
        if (!isString(ef.note) || !ef.note) {
          err(`${p}.note`, 'note is required and must be a semantic phrase (for example "run after config is saved")')
        }
      })
    }
  }

  // tours (optional)
  if (data.tours !== undefined) {
    if (!isArray(data.tours)) {
      err('$.tours', 'must be an array if provided')
    } else {
      data.tours.forEach((t, i) => validateTour(t, i, epicIds, featureIds))
    }
  }

  // quiz (optional)
  if (data.quiz !== undefined) {
    if (!isArray(data.quiz)) err('$.quiz', 'must be an array if provided')
    else validateQuiz(data.quiz, data.features, epicIds, featureIds)
  }

  // file-level heuristic checks
  detectFileLevelSmells(data)
  checkStepDetails(data.features)
}

function validateQuiz(quiz, features, epicIds, featureIds) {
  const stepRefs = new Set(
    features.filter(isObject).flatMap((f) =>
      (isArray(f.steps) ? f.steps : []).filter(isObject).map((s) => `${f.id}:${s.id}`),
    ),
  )
  const ids = new Set()
  quiz.forEach((q, i) => {
    const p = `$.quiz[${i}]`
    if (!isObject(q)) { err(p, 'must be an object'); return }

    if (!isString(q.id) || !q.id) err(`${p}.id`, 'id is required')
    else if (ids.has(q.id)) err(`${p}.id`, `duplicate quiz id: "${q.id}"`)
    else ids.add(q.id)

    if (!QUIZ_TYPES.includes(q.type)) err(`${p}.type`, `must be ${QUIZ_TYPES.join('/')}`)
    if (!QUIZ_DIFFICULTIES.includes(q.difficulty)) err(`${p}.difficulty`, `must be ${QUIZ_DIFFICULTIES.join('/')}`)
    if (!isString(q.question) || !q.question) err(`${p}.question`, 'question is required')

    if (!isArray(q.options) || q.options.length < 3 || q.options.length > 4) {
      err(`${p}.options`, 'must be an array of 3-4 options')
    } else if (q.options.some((o) => !isString(o) || !o)) {
      err(`${p}.options`, 'each option must be a non-empty string')
    } else if (new Set(q.options).size !== q.options.length) {
      err(`${p}.options`, 'options must differ from each other')
    } else if (q.options.some((o) => /\b(all|none|both) of the above\b|\bboth [A-D] and [A-D]\b/i.test(o))) {
      warn(`${p}.options`, 'the viewer shuffles options, so none may refer to the others by position')
    }

    if (!Number.isInteger(q.answer)) {
      err(`${p}.answer`, 'must be an integer (0-based option index)')
    } else if (isArray(q.options) && (q.answer < 0 || q.answer >= q.options.length)) {
      err(`${p}.answer`, `index ${q.answer} is outside options`)
    }

    if (!isString(q.explanation) || !q.explanation) err(`${p}.explanation`, 'explanation is required')

    if (!isArray(q.refs) || q.refs.length === 0) {
      err(`${p}.refs`, "must be a non-empty array (epic id, feature id, or 'feature-id:step-id')")
    } else {
      q.refs.forEach((ref, ri) => {
        if (!epicIds.has(ref) && !featureIds.has(ref) && !stepRefs.has(ref)) {
          err(`${p}.refs[${ri}]`, `points at a missing epic/feature/step: ${JSON.stringify(ref)}`)
        }
      })
    }
  })

  if (features.length >= 8 && quiz.length < 15) {
    warn('$.quiz', `only ${quiz.length} questions; about 2 per feature (15-60 in total) is recommended`)
  }
  if (quiz.length > 60) warn('$.quiz', `${quiz.length} questions; more than 60 is hard to keep up to date`)
}

/** Notes, line ranges and files behind the steps. One warning per kind, so long lists stay readable. */
function checkStepDetails(features) {
  const found = { noNote: [], noRef: [], noLines: [], missingFile: [], pastEnd: [] }
  const lineCounts = new Map()
  const linesIn = (file) => {
    if (!lineCounts.has(file)) lineCounts.set(file, countLines(file))
    return lineCounts.get(file)
  }

  for (const f of features) {
    if (!isObject(f) || !isArray(f.steps)) continue
    // Planned features have no code, and deprecated ones may have lost it.
    if (isArray(f.tags) && (f.tags.includes('planned') || f.tags.includes('deprecated'))) continue
    for (const s of f.steps) {
      if (!isObject(s)) continue
      const id = `${f.id}:${s.id}`
      if (!isString(s.note) || !s.note.trim()) found.noNote.push(id)
      const refs = isArray(s.refs) ? s.refs.filter((r) => isObject(r) && isString(r.file)) : []
      if (refs.length === 0) found.noRef.push(id)
      if (refs.length > 0 && refs.every((r) => !isArray(r.lines))) found.noLines.push(id)
      if (!projectRoot) continue
      for (const r of refs) {
        const count = linesIn(r.file)
        if (count === null) found.missingFile.push(`${id} (${r.file})`)
        else if (isArray(r.lines) && r.lines[1] > count) {
          found.pastEnd.push(`${id} (${r.file} has ${count} lines, ref ends at ${r.lines[1]})`)
        }
      }
    }
  }

  const report = (list, msg) => {
    if (list.length === 0) return
    const limit = args.all ? list.length : 12
    const shown = list.slice(0, limit).join(', ')
    const more = list.length > limit ? `, and ${list.length - limit} more (--all lists them)` : ''
    warn('$.features', `${list.length} ${msg}: ${shown}${more}`)
  }
  report(found.noNote, 'step(s) without a note (1-2 sentences on what happens, what it reads or changes, and the outcome)')
  report(found.noRef, 'step(s) without a source ref')
  report(found.noLines, 'step(s) whose refs have no line range')
  report(found.missingFile, 'ref(s) to a file that does not exist')
  report(found.pastEnd, 'ref(s) past the end of the file')
}

/** Number of lines, or null when the file is missing or outside the project. */
function countLines(file) {
  const full = path.resolve(projectRoot, file)
  if (path.relative(projectRoot, full).startsWith('..')) return null
  try {
    const text = fs.readFileSync(full, 'utf-8')
    return text.split('\n').length - (text.endsWith('\n') ? 1 : 0)
  } catch {
    return null
  }
}

function validateTour(t, i, epicIds, featureIds) {
  const p = `$.tours[${i}]`
  if (!isObject(t)) { err(p, 'must be an object'); return }
  if (!isString(t.id) || !t.id) err(`${p}.id`, 'id is required')
  if (!isString(t.title) || !t.title) err(`${p}.title`, 'title is required')
  if (!isString(t.goal) || !t.goal) err(`${p}.goal`, 'goal is required (what the user should be able to answer after finishing)')

  if (!isArray(t.steps) || t.steps.length === 0) {
    err(`${p}.steps`, 'must be a non-empty array')
    return
  }
  if (t.steps.length < 6) warn(`${p}.steps`, `only ${t.steps.length} steps; 6-10 is recommended (fewer than 6 cannot cover skeleton + main line)`)
  if (t.steps.length > 10) warn(`${p}.steps`, `${t.steps.length} steps exceeds 10; working memory cannot hold that, split or shorten`)

  let quizCount = 0
  t.steps.forEach((s, si) => {
    const sp = `${p}.steps[${si}]`
    if (!isObject(s)) { err(sp, 'must be an object'); return }

    // focus
    if (!isArray(s.focus) || s.focus.length === 0) {
      err(`${sp}.focus`, 'must be a non-empty array (epic id or feature id)')
    } else {
      if (s.focus.length > 3) warn(`${sp}.focus`, `this step lights ${s.focus.length} nodes, more than 3; that exceeds working-memory chunk capacity`)
      s.focus.forEach((ref, ri) => {
        if (!isString(ref) || !ref) {
          err(`${sp}.focus[${ri}]`, 'must be a non-empty string')
        } else if (!epicIds.has(ref) && !featureIds.has(ref)) {
          err(`${sp}.focus[${ri}]`, `points at a missing epic/feature: "${ref}" (tours cannot cite steps)`)
        }
      })
    }

    // gap must be a question
    if (!isString(s.gap) || !s.gap) {
      err(`${sp}.gap`, 'gap is required')
    } else if (!/[?\uFF1F]/.test(s.gap)) {
      warn(`${sp}.gap`, `gap "${s.gap.slice(0, 20)}…" has no question mark — gap must be a curiosity question, not a statement`)
    }

    // reveal
    if (!isString(s.reveal) || !s.reveal) {
      err(`${sp}.reveal`, 'reveal is required')
    } else if (s.reveal.length > 120) {
      warn(`${sp}.reveal`, `reveal is too long (${s.reveal.length} chars); keep it ≤120 so the answer can be read in one breath`)
    }

    // quiz
    if (s.quiz !== undefined) {
      quizCount++
      const qp = `${sp}.quiz`
      if (!isObject(s.quiz)) {
        err(qp, 'must be an object')
      } else {
        if (!isArray(s.quiz.options) || s.quiz.options.length < 2 || s.quiz.options.length > 3) {
          err(`${qp}.options`, 'must be an array of 2-3 options')
        } else if (s.quiz.options.some((o) => !isString(o) || !o)) {
          err(`${qp}.options`, 'each option must be a non-empty string')
        }
        if (!isNumber(s.quiz.answer) || !Number.isInteger(s.quiz.answer)) {
          err(`${qp}.answer`, 'must be an integer (0-based option index)')
        } else if (isArray(s.quiz.options) && (s.quiz.answer < 0 || s.quiz.answer >= s.quiz.options.length)) {
          err(`${qp}.answer`, `index ${s.quiz.answer} is outside options`)
        }
        if (s.quiz.wrong_note !== undefined && !isString(s.quiz.wrong_note)) {
          err(`${qp}.wrong_note`, 'must be a string')
        }
      }
    }
  })

  if (quizCount === 0) warn(`${p}.steps`, 'this tour has no quiz — put a prediction at 1-2 forks (branch / fallback / async)')
  if (quizCount > 3) warn(`${p}.steps`, `${quizCount} quizzes is too many and turns the tour into an exam; 1-2 is recommended`)

  // skeleton check: first step should focus 2-3 epics
  const first = t.steps[0]
  if (isObject(first) && isArray(first.focus)) {
    const epicRefs = first.focus.filter((r) => isString(r) && epicIds.has(r))
    if (epicRefs.length < 2) {
      warn(`${p}.steps[0]`, 'the first step should be a skeleton: focus 2-3 core epics, and reveal a three-beat main line (first A, then B, finally C)')
    }
  }
}

function validateEpic(e, i, epicIds) {
  const p = `$.epics[${i}]`
  if (!isObject(e)) { err(p, 'must be an object'); return }
  if (!isString(e.id) || !e.id) err(`${p}.id`, 'id is required and must be a non-empty string')
  else if (epicIds.has(e.id)) err(`${p}.id`, `duplicate epic id: "${e.id}"`)
  else epicIds.add(e.id)
  if (!isString(e.name) || !e.name) err(`${p}.name`, 'name is required')
  if (e.summary !== undefined && !isString(e.summary)) err(`${p}.summary`, 'must be a string')
  if (e.tags !== undefined) {
    if (!isArray(e.tags)) err(`${p}.tags`, 'must be an array of strings')
    else e.tags.forEach((t, ti) => { if (!isString(t)) err(`${p}.tags[${ti}]`, 'must be a string') })
  }
  if (e.order !== undefined && !isNumber(e.order)) err(`${p}.order`, 'must be a number')
  if (e.importance !== undefined) {
    const IMPORTANCES = ['core', 'normal', 'auxiliary']
    if (!IMPORTANCES.includes(e.importance)) {
      err(`${p}.importance`, `must be ${IMPORTANCES.join('/')}`)
    }
  }
}

function validateFeature(f, i, featureIds, epicIds) {
  const p = `$.features[${i}]`
  if (!isObject(f)) { err(p, 'must be an object'); return }

  // id
  if (!isString(f.id) || !f.id) err(`${p}.id`, 'id is required')
  else if (featureIds.has(f.id)) err(`${p}.id`, `duplicate feature id: "${f.id}"`)
  else featureIds.add(f.id)

  // name
  if (!isString(f.name) || !f.name) err(`${p}.name`, 'name is required')

  if (f.summary !== undefined && !isString(f.summary)) err(`${p}.summary`, 'must be a string')

  // epicId
  if (f.epicId !== undefined) {
    if (!isString(f.epicId)) err(`${p}.epicId`, 'must be a string')
    else if (!epicIds.has(f.epicId)) err(`${p}.epicId`, `points at a missing epic: "${f.epicId}"`)
  }

  // triggers
  if (f.triggers !== undefined) {
    if (!isArray(f.triggers)) err(`${p}.triggers`, 'must be an array')
    else f.triggers.forEach((t, ti) => validateTrigger(t, `${p}.triggers[${ti}]`))
  }

  // confidence
  if (!isNumber(f.confidence)) err(`${p}.confidence`, 'required, must be a number')
  else if (f.confidence < 0 || f.confidence > 1) err(`${p}.confidence`, 'must be in [0, 1]')

  // provenance
  if (!PROVENANCES.includes(f.provenance)) {
    err(`${p}.provenance`, `must be ${PROVENANCES.join('/')}`)
  }

  if (f.locked !== undefined && !isBoolean(f.locked)) err(`${p}.locked`, 'must be a boolean')

  if (f.tags !== undefined) {
    if (!isArray(f.tags)) err(`${p}.tags`, 'must be an array')
    else f.tags.forEach((t, ti) => { if (!isString(t)) err(`${p}.tags[${ti}]`, 'must be a string') })
  }

  // updated_at
  if (!isString(f.updated_at) || !f.updated_at) err(`${p}.updated_at`, 'required')
  else if (!isIsoLike(f.updated_at)) warn(`${p}.updated_at`, `not a valid ISO timestamp: ${f.updated_at}`)

  // steps
  const stepIds = new Set()
  if (!isArray(f.steps)) {
    err(`${p}.steps`, 'must be an array')
  } else if (f.steps.length === 0) {
    err(`${p}.steps`, 'at least 1 step is required')
  } else {
    if (f.steps.length === 1) warn(`${p}.steps`, 'only 1 step; consider splitting')
    if (f.steps.length > 12) warn(`${p}.steps`, `${f.steps.length} steps exceeds 12; grain may be too fine, consider splitting into several features`)
    f.steps.forEach((s, si) => validateStep(s, `${p}.steps[${si}]`, stepIds))
  }

  // flow
  if (!isArray(f.flow)) {
    err(`${p}.flow`, 'must be an array')
  } else {
    f.flow.forEach((fl, fi) => validateFlow(fl, `${p}.flow[${fi}]`, stepIds))
    if (isArray(f.steps)) analyzeFlow(f, p, stepIds)
  }
}

function validateTrigger(t, p) {
  if (!isObject(t)) { err(p, 'must be an object'); return }
  if (!TRIGGER_KINDS.includes(t.kind)) err(`${p}.kind`, `must be ${TRIGGER_KINDS.join('/')}`)
  if (!isString(t.detail) || !t.detail) err(`${p}.detail`, 'required')
}

function validateStep(s, p, stepIds) {
  if (!isObject(s)) { err(p, 'must be an object'); return }
  if (!isString(s.id) || !s.id) err(`${p}.id`, 'required')
  else if (stepIds.has(s.id)) err(`${p}.id`, `duplicate step id in this feature: "${s.id}"`)
  else stepIds.add(s.id)

  if (!isString(s.name) || !s.name) {
    err(`${p}.name`, 'required')
  } else {
    detectCodeLikeName(s.name, `${p}.name`)
    if (s.name.length > 48) warn(`${p}.name`, `too long (${s.name.length} chars); keep verb phrases short`)
  }

  if (!STEP_ROLES.includes(s.role)) err(`${p}.role`, `must be ${STEP_ROLES.join('/')}`)

  if (s.note !== undefined && !isString(s.note)) err(`${p}.note`, 'must be a string')

  if (s.refs !== undefined) {
    if (!isArray(s.refs)) err(`${p}.refs`, 'must be an array')
    else s.refs.forEach((r, ri) => validateRef(r, `${p}.refs[${ri}]`))
  }
}

/** Heuristic: does step.name look like a code identifier? */
function detectCodeLikeName(name, p) {
  // parentheses: function-call form
  if (/[()]/.test(name)) {
    warn(p, `name "${name}" contains parentheses and looks like a function call; use a verb phrase such as "Validate input"`)
    return
  }
  // "Call X"
  if (/^call\s/i.test(name)) {
    warn(p, `name "${name}" is written as "Call ..."; name the action itself, such as "Compare password" rather than "Call bcrypt.compare"`)
    return
  }
  // camelCase / snake_case identifier
  if (/^[a-z][a-zA-Z0-9_]*$/.test(name)) {
    warn(p, `name "${name}" looks like a code identifier; use an English verb phrase`)
    return
  }
  // qualified name (Foo.bar)
  if (/^[A-Za-z][\w]*\.[A-Za-z][\w]*$/.test(name)) {
    warn(p, `name "${name}" looks like a qualified name; use a verb phrase`)
    return
  }
  // Copied event / constant names inside an otherwise English phrase
  const COMMON_ACRONYMS = new Set([
    'JWT', 'DTO', 'API', 'URL', 'URI', 'HTTP', 'HTTPS', 'WS', 'SSE', 'JSON',
    'XML', 'YAML', 'CSV', 'PDF', 'HTML', 'CSS', 'SQL', 'CRUD', 'OAuth', 'SAML',
    'UUID', 'ID', 'RPC', 'gRPC', 'CLI', 'GUI', 'UI', 'UX', 'OK', 'NG',
    'CRON', 'TLS', 'SSL', 'CORS', 'CSRF', 'XSS', 'SSR', 'CSR',
  ])
  const asciiToken = name.match(/[a-zA-Z][a-zA-Z0-9_]{2,}/g)
  if (asciiToken) {
    const suspicious = asciiToken.find((t) => {
      if (COMMON_ACRONYMS.has(t)) return false
      if (/_/.test(t)) return true
      if (/^[a-z]/.test(t) && /[A-Z]/.test(t)) return true
      if (t === t.toUpperCase() && t.length >= 7) return true
      return false
    })
    if (suspicious) {
      warn(p, `name "${name}" embeds identifier "${suspicious}"; rewrite it as an English verb phrase`)
    }
  }
}

function validateRef(r, p) {
  if (!isObject(r)) { err(p, 'must be an object'); return }
  if (!isString(r.file) || !r.file) err(`${p}.file`, 'required')
  if (r.lines !== undefined) {
    if (!isArray(r.lines) || r.lines.length !== 2 ||
        !isNumber(r.lines[0]) || !isNumber(r.lines[1])) {
      err(`${p}.lines`, 'must be a [start, end] number pair')
    } else if (r.lines[0] > r.lines[1]) {
      err(`${p}.lines`, 'start line > end line')
    } else if (r.lines[0] < 1) {
      err(`${p}.lines`, 'line numbers must be ≥ 1')
    }
  }
}

function validateFlow(fl, p, stepIds) {
  if (!isObject(fl)) { err(p, 'must be an object'); return }

  if (!isString(fl.from) || !fl.from) err(`${p}.from`, 'required')
  else if (!stepIds.has(fl.from)) err(`${p}.from`, `points at a missing step "${fl.from}"`)

  if (!isString(fl.to) || !fl.to) err(`${p}.to`, 'required')
  else if (!stepIds.has(fl.to)) err(`${p}.to`, `points at a missing step "${fl.to}"`)

  if (fl.from && fl.to && fl.from === fl.to) {
    err(p, `flow self-loop: ${fl.from} → ${fl.to}`)
  }

  if (!FLOW_KINDS.includes(fl.kind)) err(`${p}.kind`, `must be ${FLOW_KINDS.join('/')}`)

  if (fl.condition !== undefined && !isString(fl.condition)) {
    err(`${p}.condition`, 'must be a string')
  }
  if ((fl.kind === 'conditional' || fl.kind === 'loop') && !fl.condition) {
    warn(p, `${fl.kind} edges should include a condition (for example "password wrong" or "for each record")`)
  }
}

function analyzeFlow(f, p, stepIds) {
  if (stepIds.size === 0) return
  const steps = isArray(f.steps) ? f.steps : []
  const flow = isArray(f.flow) ? f.flow : []

  const inDeg = new Map()
  const outDeg = new Map()
  for (const s of steps) {
    if (!s || !isString(s.id)) continue
    inDeg.set(s.id, 0)
    outDeg.set(s.id, 0)
  }
  for (const fl of flow) {
    if (!fl) continue
    if (inDeg.has(fl.to)) inDeg.set(fl.to, inDeg.get(fl.to) + 1)
    if (outDeg.has(fl.from)) outDeg.set(fl.from, outDeg.get(fl.from) + 1)
  }

  const entries = [...inDeg.entries()].filter(([, d]) => d === 0).map(([id]) => id)
  if (entries.length === 0 && stepIds.size > 0) {
    err(p, `feature has no entry step (every step has an inbound edge; there may be a cycle)`)
  }

  // isolated node: no inbound or outbound edge, and not the only node
  if (steps.length > 1) {
    for (const s of steps) {
      if (!s || !isString(s.id)) continue
      if ((inDeg.get(s.id) || 0) === 0 && (outDeg.get(s.id) || 0) === 0) {
        warn(`${p}.steps[id="${s.id}"]`, `isolated step "${s.id}" has no flow connection`)
      }
    }
  }
}

function validateCrossFeature(l, i, featureIds) {
  const p = `$.cross_feature[${i}]`
  if (!isObject(l)) { err(p, 'must be an object'); return }
  if (!isString(l.from) || !featureIds.has(l.from)) {
    err(`${p}.from`, `points at a missing feature: ${JSON.stringify(l.from)}`)
  }
  if (!isString(l.to) || !featureIds.has(l.to)) {
    err(`${p}.to`, `points at a missing feature: ${JSON.stringify(l.to)}`)
  }
  if (l.from && l.to && l.from === l.to) {
    err(p, `cross_feature self-loop: ${l.from}`)
  }
  if (CROSS_KINDS_LEGACY.includes(l.kind)) {
    warn(
      `${p}.kind`,
      `" ${l.kind}" is a v0.1 legacy enum. Change it to "flow" (publish/subscribe become data flow; direction is from→to). The viewer migrates it, but the source file should use the new value.`,
    )
  } else if (!CROSS_KINDS.includes(l.kind)) {
    err(`${p}.kind`, `must be ${CROSS_KINDS.join('/')}`)
  }
  if (l.mode !== undefined && !CROSS_MODES.includes(l.mode)) {
    err(`${p}.mode`, `must be ${CROSS_MODES.join('/')} (optional)`)
  }
  if (l.note !== undefined && !isString(l.note)) {
    err(`${p}.note`, 'must be a string')
  }
}

/* ----------------------- file-level heuristic warnings ----------------------- */

/**
 * These warnings come from real usage:
 *  - AI often omits error branches
 *  - AI often draws async side effects as sync
 *  - AI often writes only triggers and misses data-flow links
 *  - AI often gives every feature the same confidence
 *
 * These are suggestions (warn), not structural errors (err).
 */
function detectFileLevelSmells(data) {
  if (!isArray(data.features) || data.features.length === 0) return

  const features = data.features
  const total = features.length

  /* 1. error-branch coverage */
  let withError = 0
  let externallyExposed = 0 // features with a trigger or an input step
  for (const f of features) {
    if (!isObject(f)) continue
    const flow = isArray(f.flow) ? f.flow : []
    if (flow.some((fl) => isObject(fl) && fl.kind === 'error')) withError++
    const triggers = isArray(f.triggers) ? f.triggers : []
    const steps = isArray(f.steps) ? f.steps : []
    if (
      triggers.length > 0 ||
      steps.some((s) => isObject(s) && s.role === 'input')
    ) {
      externallyExposed++
    }
  }
  if (externallyExposed >= 5) {
    const ratio = withError / externallyExposed
    if (ratio < 0.4) {
      warn(
        '$.features',
        `${externallyExposed} features have an external entry, but only ${withError} (${(ratio * 100).toFixed(0)}%) have an error branch. Add paths such as invalid input / missing resource / auth failure / dependency failure.`,
      )
    }
  }

  /* 2. async-edge ratio (async side effects are often drawn as sync next) */
  let asyncEdges = 0
  let totalEdges = 0
  let hasSideEffect = false
  for (const f of features) {
    if (!isObject(f)) continue
    const flow = isArray(f.flow) ? f.flow : []
    for (const fl of flow) {
      if (!isObject(fl)) continue
      totalEdges++
      if (fl.kind === 'async') asyncEdges++
    }
    const steps = isArray(f.steps) ? f.steps : []
    if (steps.some((s) => isObject(s) && s.role === 'side-effect')) {
      hasSideEffect = true
    }
  }
  if (hasSideEffect && totalEdges >= 20 && asyncEdges / totalEdges < 0.05) {
    warn(
      '$.features',
      `the project has side-effect steps, but async edges are only ${(
        (asyncEdges / totalEdges) * 100
      ).toFixed(0)}%. WebSocket push / enqueue / fire-and-forget / mutation chains should use flow.kind="async".`,
    )
  }

  /* 3. cross_feature kind diversity (v0.2: 3 kinds) */
  if (isArray(data.cross_feature) && data.cross_feature.length >= 5) {
    // count both current and legacy enums (legacy maps to flow)
    const kindCount = { triggers: 0, flow: 0, depends_on: 0 }
    for (const l of data.cross_feature) {
      if (!isObject(l)) continue
      let k = l.kind
      if (k === 'publishes' || k === 'subscribes') k = 'flow' // legacy
      if (k in kindCount) kindCount[k]++
    }
    const totalLinks = data.cross_feature.length
    const triggersRatio = kindCount.triggers / totalLinks
    if (triggersRatio > 0.8 && kindCount.flow === 0) {
      warn(
        '$.cross_feature',
        `${kindCount.triggers}/${totalLinks} (${(triggersRatio * 100).toFixed(
          0,
        )}%) are triggers, and there is no "flow". If the project has WebSocket / event bus / queue / data flow, flow links should be >= 30% (mark async with mode="async").`,
      )
    }
  }

  /* 4. confidence default inertia */
  const confidences = features
    .filter((f) => isObject(f) && isNumber(f.confidence))
    .map((f) => f.confidence)
  if (confidences.length >= 10) {
    const counts = new Map()
    for (const c of confidences) counts.set(c, (counts.get(c) || 0) + 1)
    let maxCount = 0
    let maxValue = 0
    for (const [v, c] of counts) {
      if (c > maxCount) {
        maxCount = c
        maxValue = v
      }
    }
    if (maxCount / confidences.length > 0.7) {
      warn(
        '$.features',
        `${maxCount}/${confidences.length} (${(
          (maxCount / confidences.length) *
          100
        ).toFixed(0)}%) of features have confidence ${maxValue}. Distinguish well-covered / multi-file / dynamic-call cases.`,
      )
    }
  }

  /* 5. tab-like features are often merged */
  // if a feature name looks like a panel/dashboard and has many steps, suggest a split
  for (let i = 0; i < features.length; i++) {
    const f = features[i]
    if (!isObject(f)) continue
    const steps = isArray(f.steps) ? f.steps : []
    if (steps.length >= 9 && /(panel|dashboard|center|detail page)/i.test(f.name || '')) {
      warn(
        `$.features[${i}]`,
        `feature "${f.name}" has many steps (${steps.length}) and a panel/dashboard/center/detail name; it may have merged several tabs. Consider splitting.`,
      )
    }
  }

  /* 6. epic_flow kind distribution (v0.2: 2 kinds, enables removed) */
  // enables was removed; if AI still writes enables, validateEpicFlow warns to migrate.
  // no extra ratio check here — next and depends_on are both legal and common.

  /* 7. epic.importance enums are checked in validateEpic; core count is not limited */
}

/* --------------------------------- main ---------------------------------- */

const args = parseArgs(process.argv.slice(2))
const filePath = path.resolve(args.target)
// Without a known project root (for example a bundled example), refs are not checked on disk.
const graphDir = path.dirname(filePath)
const projectRoot = args.root
  ? path.resolve(args.root)
  : path.basename(graphDir) === '.codetour'
    ? path.dirname(graphDir)
    : null

if (!fs.existsSync(filePath)) {
  console.error(`✗ file not found: ${filePath}`)
  console.error(`  hint: pass a valid path, or have AI run .codetour/prompts/scan.md first`)
  process.exit(2)
}

let raw
try {
  raw = fs.readFileSync(filePath, 'utf-8')
} catch (e) {
  console.error(`✗ cannot read file: ${e.message}`)
  process.exit(2)
}

let data
try {
  data = JSON.parse(raw)
} catch (e) {
  console.error(`✗ JSON parse failed: ${e.message}`)
  process.exit(2)
}

validate(data)

const totalE = issues.errors.length
const totalW = issues.warnings.length
const featureCount = isArray(data?.features) ? data.features.length : 0
const epicCount = isArray(data?.epics) ? data.epics.length : 0

console.log(``)
console.log(`=== features.json validation ===`)
console.log(`File:     ${filePath}`)
console.log(`Epics:  ${epicCount}`)
console.log(`Features: ${featureCount}`)
console.log(``)

if (totalE > 0) {
  console.log(`Errors (${totalE}):`)
  for (const e of issues.errors) console.log(`  ✗ ${e.path}: ${e.msg}`)
  console.log(``)
}
if (totalW > 0) {
  console.log(`Warnings (${totalW}):`)
  for (const w of issues.warnings) console.log(`  ⚠ ${w.path}: ${w.msg}`)
  console.log(``)
}

if (totalE === 0 && totalW === 0) {
  console.log('✓ pass: no structural problems')
  process.exit(0)
}

if (totalE > 0) {
  console.log('→ validation failed; fix the errors above and re-run')
  process.exit(1)
}

if (args.strict) {
  console.log('→ strict mode: warnings treated as failures')
  process.exit(1)
}

console.log('→ pass (with warnings; fixing them is recommended)')
process.exit(0)
