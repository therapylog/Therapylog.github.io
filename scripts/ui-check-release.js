#!/usr/bin/env node
/* The release round trip, as someone would do it (Phase 7).
 *
 * With a plan on the demo record: Settings, Export, the backup file; then
 * "Delete all data", which empties the app and starts onboarding again;
 * then onboarding's "Restore from a backup" with that file, which brings
 * back every entry, the protocol, the profile and the settings, and lands
 * on Today. The photos are said to be outside the backup, so the restore
 * leaves them out, as the screens say.
 *
 *   node scripts/ui-check-release.js
 */
let chromium;
try { ({ chromium } = require('playwright-core')); }
catch (e) {
  try { ({ chromium } = require('playwright')); }
  catch (e2) { console.error('ui-check-release: playwright is not installed — skipping.'); process.exit(0); }
}
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
               '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };
const SHOTS = process.env.SHOTS || null;
const DEMO = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'demo-backup.json'), 'utf8')).data;

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, base: 'http://127.0.0.1:' + server.address().port }));
  });
}

const results = [];
const t = (name, ok, detail) => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const PAID = (now) => JSON.stringify({ tier: 'pro', status: 'active', expires: null, plan: 'yearly', lifetime: false,
  willRenew: true, key: 'TL-TEST-TEST-TEST', email: null, verifiedAt: now - 60000, source: 'license' });
/* Thursday 19 November 2026, 06:00: no round due yet, so no banner. */
const CLOCK = new Date(2026, 10, 19, 6, 0, 0);

async function open(browser, base, opts) {
  const context = await browser.newContext({ viewport: { width: opts.width || 390, height: 844 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [], dialogs = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss().catch(() => {}); });
  await page.route('**/*', (route) => (route.request().url().startsWith(base + '/') || /^(blob|data|about):/.test(route.request().url())
    ? route.continue() : route.abort()));
  await page.clock.install({ time: CLOCK });
  await page.addInitScript(([record, theme, ent]) => {
    try {
      if (sessionStorage.getItem('tl-test-seeded')) return;
      sessionStorage.setItem('tl-test-seeded', '1');
      localStorage.setItem('tl-ob-done', '1');
      localStorage.setItem('tl-theme', theme);
      localStorage.setItem('tl-disclaimer-done', JSON.stringify({ v: 2, at: new Date().toISOString(), age18: true }));
      localStorage.setItem('tlv2', record);
      if (ent) localStorage.setItem('tl_ent', ent);
    } catch (e) {}
  }, [JSON.stringify(opts.record || DEMO), opts.theme || 'dark', opts.paid ? PAID(CLOCK.getTime()) : null]);
  await page.goto(base + '/app.html' + (opts.hash || '#/settings'), { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.classList.contains('tl-shell') && !!document.getElementById('tl-tabs').firstChild);
  await page.waitForTimeout(250);
  return { context, page, errors, dialogs };
}

const shot = async (page, name, full) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: !!full });
};
const record = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tlv2') || 'null'));

const fit = (page, sel) => page.evaluate((sel) => {
  const box = document.querySelector(sel);
  const out = { unnamed: [], small: [], tiny: [], overflow: 0 };
  if (!box) return { missing: sel };
  box.querySelectorAll('button,a,input,select,textarea').forEach((el) => {
    if (el.offsetParent === null) return;
    const r = (el.closest('.ds-seg') || el).getBoundingClientRect();
    const name = (el.getAttribute('aria-label') || el.textContent || el.value || el.placeholder || '').trim() ||
      (el.id && document.querySelector('label[for="' + el.id + '"]') ? 'label' : '');
    if (!name) out.unnamed.push(el.outerHTML.slice(0, 80));
    if (r.height < 43.5) out.small.push((name || el.tagName).slice(0, 30) + ' ' + Math.round(r.height));
  });
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode, el = n.parentElement;
    if (!n.textContent.trim() || !el || el.offsetParent === null || el.closest('.ds-sr')) continue;
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size < 12) out.tiny.push(n.textContent.trim().slice(0, 20) + ' ' + size);
  }
  out.overflow = Math.max(0, document.documentElement.scrollWidth - innerWidth);
  return out;
}, sel);
const fitOk = (f) => f && !f.missing && !f.unnamed.length && !f.small.length && !f.tiny.length && f.overflow <= 0;
const fitDetail = (f) => JSON.stringify(f).slice(0, 300);


(async () => {
  const { server, base } = await serve();
  const launch = { args: ['--no-sandbox'] };
  if (process.env.CHROMIUM_PATH) launch.executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(launch);
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'tl-release-'));
  const { context, page, errors, dialogs } = await open(browser, base, { paid: true });
  /* A setting and a dose change, so the round trip carries more than entries. */
  await page.evaluate(() => { const d = gd(); tlSetSetting(d, 'units', 'metric'); tlSetSetting(d, 'figure', 'female'); sd(d); });
  const before = await record(page);
  const summary = (d) => ({ entries: (d.entries || []).length, proto: d.proto && d.proto.name, profile: d.profile && d.profile.name,
    units: d.settings && d.settings.units, figure: d.settings && d.settings.figure, bodyComp: (d.bodyComp || []).length, photos: (d.photos || []).length,
    protocol: !!d.protocol });
  const was = summary(before);
  t('the demo record to start from', was.entries > 30 && !!was.proto && was.units === 'metric', JSON.stringify(was));

  await page.evaluate(() => tlGo('settings')); await page.waitForTimeout(250);
  await page.click('[data-set="export"]'); await page.waitForTimeout(150);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.click('[data-exp="json"]')]);
  const file = path.join(tmp, dl ? dl.suggestedFilename() : 'none.json');
  if (dl) await dl.saveAs(file);
  const saved = dl ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  t('Settings exports the backup file, holding the whole record', !!saved && saved.appName === 'TherapyLog' && summary(saved.data || saved).entries === was.entries, dl && dl.suggestedFilename());

  await page.click('[data-set="wipe"]'); await page.waitForTimeout(150);
  await page.click('#tl-confirm [data-tl-confirm="action"]');
  await page.waitForTimeout(2200);
  await page.waitForLoadState('load');
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => ({ entries: (gd().entries || []).length,
    terms: !!document.querySelector('[data-ob="accept"]') && document.querySelector('[data-ob="accept"]').offsetParent !== null }));
  t('"Delete all data" empties the app and starts again at the terms', after.entries === 0 && after.terms, JSON.stringify(after));
  await page.click('[data-ob="accept"]'); await page.waitForTimeout(300);
  t('  accepting them leads to the first step, which offers a restore', await page.evaluate(() => { const b = document.querySelector('[data-ob="restore"]'); return !!b && b.offsetParent !== null; }));
  const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 4000 }).catch(() => null), page.click('[data-ob="restore"]')]);
  if (chooser) await chooser.setFiles(file);
  await page.waitForTimeout(1500);
  const back = await record(page);
  const now = summary(back || {});
  t('onboarding\'s "Restore from a backup" brings back every entry, the protocol and the profile', now.entries === was.entries && now.proto === was.proto && now.profile === was.profile && now.protocol === was.protocol,
    JSON.stringify(now));
  t('  and the settings (units, figure) and body composition', now.units === 'metric' && now.figure === 'female' && now.bodyComp === was.bodyComp, JSON.stringify(now));
  const landed = await page.evaluate(() => ({ route: window.tlRoute, today: !!document.querySelector('#tl-screen .tl-today') }));
  t('  and lands on Today', landed.route === 'today' && landed.today, JSON.stringify(landed));
  t('no browser dialogs, no page errors', !dialogs.length && !errors.length, dialogs.concat(errors).join(' | ').slice(0, 300));
  await context.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  await browser.close();
  server.close();
  const failed = results.filter((x) => !x).length;
  console.log(`\nui-check-release: ${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
