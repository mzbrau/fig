#!/usr/bin/env node
// CodeTour · build a static site with the viewer and this repository's graph.
//
// Usage: node .codetour/scripts/build-site.mjs [--out <dir>] [--root <repo>]
//
// The graph and layout are copied into the site. Source code is read from GitHub
// at runtime, pinned to the commit this site was built from.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const SITE_FILE = 'codetour-site.json';

export function parseGitHubRemote(url) {
  const m = /github\.com[:/]+([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i.exec(String(url).trim());
  return m ? { owner: m[1], repo: m[2] } : null;
}

function fail(message) {
  console.error(`[CodeTour] ${message}`);
  process.exit(1);
}

function git(root, ...args) {
  try {
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    return fail(`Cannot read ${file}: ${err.message}`);
  }
}

function argValue(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** Unpack a tar archive into a folder. Only plain files and folders are accepted. */
export function extractTar(tar, dest) {
  const base = path.resolve(dest);
  const text = (buf, start, len) => buf.toString('utf8', start, start + len).replace(/\0.*$/s, '');
  for (let at = 0; at + 512 <= tar.length; ) {
    const header = tar.subarray(at, at + 512);
    if (header.every((b) => b === 0)) break;
    const name = text(header, 0, 100);
    const prefix = text(header, 345, 155);
    const size = parseInt(text(header, 124, 12).trim() || '0', 8);
    const type = String.fromCharCode(header[156] || 48);
    const body = tar.subarray(at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
    const out = path.resolve(base, prefix ? `${prefix}/${name}` : name);
    if (out !== base && !out.startsWith(base + path.sep)) throw new Error(`Unsafe path: ${name}`);
    if (type === '5') fs.mkdirSync(out, { recursive: true });
    else if (type === '0') {
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, body);
    }
  }
}

async function download(url) {
  const res = await fetch(url);
  if (!res.ok) fail(`Could not download ${url} (HTTP ${res.status}).`);
  return Buffer.from(await res.arrayBuffer());
}

async function viewerSource(root, config) {
  if (config.delivery === 'bundle') {
    const dir = path.join(root, '.codetour', 'viewer');
    if (!fs.existsSync(path.join(dir, 'index.html'))) {
      fail('No viewer in .codetour/viewer/. Rerun the installer with --viewer=bundle --force.');
    }
    return (out) => fs.cpSync(dir, out, { recursive: true });
  }
  const url = config.release?.url;
  if (!url) fail('.codetour/viewer.json has no release.url.');
  const sha256 =
    config.release.sha256 || (await download(`${url}.sha256`)).toString('utf8').trim().split(/\s+/)[0];
  const cacheDir = path.join(root, '.codetour', 'cache');
  const cached = path.join(cacheDir, `viewer-${sha256}.tar.gz`);
  const hash = (buf) => createHash('sha256').update(buf).digest('hex');
  let archive = fs.existsSync(cached) ? fs.readFileSync(cached) : null;
  if (!archive || hash(archive) !== sha256) {
    console.log(`[CodeTour] Downloading viewer ${config.viewerVersion}...`);
    archive = await download(url);
    if (hash(archive) !== sha256) fail(`Checksum mismatch for ${url}.`);
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(cached, archive);
  }
  return (out) => extractTar(gunzipSync(archive), out);
}

function collectGraph(root) {
  const files = {};
  const add = (rel) => {
    const file = path.join(root, rel);
    if (fs.existsSync(file)) files[rel] = readJson(file);
    return files[rel];
  };
  const monorepo = add('.codetour/monorepo.json');
  if (monorepo) {
    add('.codetour/layout.json');
    for (const c of monorepo.components ?? []) {
      if (typeof c?.path !== 'string') continue;
      // Same normalization as appPath() in the viewer, which looks files up by this key.
      const parts = c.path.replace(/\\/g, '/').split('/').filter((p) => p && p !== '.');
      if (parts.length === 0 || parts.includes('..')) continue;
      const dir = parts.join('/');
      if (add(`${dir}/.codetour/features.json`)) add(`${dir}/.codetour/layout.json`);
    }
    return files;
  }
  if (!add('.codetour/features.json')) {
    fail('No .codetour/features.json yet. Ask your AI IDE to scan the project, then build again.');
  }
  add('.codetour/layout.json');
  return files;
}

async function isPublic(github) {
  if (typeof github.public === 'boolean') return github.public;
  const event = process.env.GITHUB_EVENT_PATH;
  if (event && fs.existsSync(event)) {
    const repo = JSON.parse(fs.readFileSync(event, 'utf8')).repository;
    const slug = `${github.owner}/${github.repo}`.toLowerCase();
    if (repo?.full_name?.toLowerCase() === slug && typeof repo.private === 'boolean') {
      return !repo.private;
    }
  }
  try {
    const res = await fetch(`https://api.github.com/repos/${github.owner}/${github.repo}`, {
      headers: { 'User-Agent': 'codetour' },
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) return !(await res.json()).private;
    if (res.status === 404) return false;
  } catch {
    /* reported below */
  }
  console.warn(
    '[CodeTour] Could not tell whether the repository is public. Set github.public in .codetour/viewer.json.',
  );
  return true;
}

async function main() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const root = path.resolve(argValue('--root') ?? path.join(here, '..', '..'));
  const configPath = path.join(root, '.codetour', 'viewer.json');
  if (!fs.existsSync(configPath)) fail(`No .codetour/viewer.json in ${root}.`);
  const config = readJson(configPath);

  const github = config.github ?? parseGitHubRemote(git(root, 'remote', 'get-url', 'origin'));
  if (!github?.owner || !github?.repo) {
    fail('No GitHub repository found. Add a GitHub "origin" remote, or set github.owner and github.repo in .codetour/viewer.json.');
  }
  const ref = process.env.CODETOUR_REF || process.env.GITHUB_SHA || git(root, 'rev-parse', 'HEAD');
  if (!ref) fail('Could not find the current commit. Commit the repository first.');

  const files = collectGraph(root);
  const outArg = argValue('--out');
  const out = outArg
    ? path.resolve(outArg)
    : path.resolve(root, config.site?.out ?? '.codetour/cache/site');
  if (fs.existsSync(out) && fs.readdirSync(out).length > 0 && !fs.existsSync(path.join(out, SITE_FILE))) {
    fail(`${out} is not empty and is not a CodeTour site. Choose another --out folder.`);
  }

  const copyViewer = await viewerSource(root, config);
  const site = {
    version: '0',
    github: { owner: github.owner, repo: github.repo, ref, public: await isPublic(github) },
    files,
  };

  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  copyViewer(out);
  const indexPath = path.join(out, 'index.html');
  const index = fs.readFileSync(indexPath, 'utf8');
  // Some hosts drop the trailing slash, which would break the relative base.
  const fixBase =
    '<script>(function(){var p=location.pathname;if(!/\\/$|\\.html?$/.test(p))document.querySelector("base").href=p+"/";})()</script>';
  fs.writeFileSync(
    indexPath,
    index
      .replace('<head>', `<head><meta name="codetour-site" content="${SITE_FILE}">`)
      .replace(/(<base[^>]*>)/, `$1${fixBase}`),
  );
  const bridge = path.join(root, '.codetour', 'templates', 'codetour-embed.js');
  if (fs.existsSync(bridge)) fs.copyFileSync(bridge, path.join(out, 'codetour-embed.js'));
  fs.writeFileSync(path.join(out, SITE_FILE), JSON.stringify(site));
  console.log(`[CodeTour] Built site in ${path.relative(process.cwd(), out) || '.'} (${github.owner}/${github.repo}@${ref.slice(0, 12)})`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  main().catch((err) => fail(err.message));
}
