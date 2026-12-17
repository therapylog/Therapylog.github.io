/* The two editions (src/logic/edition.js, src/ui/edition.js): the store
 * edition carries none of what the App Store plan leaves out.
 *
 * This is the CI guard docs/STORE-BUILDS-NOTES.md asks for. It fails when a
 * route is added without being classified, when a web-only route loses its
 * classification, and when a store screen draws something on the exclusion
 * list: the reconstitution calculator, a reported dose, the assistant, a level
 * curve, an optimal band.
 *
 * Run:  node --test tests/*.test.js
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadApp, plain } = require('./helpers/app');

const ROOT = path.join(__dirname, '..');
const SITEMAP = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');

/* What the plan leaves out of the store edition, route by route. */
const STORE_OUT = ['protocol/levels', 'library/templates', 'library/interactions', 'library/steady', 'library/pct',
  'library/syringe', 'library/stack', 'library/sidefx', 'ask', 'ask/settings'];

const DRUG = { id: 'bpc', name: 'BPC-157', aka: 'Body Protection Compound', summary: 'A peptide.',
  approval: 'Not FDA approved. Research compound.', pros: ['Tendon healing in animal studies'], cons: ['Little human data'],
  doses: [{ l: 'Reported', d: '250 mcg', f: 'twice daily', c: '4 weeks' }], mon: 'None established.' };
const DB = { classes: [
  { id: 'peptides', name: 'Peptides', drugs: [DRUG] },
  { id: 'aas', name: 'Anabolic steroids', drugs: [{ id: 'deca', name: 'Nandrolone Decanoate', approval: 'Not FDA approved for this use' }] },
  { id: 'androgens', name: 'Androgens', drugs: [{ id: 'tc', name: 'Testosterone Cypionate', approval: 'FDA-approved prescription', rx: true }] }
] };

function load(edition) {
  const cap = { isNativePlatform: () => edition === 'store', getPlatform: () => (edition === 'store' ? 'ios' : 'web') };
  const win = { Capacitor: edition === 'store' ? cap : undefined, TLTier: { isStd: () => false } };
  return loadApp({
    files: ['src/logic/edition.js', 'src/logic/home.js', 'src/ui/components.js', 'src/ui/shell.js', 'src/ui/edition.js',
      'src/ui/tools.js', 'src/ui/library.js', 'src/ui/compound-sheet.js', 'src/ui/pro.js'],
    stubs: {
      window: win, Capacitor: win.Capacitor, TLTier: win.TLTier, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      DB, TL_PUBLIC_COMPOUNDS: { bpc: 'bpc-157' }, tlSetting: (d, k, dflt) => dflt
    }
  });
}
const store = load('store');
const web = load('web');

test('every route is classified, as both or web, and nothing else', () => {
  const routes = Object.keys(store.TL_ROUTES).sort();
  const classified = Object.keys(store.TL_ROUTE_EDITION).sort();
  assert.deepEqual(classified, routes, 'TL_ROUTE_EDITION and TL_ROUTES list different routes');
  for (const [name, where] of Object.entries(plain(store.TL_ROUTE_EDITION))) {
    assert.ok(where === 'both' || where === 'web', `${name}: ${where}`);
  }
});

test('the plan’s exclusions are web only', () => {
  for (const name of STORE_OUT) {
    assert.equal(store.TL_ROUTE_EDITION[name], 'web', name);
    assert.equal(store.tlRouteAllowed(name, 'store'), false, name);
    assert.equal(store.tlRouteAllowed(name, 'web'), true, name);
  }
  assert.equal(store.tlRouteAllowed('a/route/nobody/classified', 'store'), false);
  assert.equal(store.tlRouteAllowed('a/route/nobody/classified', 'web'), true);
});

test('the edition is the platform; a browser can preview the store edition', () => {
  assert.equal(store.tlEditionFrom({ native: true }), 'store');
  assert.equal(store.tlEditionFrom({ native: false, override: 'store' }), 'store');
  assert.equal(store.tlEditionFrom({ native: false, override: null }), 'web');
  assert.equal(store.tlEdition(), 'store');
  assert.equal(web.tlEdition(), 'web');
});

test('every web-only route says where its material is, and every link is a real public page', () => {
  for (const [name, where] of Object.entries(plain(store.TL_ROUTE_EDITION))) {
    if (where !== 'web') continue;
    assert.ok(name in store.TL_ROUTE_ELSEWHERE, `${name} has no TL_ROUTE_ELSEWHERE entry`);
  }
  const hrefs = Object.values(plain(store.TL_ROUTE_ELSEWHERE)).filter(Boolean)
    .concat(plain(store.TL_STORE_WEB_TOOLS).map((t) => t.href));
  for (const h of hrefs) assert.ok(SITEMAP.includes(`<loc>https://therapylog.app${h}</loc>`), `${h} is not in sitemap.xml`);
});

test('store Tools: no calculator, no web-only tool, the public calculators linked', () => {
  const html = store.tlToolsStoreHtml();
  assert.doesNotMatch(html, /tl-recon|units to draw|Reconstitution<\/h2>/);
  for (const name of STORE_OUT) assert.ok(!html.includes(`data-tl-go="${name}"`), name);
  assert.match(html, /href="\/tools\/peptide-reconstitution-calculator\/"/);
  assert.match(html, /data-tl-go="library\/cost"/);
  const webRows = web.tlToolsRows();
  assert.match(webRows, /data-tl-go="library\/pct"/);
});

test('store Today: the top bar searches the Library instead of opening the assistant', () => {
  assert.doesNotMatch(store.tlTopBar('today', {}), /data-tl-go="ask"/);
  assert.match(store.tlTopBar('today', {}), /data-tl-go="library\/compounds"/);
  assert.match(web.tlTopBar('today', {}), /data-tl-go="ask"/);
});

test('store Today: no level curves', () => {
  const keys = (x) => plain(x.tlHomeLayout({}).hero).map((h) => h.key);
  assert.deepEqual(keys(store), ['supply', 'labs']);
  assert.deepEqual(keys(web), ['levels', 'system', 'supply', 'labs']);
});

function compoundPage(app) {
  const el = { innerHTML: '' };
  app.tlRouteArg = 'bpc';
  app.tlCompoundScreen(el);
  return el.innerHTML;
}

test('store compound page: what it is, no reported doses, a link to the public page', () => {
  const s = compoundPage(store);
  assert.doesNotMatch(s, /Protocols reported|250 mcg|twice daily/);
  assert.doesNotMatch(s, /data-tl-go="library\/interactions"/);
  assert.match(s, /href="\/compounds\/bpc-157\/"/);
  assert.match(s, /Not FDA-approved/);
  assert.doesNotMatch(s, /Research only/);
  assert.match(s, /Tendon healing/);
  const w = compoundPage(web);
  assert.match(w, /Protocols reported in the literature/);
  assert.match(w, /250 mcg/);
});

test('store picker suggests prescription drugs and peptides; anything else is typed in', () => {
  store.tlCompoundNames.list = null;
  web.tlCompoundNames.list = null;
  assert.deepEqual(plain(store.tlCompoundNames()), ['BPC-157', 'Testosterone Cypionate']);
  assert.deepEqual(plain(web.tlCompoundNames()), ['BPC-157', 'Nandrolone Decanoate', 'Testosterone Cypionate']);
});

test('store Pro lists no assistant and no planning tools', () => {
  const text = JSON.stringify(plain(store.tlProFeatures()));
  assert.doesNotMatch(text, /assistant|steady|template|stacking/i);
  assert.match(JSON.stringify(plain(web.tlProFeatures())), /Assistant/);
});

test('optimal bands come off a lab range, the reference range stays', () => {
  assert.deepEqual(plain(store.tlWithoutOptimal({ name: 'Total T', lo: 300, hi: 1000, olo: 500, ohi: 900 })),
    { name: 'Total T', lo: 300, hi: 1000 });
  assert.equal(store.tlWithoutOptimal(null), null);
});

test('a web-only route in the store edition shows where it is instead', () => {
  const screen = store.tlScreenFor('library/steady');
  assert.ok(screen && screen.elsewhere);
  const el = { innerHTML: '' };
  screen.render(el, 'library/steady');
  assert.match(el.innerHTML, /Steady state is on therapylog\.app/);
  assert.match(el.innerHTML, /href="\/tools\/half-life-calculator\/"/);
  const ask = { innerHTML: '' };
  store.tlElsewhereScreen(ask, 'ask');
  assert.match(ask.innerHTML, /data-tl-back/, 'a bare route gets its own Back');
  assert.doesNotMatch(ask.innerHTML, /href=/);
  assert.ok(!web.tlScreenFor('library/steady') || !web.tlScreenFor('library/steady').elsewhere);
});
