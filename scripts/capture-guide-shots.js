#!/usr/bin/env node
/*
 * Capture the screenshots used by guide.html. OPTIONAL — needs playwright-core.
 *
 *     npm install playwright-core && node scripts/capture-guide-shots.js
 *
 * Loads the app's own demo patient (fictional — no real health data), seeds a Pro
 * entitlement, stubs every API call, and photographs each screen the guide talks
 * about. Re-run it after a UI change so the manual never shows a stale app.
 */
const fs = require("fs");
const path = require("path");
const http = require("http");

/* playwright (which finds its own browser) if it is installed, else
   playwright-core with a Chromium found on disk. */
let chromium, OWN_BROWSER = false;
try { ({ chromium } = require("playwright")); OWN_BROWSER = true; }
catch (e) {
  try { ({ chromium } = require("playwright-core")); }
  catch (e2) { console.error("capture-guide-shots: playwright is not installed — skipping."); process.exit(0); }
}

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "assets", "guide");
const EXE = ["/opt/pw-browsers/chromium",
             "/opt/pw-browsers/chromium-1194/chrome-linux/chrome",
             "/opt/pw-browsers/chromium/chrome-linux/chrome",
             process.env.CHROMIUM_PATH].filter(Boolean).find((p) => fs.existsSync(p));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json",
  ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };

function serve() {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/, "") || "index.html";
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((r) => server.listen(0, "127.0.0.1", () => r({ server, port: server.address().port })));
}

const AI_ANSWER = `**Short answer:** at 640 ng/dL total T with sensitive E2 at 27 pg/mL, your ratio is reasonable and I would not change your AI dose on this panel alone.

**What stands out**
- Hematocrit 52% is above the lab's range (38.3–48.6). This is the number to watch on TRT — it is the most common reason to adjust dose or donate.
- Total T is mid-range and E2 tracks it proportionally, which is usually what you want.

**Evidence tiers**
- *Established clinical use:* haematocrit monitoring on testosterone therapy is standard of care.
- *Community practice:* therapeutic phlebotomy at 52–54% is common but not a guideline threshold.

**What I would do**
1. Recheck CBC in 6–8 weeks before acting.
2. Hydrate properly before the draw — dehydration inflates haematocrit.
3. Take 52% to your prescriber rather than self-treating.

This is educational, not a diagnosis — bring the trend to your clinician.`;

(async () => {
  if (!OWN_BROWSER && !EXE) { console.error("capture-guide-shots: no Chromium found — skipping."); process.exit(0); }
  const { server, port } = await serve();
  const browser = await chromium.launch(Object.assign({ headless: true, args: ["--no-sandbox"] }, OWN_BROWSER ? {} : { executablePath: EXE }));
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: "dark" });

  /* Never touch the real API while taking pictures. */
  await page.route("**/api/**", async (route) => {
    const url = route.request().url();
    if (url.includes("ai-research")) {
      return route.fulfill({ status: 200, contentType: "application/json",
        body: JSON.stringify({ content: [{ type: "text", text: AI_ANSWER }], _tl_remaining: 43 }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });

  await page.addInitScript(() => {
    /* both flags: the disclaimer gate is separate from the setup wizard */
    localStorage.setItem("tl-disclaimer-done", JSON.stringify({ v: 2, at: new Date().toISOString(), age18: true }));
    localStorage.setItem("tl-ob-done", "1");
    localStorage.setItem("tl-sched-read", "2");
    localStorage.setItem("tl-theme", "dark");
    /* The assistant's one-time consent, already given, so it does not cover
       the pictures. */
    localStorage.setItem("tl_ai_ctx_ok", "1");
    localStorage.setItem("tl_ent", JSON.stringify({
      tier: "pro", status: "active", expires: Math.floor(Date.now() / 1000) + 25 * 86400,
      lifetime: false, willRenew: true, key: "TL-4RT9-K2MX-8QN3",
      verifiedAt: Date.now(), source: "license"
    }));
    localStorage.setItem("tl-last-export", String(Date.now() - 9 * 86400000));
  });
  page.on("dialog", (d) => d.accept());

  await page.goto(`http://127.0.0.1:${port}/app.html`);
  await page.waitForTimeout(1400);
  /* loadDemoData() asks first, in the app's own confirm sheet. */
  const loading = page.evaluate(() => loadDemoData());
  await page.locator('#tl-confirm [data-tl-confirm="action"]').click({ timeout: 10000 });
  await loading;
  await page.waitForTimeout(1400);

  const shots = [];
  /* The redesigned app: each shot is a route, plus whatever opens on top of
     it (the Log sheet, the site map, the license dialog). */
  const settle = async (ms) => { await page.waitForTimeout(ms || 700); };
  const closeOverlays = async () => {
    await page.keyboard.press("Escape").catch(() => {});
    await page.evaluate(() => {
      document.querySelectorAll(".ds-sheet-scrim, .tl-sheet-scrim, #tl-activate-overlay").forEach((n) => n.remove());
    });
  };
  const shoot = async (name, route, before) => {
    await closeOverlays();
    /* Through another route first, so the screen is drawn fresh from the
       demo data rather than left as it was. */
    await page.evaluate(() => { location.hash = "#/library"; });
    await settle(400);
    await page.evaluate((r) => { location.hash = "#/" + r; }, route);
    await settle(900);
    if (before) await before();
    await settle(700);
    await page.screenshot({ path: path.join(OUT, name + ".png") });
    shots.push(name);
  };

  await shoot("01-today", "today");
  await shoot("02-log-dose", "today", async () => {
    await page.evaluate(() => tlOpenLogSheet("dose"));
  });
  await shoot("03-site-map", "today", async () => {
    await page.evaluate(() => {
      const p = tlProtocol(gd(), tlEnv());
      const c = p.compounds.filter((x) => x.route === "im")[0] || p.compounds[0];
      tlOpenSiteMap({ protocol: p, compound: c, onBack: function () {}, onLog: function () {} });
    });
  });
  await shoot("04-log-labs", "log/labs");
  await shoot("05-bloodwork", "health/bloodwork");
  await shoot("06-ask", "ask", async () => {
    await page.evaluate(() => {
      const el = document.getElementById("chat-in");
      if (el) el.value = "My latest labs are in. Anything I should act on before my next injection?";
      if (typeof tlAskSend === "function") tlAskSend();
    });
    await settle(2600);
  });
  await shoot("07-settings", "settings");
  await shoot("08-activate", "settings", async () => {
    await page.evaluate(() => window.TLTier.showActivation());
  });

  await browser.close();
  server.close();
  const total = shots.reduce((a, n) => a + fs.statSync(path.join(OUT, n + ".png")).size, 0);
  console.log(`captured ${shots.length} screenshots into assets/guide (${(total / 1024 / 1024).toFixed(2)} MB)`);
  shots.forEach((n) => {
    const kb = Math.round(fs.statSync(path.join(OUT, n + ".png")).size / 1024);
    console.log(`  ${n}.png  ${kb} KB`);
  });
})();
