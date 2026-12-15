#!/usr/bin/env node
/*
 * The guard on serving the site from Vercel.
 *
 * Run: node scripts/validate-vercel-config.js
 *
 * GitHub Pages and Vercel publish the same repository under different rules,
 * and the differences fail silently: a page that works on one 404s on the
 * other, or a private document that one hides the other serves. This fails
 * the build when the two drift apart.
 *
 * 1. Every entry in _config.yml's `exclude:` (what Pages hides) is also in
 *    .vercelignore (what Vercel hides). This is the check that keeps
 *    docs/LEDGER.md and docs/COMPLIANCE-AUDIT.md off the public web.
 * 2. Every extensionless URL in sitemap.xml (/support, /providers/apply, ...)
 *    has a rewrite in vercel.json to a page that exists. Pages serves
 *    /support from support.html on its own; Vercel does not.
 * 3. vercel.json does not turn on cleanUrls and nothing redirects /app.html.
 *    Installed apps are registered under /app.html (the manifest's id and
 *    start_url) and sw.js caches that exact address; a redirect there can
 *    stop an installed app opening.
 *
 * Dependency-free: fs, path.
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const failures = [];
const fail = (msg) => failures.push(msg);

// --- 1. Pages' exclude list is covered by .vercelignore ---------------------
const config = read('_config.yml');
const excludeBlock = config.split(/^exclude:\s*$/m)[1] || '';
const excludes = [];
for (const line of excludeBlock.split('\n')) {
  if (/^\S/.test(line)) break; // next top-level key ends the list
  const m = line.match(/^\s+-\s+(.+?)\s*$/);
  if (m) excludes.push(m[1].replace(/^["']|["']$/g, ''));
}
if (excludes.length === 0) fail('_config.yml: could not read the exclude: list');

const ignored = new Set(
  read('.vercelignore')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
);
for (const e of excludes) {
  if (!ignored.has(e)) fail(`.vercelignore is missing "${e}" (hidden by _config.yml, would be public on Vercel)`);
}

// --- 2. Extensionless sitemap URLs have a rewrite to a real page ------------
const vercel = JSON.parse(read('vercel.json'));
const rewrites = new Map((vercel.rewrites || []).map((r) => [r.source, r.destination]));
const sitemap = read('sitemap.xml');
// Any URL with neither a trailing slash nor a file extension, at any depth.
const bare = [...sitemap.matchAll(/<loc>https:\/\/therapylog\.app(\/(?:[a-z0-9-]+\/)*[a-z0-9-]+)<\/loc>/g)].map((m) => m[1]);
for (const p of bare) {
  const dest = rewrites.get(p);
  if (!dest) {
    fail(`vercel.json has no rewrite for ${p} (in sitemap.xml; would 404 on Vercel)`);
    continue;
  }
  if (dest !== `${p}.html`) fail(`vercel.json rewrites ${p} to ${dest}, expected ${p}.html`);
}
for (const [src, dest] of rewrites) {
  if (!fs.existsSync(path.join(root, dest.replace(/^\//, '')))) fail(`vercel.json rewrites ${src} to ${dest}, which does not exist`);
  const top = dest.replace(/^\//, '').split('/')[0];
  if (ignored.has(top)) fail(`vercel.json rewrites ${src} to ${dest}, but .vercelignore removes ${top}`);
}

// --- 3. Nothing redirects the installed app's address ----------------------
if (vercel.cleanUrls) fail('vercel.json sets cleanUrls: it redirects /app.html, the installed app\'s registered address');
for (const r of vercel.redirects || []) {
  if (r.source === '/app.html' || r.source === '/(.*)' || r.source === '/:path*') {
    fail(`vercel.json redirect ${r.source} -> ${r.destination} would catch /app.html`);
  }
}
const manifest = JSON.parse(read('manifest.webmanifest'));
if (manifest.start_url !== '/app.html' && !rewrites.has(manifest.start_url)) {
  fail(`manifest start_url ${manifest.start_url} is neither /app.html nor a rewrite source`);
}

if (failures.length) {
  console.error(`validate-vercel-config: ${failures.length} problem(s)`);
  for (const f of failures) console.error('  - ' + f);
  process.exit(1);
}
console.log(`validate-vercel-config: OK (${excludes.length} excludes mirrored, ${bare.length} extensionless URLs rewritten, /app.html untouched)`);
