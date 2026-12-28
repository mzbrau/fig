#!/usr/bin/env node
// CodeTour · connect the installed viewer to a site.
//
// Usage:
//   node .codetour/scripts/setup-viewer.mjs detect
//   node .codetour/scripts/setup-viewer.mjs docusaurus <site dir>
//   node .codetour/scripts/setup-viewer.mjs pages
//   node .codetour/scripts/setup-viewer.mjs custom <out dir> [kind]

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = path.join(root, '.codetour');
const configPath = path.join(dir, 'viewer.json');
const templates = path.join(dir, 'templates');

const PLATFORMS = [
  ['docusaurus', /^docusaurus\.config\.(js|ts|mjs|cjs|mts)$/],
  ['mkdocs', /^mkdocs\.ya?ml$/],
  ['starlight', /^astro\.config\.(js|ts|mjs|mts)$/],
  ['hugo', /^(hugo|config)\.(toml|yaml)$/],
  ['sphinx', /^conf\.py$/],
  ['jekyll', /^_config\.ya?ml$/],
  ['antora', /^antora\.yml$/],
];
const SKIP = new Set(['node_modules', 'dist', 'build', 'out', 'vendor', 'target', 'bin', 'obj']);

function fail(message) {
  console.error(`[CodeTour] ${message}`);
  process.exit(1);
}

const posix = (p) => p.split(path.sep).join('/');
const rel = (p) => posix(path.relative(root, p)) || '.';

function inside(p) {
  const abs = path.resolve(root, p);
  if (abs !== root && !abs.startsWith(root + path.sep)) fail(`${p} is outside the repository.`);
  return abs;
}

function detect() {
  const found = [];
  const walk = (folder, depth) => {
    let entries;
    try {
      entries = fs.readdirSync(folder, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.isFile()) {
        const hit = PLATFORMS.find(([, re]) => re.test(e.name));
        if (hit) found.push({ kind: hit[0], dir: rel(folder) });
      } else if (e.isDirectory()) {
        if (e.name === '.vitepress') found.push({ kind: 'vitepress', dir: rel(folder) });
        else if (depth < 3 && !e.name.startsWith('.') && !SKIP.has(e.name)) {
          walk(path.join(folder, e.name), depth + 1);
        }
      }
    }
  };
  walk(root, 0);
  return found;
}

function ignore(folder, entry) {
  const file = path.join(folder, '.gitignore');
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (text.split(/\r?\n/).includes(entry)) return;
  const lead = text && !text.endsWith('\n') ? '\n' : '';
  fs.writeFileSync(file, `${text}${lead}# CodeTour build output\n${entry}\n`);
}

function finish(config, site) {
  config.setup = 'done';
  config.site = site;
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
}

function docusaurus(config, siteArg) {
  if (!siteArg) fail('Usage: setup-viewer.mjs docusaurus <site dir>');
  const site = inside(siteArg);
  const pkgPath = path.join(site, 'package.json');
  if (!fs.existsSync(pkgPath) || !fs.readdirSync(site).some((f) => PLATFORMS[0][1].test(f))) {
    fail(`No Docusaurus site in ${siteArg}.`);
  }
  const pages = path.join(site, 'src', 'pages');
  fs.mkdirSync(pages, { recursive: true });
  const page = path.join(pages, 'codetour.jsx');
  if (fs.existsSync(page)) console.log(`  - kept existing ${rel(page)}`);
  else {
    fs.copyFileSync(path.join(templates, 'docusaurus-page.jsx'), page);
    console.log(`  - wrote ${rel(page)}`);
  }

  const raw = fs.readFileSync(pkgPath, 'utf8');
  const pkg = JSON.parse(raw);
  pkg.scripts ??= {};
  const script = posix(path.relative(site, path.join(dir, 'scripts', 'build-site.mjs')));
  const command = `node ${script} --out static/codetour-viewer`;
  for (const name of ['prestart', 'prebuild']) {
    const current = pkg.scripts[name];
    if (current?.includes('build-site.mjs')) continue;
    pkg.scripts[name] = current ? `${current} && ${command}` : command;
    console.log(`  - added ${name} to ${rel(pkgPath)}`);
  }
  const indent = /^[ \t]+(?=")/m.exec(raw)?.[0] ?? '  ';
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, indent) + '\n');

  ignore(site, '/static/codetour-viewer/');
  finish(config, { kind: 'docusaurus', dir: rel(site), out: rel(path.join(site, 'static', 'codetour-viewer')) });
  console.log('  - CodeTour is served at /codetour. Add a navbar link to it in docusaurus.config.');
}

function pages(config) {
  const workflows = path.join(root, '.github', 'workflows');
  const file = path.join(workflows, 'codetour-pages.yml');
  let branch = 'main';
  try {
    const head = execFileSync('git', ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    branch = head.replace(/^origin\//, '') || branch;
  } catch {
    /* keep main */
  }
  if (fs.existsSync(file)) console.log(`  - kept existing ${rel(file)}`);
  else {
    fs.mkdirSync(workflows, { recursive: true });
    const text = fs.readFileSync(path.join(templates, 'codetour-pages.yml'), 'utf8');
    fs.writeFileSync(file, text.replace('__BRANCH__', branch));
    console.log(`  - wrote ${rel(file)}`);
  }
  finish(config, { kind: 'pages', out: '.codetour/cache/site' });
  console.log('  - In GitHub, set Settings > Pages > Source to "GitHub Actions".');
}

function custom(config, outArg, kind) {
  if (!outArg) fail('Usage: setup-viewer.mjs custom <out dir> [kind]');
  const out = inside(outArg);
  if (out === root) fail('Choose a folder inside the repository.');
  ignore(root, `/${rel(out)}/`);
  finish(config, { kind: kind || 'custom', out: rel(out) });
  console.log(`  - build with: node .codetour/scripts/build-site.mjs`);
}

if (!fs.existsSync(configPath)) fail('No .codetour/viewer.json. Rerun the installer with --viewer=fetch or --viewer=bundle.');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const [command, first, second] = process.argv.slice(2);

switch (command) {
  case 'detect':
    console.log(JSON.stringify(detect(), null, 2));
    break;
  case 'docusaurus':
    docusaurus(config, first);
    break;
  case 'pages':
    pages(config);
    break;
  case 'custom':
    custom(config, first, second);
    break;
  default:
    fail('Usage: setup-viewer.mjs detect | docusaurus <site dir> | pages | custom <out dir> [kind]');
}
