#!/usr/bin/env node
// CodeTour · monorepo.json validator
//
// Checks .codetour/monorepo.json and every application graph it points to.
//
// Usage: node .codetour/scripts/validate-monorepo.mjs [path] [--strict]
// Exit codes: 0 pass; 1 errors; 2 file/JSON problem

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const KINDS = ['app', 'service', 'database', 'cache', 'queue', 'storage', 'external', 'other'];
const RELATIONS = ['calls', 'reads', 'writes', 'publishes', 'subscribes', 'depends_on'];

const args = process.argv.slice(2);
const strict = args.includes('--strict');
const filePath = path.resolve(args.find((a) => !a.startsWith('-')) ?? '.codetour/monorepo.json');
const graphDir = path.dirname(filePath);
const root = path.basename(graphDir) === '.codetour' ? path.dirname(graphDir) : null;

let data;
try {
  data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
} catch (err) {
  console.error(`✗ cannot read ${filePath}: ${err.message}`);
  process.exit(2);
}

const errors = [];
const warnings = [];
const err = (p, m) => errors.push(`${p}: ${m}`);
const warn = (p, m) => warnings.push(`${p}: ${m}`);
const str = (v) => typeof v === 'string' && v.trim() !== '';
const safe = (p) =>
  str(p) && !path.isAbsolute(p) && !p.includes('\\') && !p.split('/').includes('..') && p !== '.';

if (data?.version !== '0') err('$.version', 'must be "0"');
if (!str(data?.manifest?.generated_at) || Number.isNaN(Date.parse(data.manifest.generated_at))) {
  err('$.manifest.generated_at', 'must be an ISO timestamp');
}
if (!Array.isArray(data?.components) || data.components.length === 0) {
  err('$.components', 'must be a non-empty array');
}
if (!Array.isArray(data?.relations)) err('$.relations', 'must be an array');

const ids = new Set();
const paths = new Set();
const graphs = [];
const unmapped = [];

(Array.isArray(data?.components) ? data.components : []).forEach((c, i) => {
  const p = `$.components[${i}]`;
  if (!c || typeof c !== 'object') return err(p, 'must be an object');
  if (!str(c.id)) err(`${p}.id`, 'is required');
  else if (ids.has(c.id)) err(`${p}.id`, `duplicate id "${c.id}"`);
  else ids.add(c.id);
  if (!str(c.name)) err(`${p}.name`, 'is required');
  if (!KINDS.includes(c.kind)) err(`${p}.kind`, `must be one of ${KINDS.join(', ')}`);
  if (!str(c.summary)) warn(`${p}.summary`, 'add a one-line summary');
  if (c.image !== undefined && !str(c.image)) err(`${p}.image`, 'must be a string');
  const app = c.kind === 'app' || c.kind === 'service';
  if (c.path !== undefined) {
    if (!safe(c.path)) err(`${p}.path`, 'must be a folder relative to the repository root');
    else if (!app) err(`${p}.path`, 'only app and service components have a path');
    else {
      const dir = c.path.replace(/^\.\//, '').replace(/\/+$/, '');
      if (paths.has(dir)) err(`${p}.path`, `folder "${dir}" is used twice`);
      paths.add(dir);
      if (root) {
        if (!fs.existsSync(path.join(root, dir))) err(`${p}.path`, `folder "${dir}" does not exist`);
        const graph = path.join(root, dir, '.codetour', 'features.json');
        if (fs.existsSync(graph)) graphs.push(graph);
        else unmapped.push(c.id);
      }
    }
  } else if (app) {
    warn(`${p}.path`, 'without a path this component cannot be opened');
  }
  if (c.refs !== undefined) {
    if (!Array.isArray(c.refs)) err(`${p}.refs`, 'must be an array');
    else
      c.refs.forEach((r, j) => {
        const rp = `${p}.refs[${j}]`;
        if (!safe(r?.file)) return err(`${rp}.file`, 'must be a path relative to the repository root');
        if (r.lines !== undefined) {
          const l = r.lines;
          if (!Array.isArray(l) || l.length !== 2 || !l.every(Number.isInteger) || l[0] < 1 || l[1] < l[0]) {
            err(`${rp}.lines`, 'must be [start, end]');
          }
        }
        if (root && !fs.existsSync(path.join(root, r.file))) warn(`${rp}.file`, `"${r.file}" does not exist`);
      });
  }
});

(Array.isArray(data?.relations) ? data.relations : []).forEach((r, i) => {
  const p = `$.relations[${i}]`;
  if (!ids.has(r?.from)) err(`${p}.from`, `unknown component "${r?.from}"`);
  if (!ids.has(r?.to)) err(`${p}.to`, `unknown component "${r?.to}"`);
  if (!RELATIONS.includes(r?.kind)) err(`${p}.kind`, `must be one of ${RELATIONS.join(', ')}`);
});

console.log(`\n=== monorepo.json validation ===\nFile:       ${filePath}\nComponents: ${ids.size}\n`);
for (const e of errors) console.log(`  ✗ ${e}`);
for (const w of warnings) console.log(`  ⚠ ${w}`);
if (unmapped.length) console.log(`  Not mapped yet: ${unmapped.join(', ')}`);

let failed = errors.length > 0 || (strict && warnings.length > 0);
const validator = path.join(path.dirname(fileURLToPath(import.meta.url)), 'validate-features.mjs');
for (const graph of graphs) {
  const run = spawnSync(process.execPath, [validator, graph, ...(strict ? ['--strict'] : [])], {
    stdio: 'inherit',
  });
  if (run.status !== 0) failed = true;
}
console.log(failed ? '\n→ monorepo validation failed' : '\n✓ monorepo pass');
process.exit(failed ? 1 : 0);
