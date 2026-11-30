#!/usr/bin/env node
/* Release hardening, across every screen (Phase 5).
 *
 * Every route the shell knows, opened with a plan on the demo record: no
 * emoji used as an icon in anything visible, no browser dialog (prompt,
 * confirm, alert) and no page error on the way. Every clickable element the
 * old pages draw is a button to a screen reader and a keyboard (role, tab
 * stop, Enter clicks it), and a button that is only "✕" has a name. And the
 * source has no prompt(), confirm() or alert() call left.
 *
 *   node scripts/ui-check-hardening.js
 */
let chromium;
try { ({ chromium } = require('playwright-core')); }
catch (e) {
  try { ({ chromium } = require('playwright')); }
  catch (e2) { console.error('ui-check-hardening: playwright is not installed — skipping.'); process.exit(0); }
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
  await page.goto(base + '/app.html' + (opts.hash || '#/today'), { waitUntil: 'load' });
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
  /* The source: no browser dialog calls outside comments. */
  const src = fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const calls = (src.match(/(^|[^\w.$])(window\.)?(prompt|confirm|alert)\s*\(/gm) || []);
  t('app.html calls no prompt(), confirm() or alert()', calls.length === 0, calls.slice(0, 5).join(' | '));

  const { server, base } = await serve();
  const launch = { args: ['--no-sandbox'] };
  if (process.env.CHROMIUM_PATH) launch.executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(launch);
  /* A free plan sees other panels (locked cards, the upgrade screen). */
  {
    const free = await open(browser, base, {});
    const routes = await free.page.evaluate(() => Object.keys(TL_ROUTES).filter((r) => !TL_ROUTES[r].param));
    const seen = {};
    for (const r of routes) {
      await free.page.evaluate((r) => tlGo(r), r);
      await free.page.waitForTimeout(200);
      const hits = await free.page.evaluate(() => {
        const re = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2B50}]/u, out = [];
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (w.nextNode()) {
          const n = w.currentNode, el = n.parentElement, text = n.textContent.replace(/[\u2713\u2715\u26A0\uFE0F]/g, '');
          if (el && re.test(text) && !el.closest('input,textarea,script,style') && el.offsetParent !== null && el.getBoundingClientRect().height > 0) out.push(n.textContent.trim().slice(0, 50));
        }
        const o = document.getElementById('tl-upgrade-overlay'); if (o) o.remove();
        return out;
      });
      if (hits.length) seen[r] = hits;
    }
    t(`free plan: no emoji used as an icon on any of the ${routes.length} screens, the upgrade screen included`, !Object.keys(seen).length, JSON.stringify(seen).slice(0, 400));
    t('  and no browser dialogs or page errors', !free.dialogs.length && !free.errors.length, free.dialogs.concat(free.errors).join(' | ').slice(0, 300));
    await free.context.close();
  }

  const { context, page, errors, dialogs } = await open(browser, base, { paid: true });
  const routes = await page.evaluate(() => Object.keys(TL_ROUTES).filter((r) => !TL_ROUTES[r].param).concat(['library/compound/tc', 'health/trend/tott']));
  const emoji = {}, unnamed = {}, unreachable = {};
  for (const r of routes) {
    await page.evaluate((r) => tlGo(r), r);
    await page.waitForTimeout(250);
    const res = await page.evaluate(() => {
      const re = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2B50}]/u;
      const vis = (el) => el && el.offsetParent !== null && el.getBoundingClientRect().height > 0;
      const out = { emoji: [], unnamed: [], unreachable: [] };
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) {
        const n = w.currentNode, el = n.parentElement;
        /* ✓ ✕ ⚠ are typography, not icons. */
        const text = n.textContent.replace(/[✓✕⚠️]/g, '');
        if (!el || !re.test(text) || el.closest('input,textarea,script,style') || !vis(el)) continue;
        out.emoji.push(n.textContent.trim().slice(0, 50));
      }
      document.querySelectorAll('input[placeholder],textarea[placeholder]').forEach((i) => { if (vis(i) && re.test(i.placeholder)) out.emoji.push('placeholder: ' + i.placeholder.slice(0, 40)); });
      document.querySelectorAll('button').forEach((b) => { if (vis(b) && b.textContent.trim() === '✕' && !b.getAttribute('aria-label')) out.unnamed.push(b.outerHTML.slice(0, 80)); });
      document.querySelectorAll('div[onclick],span[onclick],li[onclick]').forEach((d) => {
        if (vis(d) && (d.getAttribute('role') !== 'button' || d.getAttribute('tabindex') !== '0')) out.unreachable.push(d.outerHTML.slice(0, 80));
      });
      return out;
    });
    if (res.emoji.length) emoji[r] = res.emoji;
    if (res.unnamed.length) unnamed[r] = res.unnamed;
    if (res.unreachable.length) unreachable[r] = res.unreachable;
  }
  t(`no emoji used as an icon on any of the ${routes.length} screens`, !Object.keys(emoji).length, JSON.stringify(emoji).slice(0, 400));
  t('  every "✕" button has a name', !Object.keys(unnamed).length, JSON.stringify(unnamed).slice(0, 300));
  t('  every clickable element the old pages draw is a button to a keyboard and a screen reader', !Object.keys(unreachable).length, JSON.stringify(unreachable).slice(0, 300));

  /* A keyboard can use one: the stack builder's goal cards. */
  await page.evaluate(() => tlGo('library/stack'));
  await page.waitForTimeout(300);
  const card = await page.$('#page-stack [onclick^="showGoalResult"], [onclick^="showGoalResult"]');
  let opened = false;
  if (card) {
    await card.focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    opened = await page.evaluate(() => !!document.querySelector('[onclick^="showGoals"]') && document.querySelector('[onclick^="showGoals"]').offsetParent !== null);
  }
  t('  Enter on a focused one does what a tap does (a goal card opens its result)', !!card && opened);

  /* The supply count is an in-app sheet now, not the browser's prompt(). */
  await page.evaluate(() => tlSetSupply('BPC-157'));
  await page.waitForTimeout(150);
  await page.fill('#tl-supply-n', 'two');
  await page.click('[data-sup="save"]');
  const err = await page.textContent('#tl-supply-err');
  await page.fill('#tl-supply-n', '2');
  await page.click('[data-sup="save"]');
  await page.waitForTimeout(150);
  t('the supply count is a sheet: a word is refused, a number is saved', err === 'Enter a number of vials, 0 or more.' && (await record(page)).supply['BPC-157'].vials === 2 && !(await page.$('#tl-supply-n')));
  t('no browser dialogs and no page errors on any screen', !dialogs.length && !errors.length, dialogs.concat(errors).join(' | ').slice(0, 300));
  await context.close();
  await browser.close();
  server.close();
  const failed = results.filter((x) => !x).length;
  console.log(`\nui-check-hardening: ${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
