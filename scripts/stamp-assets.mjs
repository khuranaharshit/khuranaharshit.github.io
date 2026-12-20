#!/usr/bin/env node
// Adds a content hash to every link to assets/site.css and assets/theme.js,
// e.g. site.css?v=3f9a1c2e. When a file changes, its URL changes, so browsers
// fetch the new copy instead of reusing a cached old one (GitHub Pages lets
// browsers cache files for 10 minutes).
//
// Run after editing CSS or JS:  npm run stamp
// The tests fail if any page links an asset with a stale or missing hash.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export const ROOT = new URL('..', import.meta.url).pathname;
export const ASSETS = ['assets/site.css', 'assets/theme.js'];
const SKIP = new Set(['node_modules', '.git', 'tests', 'test-results', 'playwright-report', 'scripts']);

export function hashOf(file) {
  return createHash('sha256').update(readFileSync(join(ROOT, file))).digest('hex').slice(0, 10);
}

export function htmlFiles(dir = ROOT) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...htmlFiles(p));
    else if (name.endsWith('.html')) out.push(relative(ROOT, p));
  }
  return out.sort();
}

function stamp() {
  const hashes = Object.fromEntries(ASSETS.map((a) => [a, hashOf(a)]));
  let changed = 0;
  for (const file of htmlFiles()) {
    const path = join(ROOT, file);
    const before = readFileSync(path, 'utf8');
    let after = before;
    for (const asset of ASSETS) {
      const name = asset.split('/').pop().replace('.', '\\.');
      // matches href="../assets/site.css" or src="assets/theme.js?v=old"
      const re = new RegExp(`((?:\\.\\./)*assets/${name})(\\?v=[0-9a-f]+)?(?=")`, 'g');
      after = after.replace(re, `$1?v=${hashes[asset]}`);
    }
    if (after !== before) { writeFileSync(path, after); changed++; console.log('stamped', file); }
  }
  console.log(changed ? `${changed} file(s) updated` : 'all pages already up to date', hashes);
}

if (import.meta.url === `file://${process.argv[1]}`) stamp();
