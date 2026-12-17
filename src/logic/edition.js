/* Two editions, one codebase (docs/STORE-BUILDS-NOTES.md, decided 15 December
 * 2026).
 *
 *   web     therapylog.app/app: everything.
 *   store   the App Store and Google Play builds: a record-keeping app. Logging
 *           and round alerts, supply and cost, bloodwork against the person's
 *           own lab ranges, trends and the physician report, symptoms and blood
 *           pressure against dose changes, photos, the lab scanner as a way to
 *           enter values, and the encyclopedia as reference.
 *
 * The store edition leaves out dose and reconstitution calculators, reported
 * doses, protocol templates, stacking, steady-state and level curves, the PCT
 * builder, the interaction checker, the side-effect management guide,
 * TherapyLog's own "optimal" bloodwork bands, and the assistant (web only for
 * the first submission). Those live on therapylog.app, and the store edition
 * links out to the public pages, which open in Safari (shell/native.js in
 * therapylog-app adds ?from=ios so the site shows no purchase options).
 *
 * The edition is the platform: a native build is the store edition. A browser
 * can preview it with ?edition=store (kept for the tab, cleared by
 * ?edition=web). tests/edition.test.js fails if a route is added without being
 * classified here, so nothing new reaches the store build by default.
 */

/* Every route in TL_ROUTES (src/ui/shell.js), and which editions show it. */
var TL_ROUTE_EDITION = {
  today: 'both', 'home/customize': 'both',
  protocol: 'both', 'protocol/levels': 'web',
  log: 'both', 'log/labs': 'both', 'log/symptom': 'both',
  health: 'both', 'health/bloodwork': 'both', 'health/trend': 'both', 'health/panels': 'both',
  'health/report': 'both', 'health/bp': 'both', 'health/readings': 'both', 'health/body': 'both',
  'health/measure': 'both', 'health/photos': 'both', 'health/checkins': 'both', 'health/cycle': 'both',
  library: 'both', 'library/compounds': 'both', 'library/compound': 'both', 'library/tools': 'both',
  'library/templates': 'web', 'library/interactions': 'web', 'library/steady': 'web',
  'library/cost': 'both', 'library/pct': 'web', 'library/bodycomp': 'both', 'library/symptoms': 'both',
  'library/syringe': 'web', 'library/stack': 'web', 'library/sidefx': 'web',
  settings: 'both', 'settings/rounds': 'both', profile: 'both', history: 'both',
  ask: 'web', 'ask/settings': 'web'
};

/* Where a web-only route's material lives on the public site, for the store
   edition's "on therapylog.app" card. null: no public page; the card says the
   feature is in the web app and offers nothing to open. */
var TL_ROUTE_ELSEWHERE = {
  'protocol/levels': '/tools/half-life-calculator/',
  'library/templates': null,
  'library/interactions': '/tools/stack-checker/',
  'library/steady': '/tools/half-life-calculator/',
  'library/pct': null,
  'library/syringe': '/tools/syringe-builder/',
  'library/stack': null,
  'library/sidefx': null,
  ask: null,
  'ask/settings': null
};

/* The public calculators and references the store edition's Tools screen
   links to, in that order. */
var TL_STORE_WEB_TOOLS = [
  { href: '/tools/peptide-reconstitution-calculator/', icon: 'drop', title: 'Reconstitution calculator', sub: 'Vial, water and dose to syringe units' },
  { href: '/tools/half-life-calculator/', icon: 'wave-sine', title: 'Half-life calculator', sub: 'How long a compound stays in the body' },
  { href: '/tools/syringe-builder/', icon: 'syringe', title: 'Syringe builder', sub: 'Several compounds in one draw' },
  { href: '/tools/stack-checker/', icon: 'intersect', title: 'Stack checker', sub: 'Known interactions between compounds' },
  { href: '/compounds/', icon: 'books', title: 'Compound pages', sub: 'Reported protocols, with sources' }
];

/* Pieces of the old app the store edition never shows, whatever calls them:
   whole old pages, and tabs of the old Tools and Cycle pages. */
var TL_STORE_PAGES_OUT = ['ai', 'stack', 'encyclopedia'];
var TL_STORE_TOOL_TABS_OUT = ['calc', 'interact', 'manage', 'pct', 'syringe', 'templates'];
var TL_STORE_CYCLE_TABS_OUT = ['levels'];

/* Today's hero views that are level curves. */
var TL_STORE_HERO_OUT = ['levels', 'system'];

/* Lines of the old log page's medication list the store edition leaves out:
   the anabolic steroid and SARM groups. Anything can still be logged by name. */
var TL_STORE_LOG_GROUPS_OUT = ['Anabolic / AAS', 'SARMs'];

function tlEditionFrom(env) {
  if (env && env.native) return 'store';
  if (env && env.override === 'store') return 'store';
  return 'web';
}

function tlEdition() {
  var native = false, override = null;
  try { native = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()); } catch (e) {}
  try { override = sessionStorage.getItem('tl-edition'); } catch (e) {}
  return tlEditionFrom({ native: native, override: override });
}

function tlIsStore() { return tlEdition() === 'store'; }

/* Whether a route shows in an edition (the current one by default). The web
   shows everything; the store edition only what is marked 'both', so a route
   this table does not know stays out of it. */
function tlRouteAllowed(name, edition) {
  if ((edition || tlEdition()) !== 'store') return true;
  return TL_ROUTE_EDITION[name] === 'both';
}

/* Which compounds the store edition lists in its pickers: prescription drugs,
   supplements and peptides. Others are typed in by name. `status` is the
   Library's reading of the regulatory text ('Rx', 'Supplement' or
   'Research'); `group` is its class chip ('peptides', 'testosterone', ...). */
function tlStoreListsCompound(status, group) {
  return status === 'Rx' || status === 'Supplement' || group === 'peptides' || group === 'glp1';
}

/* A lab range without TherapyLog's own "optimal" band: the store edition
   compares results with the reference range only. */
function tlWithoutOptimal(range) {
  if (!range || typeof range !== 'object') return range;
  var out = {};
  for (var k in range) if (Object.prototype.hasOwnProperty.call(range, k) && k !== 'olo' && k !== 'ohi') out[k] = range[k];
  return out;
}
