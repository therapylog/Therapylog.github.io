#!/usr/bin/env node
/*
 * User-guide integrity guard.
 *
 * guide.html is the document linked from the purchase email, so it is the first
 * thing a paying customer reads. Every navigation path, feature name, count and
 * screenshot in it has to still be true of the app that shipped — a guide that
 * sends someone to a menu that no longer exists is worse than no guide.
 *
 * This checks the guide against app.html, docs/compounds.json and the public
 * pricing pages, and verifies every asset and internal link resolves.
 *
 * Run:  node scripts/validate-guide.js
 * Exit: 0 on success, 1 with a list of violations.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const exists = f => fs.existsSync(path.join(ROOT, f));

const errors = [];
const fail = m => errors.push(m);
const need = (cond, m) => { if (!cond) fail(m); };

const guide = read('guide.html');
const app = read('app.html');

/* ── assets ─────────────────────────────────────────────────────────────── */
/* The guide's own images, not the site header's and footer's logo, which
   scripts/build-site-chrome.js writes and which is a brand mark, not a
   screenshot that needs describing. */
const guideOwn = guide.replace(/<!--tl:site-(head|foot)-->[\s\S]*?<!--\/tl:site-\1-->/g, '');
const imgs = Array.from(guideOwn.matchAll(/<img\s+([^>]*?)>/g)).map(m => m[1]);
need(imgs.length >= 8, `guide should show the screenshot set, found ${imgs.length} images`);
for (const attrs of imgs) {
  const src = (attrs.match(/src="([^"]+)"/) || [])[1];
  const alt = (attrs.match(/alt="([^"]*)"/) || [])[1];
  need(!!src, 'an <img> has no src');
  if (src && src.startsWith('/')) {
    need(exists(src.slice(1)), `missing asset: ${src}`);
  }
  need(alt && alt.length > 20, `<img src="${src}"> needs descriptive alt text (screen readers, and it is what shows if the image fails)`);
}

/* ── internal links ─────────────────────────────────────────────────────── */
const routes = { '/app': 'app.html', '/download': 'download.html', '/support': 'support.html',
                 '/privacy': 'privacy.html', '/terms': 'terms.html', '/pro': 'pro.html',
                 '/guide': 'guide.html', '/partnership': 'partnership.html', '/marketing': 'marketing.html',
                 '/health-data-privacy': 'health-data-privacy.html' };
for (const m of guide.matchAll(/href="(?:https:\/\/therapylog\.app)?(\/[a-z-]*)"/g)) {
  const r = m[1];
  if (r === '/') continue;
  need(routes[r] !== undefined, `guide links to ${r}, which is not a known route`);
  if (routes[r]) need(exists(routes[r]), `guide links to ${r} but ${routes[r]} is missing`);
}

/* Folder-style routes — /about/, /tools/, /tools/<slug>/ — which the pattern
   above deliberately does not match, because the trailing slash falls outside
   its character class. The guide links the generated calculator pages now, so
   they get checked the same way: the folder has to hold an index.html. A link
   to a page that was never generated is a 404 in the manual a paying customer
   reads first. */
for (const m of guide.matchAll(/href="(?:https:\/\/therapylog\.app)?(\/(?:[a-z0-9-]+\/)+)"/g)) {
  const r = m[1];
  need(exists(r.slice(1) + 'index.html'),
       `guide links to ${r}, but ${r.slice(1)}index.html does not exist`);
}

/* ── counts must match what the app ships ───────────────────────────────── */
const regStart = app.indexOf('/* MARKER-REGISTRY:START');
const regEnd = app.indexOf('/* MARKER-REGISTRY:END');
need(regStart > -1 && regEnd > regStart, 'app.html marker registry sentinels not found');
const markers = countTopLevelKeys(app.slice(regStart, regEnd));
need(markers >= 90, `expected a full marker registry, counted ${markers}`);
need(new RegExp('(^|[^0-9])' + markers + ' (bloodwork )?markers').test(guide),
     `guide must quote the real marker count (${markers})`);

const classes = JSON.parse(read(path.join('docs', 'compounds.json')));
const compoundIds = new Set();
classes.forEach(c => (c.drugs || []).forEach(d => compoundIds.add(d.id)));
need(new RegExp('(^|[^0-9])' + compoundIds.size + '[- ]compound').test(guide),
     `guide must quote the real compound count (${compoundIds.size})`);

/* the AI quota the guide promises must be the one the pricing pages sell */
const quota = (read('pro.html').match(/(\d+) questions\/month/) || [])[1];
need(!!quota, 'could not read the monthly question count from pro.html');
if (quota) need(new RegExp('(^|[^0-9])' + quota + ' questions a month').test(guide),
                `guide must quote the advertised quota (${quota}/month)`);

/* ── every path and control the guide names must exist in the app ───────── */
/* The guide describes the redesigned app: the shell's routes (TL_ROUTES), the
   segment labels along the top of Health and Library (TL_SEGS), and the words
   on the buttons it tells the reader to tap. Each is checked against app.html,
   so renaming a button or dropping a screen fails here before the manual
   sends anyone looking for something that is not there. */
const routeBlock = app.slice(app.indexOf('var TL_ROUTES = {'), app.indexOf('var TL_SEGS = {'));
need(routeBlock.length > 100, 'app.html has no TL_ROUTES table to check the guide against');
const routes2 = new Set(Array.from(routeBlock.matchAll(/^\s*'?([a-z][a-z/]*)'?\s*:\s*\{\s*title/gm)).map((m) => m[1]));
const guideRoutes = [
  ['Today', 'today'], ['Protocol', 'protocol'], ['Health → Bloodwork', 'health/bloodwork'],
  ['Log labs', 'log/labs'], ['All panels', 'health/panels'], ['a marker\'s trend', 'health/trend'],
  ['Report for your physician', 'health/report'], ['Library → Tools', 'library/tools'],
  ['Settings', 'settings'], ['Settings → Rounds and alerts', 'settings/rounds'],
  ['the Ask bar', 'ask'], ['Assistant settings', 'ask/settings'], ['History', 'history'],
];
for (const [label, r] of guideRoutes) {
  need(routes2.has(r), `guide sends the reader to ${label}, but app.html has no "${r}" route`);
}

const segBlock = app.slice(app.indexOf('var TL_SEGS = {'), app.indexOf('};', app.indexOf('var TL_SEGS = {')));
const segs = new Set(Array.from(segBlock.matchAll(/label: '([^']+)'/g)).map((m) => m[1]));
for (const seg of ['Bloodwork', 'BP', 'Body', 'Photos', 'Compounds', 'Tools']) {
  need(segs.has(seg), `guide names the "${seg}" section but app.html's TL_SEGS has no such segment`);
}

/* controls the guide tells the reader to tap, quoted verbatim */
const controls = [
  'Log all', 'Save dose', 'Log labs', 'Scan Lab Report', 'All panels', 'Report for your physician',
  'Share with my physician', 'Assistant settings', 'Add to calendar', 'Rounds and alerts',
  'Restore purchases', 'Activate your plan', 'Email me my key', 'Use my purchase email instead',
  'Back up now', 'Automatic weekly backup', 'Restore from a backup file', 'Export my data',
];
for (const c of controls) {
  need(guideOwn.includes(c), `the control list names "${c}" but the guide no longer mentions it; drop it here`);
  need(app.includes(c), `guide references the "${c}" control, which is not in app.html`);
}

/* ── claims that must not appear ────────────────────────────────────────── */
need(!/App Store|Google Play|Play Store/.test(guide.replace(/There is no App Store or Play Store listing[^.]*\./, '')
       .replace(/no App Store or Play Store listing to hunt for[^.]*\./, '')
       .replace(/<li><strong>No account, no login[\s\S]*?<\/li>/, '')),
     'the guide must not claim a store listing — the app is web-first on purpose');
need(!/50\+\s*markers/.test(guide), 'stale "50+ markers" claim in the guide');
need(/does not diagnose, treat, or prescribe/i.test(guide), 'the guide must carry the not-a-medical-device line');
need(/this device only/i.test(guide), 'the guide must say the log lives on the device only');
need(/no live sync/i.test(guide.toLowerCase()) || /No live sync/.test(guide),
     'the guide must be explicit that there is no cross-device sync');

/* ── the guide has to be reachable ──────────────────────────────────────── */
const linkers = ['index.html', 'download.html', 'support.html', 'pro.html', 'app.html']
  .filter(f => exists(f) && /href="(?:https:\/\/therapylog\.app)?\/guide"/.test(read(f)));
need(linkers.length > 0, 'nothing links to /guide — it would only be reachable from the purchase email');

/* ── shape ──────────────────────────────────────────────────────────────── */
need(/<title>TherapyLog — User Guide<\/title>/.test(guide), 'guide title changed');
need(/rel="canonical" href="https:\/\/therapylog\.app\/guide"/.test(guide), 'guide canonical URL missing');
const sections = (guide.match(/<section id="/g) || []).length;
const tocLinks = (guide.match(/<li><a href="#/g) || []).length;
need(sections === tocLinks, `contents lists ${tocLinks} entries but there are ${sections} sections`);
for (const m of guide.matchAll(/<li><a href="#([a-z]+)"/g)) {
  need(guide.includes(`<section id="${m[1]}"`), `contents links to #${m[1]}, which has no section`);
}

/* MARKER_REGISTRY writes its own keys and its nested keys at column 0, so
   counting entries needs real brace depth, not a line-anchored regex. */
function countTopLevelKeys(block) {
  const open = block.indexOf('{');
  if (open < 0) return 0;
  let depth = 0, inStr = null, esc = false, count = 0;
  for (let i = open; i < block.length; i++) {
    const c = block[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === inStr) inStr = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
    if (c === '{' || c === '[') { depth++; continue; }
    if (c === '}' || c === ']') { depth--; if (depth === 0) break; continue; }
    if (depth === 1 && /[A-Za-z0-9_]/.test(c)) {
      const m = /^([A-Za-z0-9_]+)\s*:\s*\{/.exec(block.slice(i));
      if (m && (i === 0 || /[\s,{]/.test(block[i - 1]))) { count++; i += m[1].length; }
    }
  }
  return count;
}

if (errors.length) {
  console.error(`GUIDE VALIDATION FAILED — ${errors.length} problem(s):`);
  errors.forEach(e => console.error('  · ' + e));
  process.exit(1);
}
console.log(`guide OK: ${imgs.length} screenshots, ${(guide.match(/<section id="/g) || []).length} sections, ` +
  `${markers} markers and ${compoundIds.size} compounds quoted correctly, all paths and controls resolve` +
  (linkers.length ? ` — linked from ${linkers.join(', ')}` : ''));
