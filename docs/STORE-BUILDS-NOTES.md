# Notes for the store builds (iOS and Android)

**Un-parked 15 December 2026.** The plan below was agreed with Joel that day:
ship an App Store edition built from the same code as the web app, submit it
as soon as the review fixes and on-device storage are done, and add Apple's
platform features in updates after that. What is built so far is under
*Progress* below.
The technical checklist from the redesign follows the plan, unchanged.

## Progress (16 December 2026)

- **Store edition switch: built** (`src/logic/edition.js`, `src/ui/edition.js`,
  `tests/edition.test.js`). The edition is the platform: a native build is the
  store edition; a browser previews it with `?edition=store`. Every route is
  classified in `TL_ROUTE_EDITION`, and the test fails on an unclassified one.
  A web-only route in the store edition shows where its material lives on
  therapylog.app instead of the feature. Covered: Tools (no calculator, links
  out), Today (no level curves, the bar searches the Library), compound pages
  (no reported doses, a link to the public page, "Not FDA-approved" in place of
  "Research only"), Protocol (no interactions, templates or levels chart), the
  picker (prescription, supplements and peptides; anything else typed),
  optimal bands, Pro (store features, App Store prices, "Already have Pro?
  Enter your key"), Settings, and the old pages and tabs behind them.
- **Site: `?from=ios` built.** Every public page sets `html.from-ios` for the
  visit, and `site.css` hides Pro, checkout and links into the web app.
- **Native foundation: built** in therapylog-app PR #12 (Capacitor 9, overrides
  retired, redesign synced, alerts by round, the record mirrored to files).
- Still to do for the first submission: App Store Server API verification and
  notifications, keys limited to 3 devices, "Use Pro on the web", the welcome
  email and in-app welcome, downloads and printing in the native shell, then
  TestFlight and the submission.

## Why Apple said no

Submission `898a4a18`, version 1.0.1 (8), reviewed 22 June 2026 on an iPad
Air (5th generation), iPadOS 26.5. Three separate issues:

| Guideline | What Apple said | Where it stands |
|---|---|---|
| 2.1(a) crash | Crashed on Log tab, then the Camera button. | Cause: no `NSCameraUsageDescription`. Fixed after the review by the *Declare camera and photo-library usage* step in `therapylog-app/codemagic.yaml`. Never resubmitted. Apple tested on an iPad, so the next build is tested on one too. |
| 2.1(b) purchases | Couldn't find *TherapyLog Pro* or *Pro — Annual*; reminded that the Paid Apps Agreement must be accepted. | The redesign has a plain path: **Settings → Upgrade to Pro → TherapyLog Pro → Monthly or Annual**, every locked feature opens the same screen, and **Settings → Restore purchases** is always there. The reply gives those steps. |
| 1.4.1 safety | "Provides medical related data, health related measurements, diagnoses or treatment advice without the appropriate regulatory clearance." Asked for regulatory approval documents. | There is no clearance and none is planned. The answer is the App Store edition below, plus a reply explaining that it is a personal record-keeping tool: the FDA lists software that gives patients simple tools to organize and record their health information among things that are not devices, and leaves self-management software alone while it gives no specific treatment or treatment suggestions. Guideline 1.4.2 (dose calculators only from manufacturers, hospitals, universities, insurers, pharmacies or with FDA approval) is why the calculators come out. **The attorney reads the reply before it is sent.** |

## Decided (15 December 2026)

- **Two editions, one codebase.** The web app (therapylog.app/app) keeps
  everything. The App Store edition is a record-keeping app. A build flag
  chooses the edition, and CI fails if anything on the store exclusion list
  reaches the store build.
- **The App Store edition keeps:** logging and round reminders; supply counts,
  refill alerts and monthly cost; bloodwork the person enters, shown against
  their own lab's reference ranges; trends across panels and the physician
  PDF; symptom and blood pressure logs against dose changes; progress photos;
  the lab scanner as a way to enter values (it reads the report, it does not
  interpret it); the encyclopedia as reference: what a compound is, how it
  works, half-life, side effects, which labs to watch.
- **The App Store edition drops:** dose and reconstitution calculators,
  starting doses, titration; protocol templates, stacking, steady-state and
  level curves; the cycle tracker and PCT builder; steroid and cycle content
  outside the encyclopedia; TherapyLog's own "optimal" bloodwork bands.
- **Links out, never in.** What the store edition drops is reached through
  links to the public pages on therapylog.app (compound, marker and tool
  pages), opened in Safari, never in an in-app web view. Each link carries
  `?from=ios`, and the site hides every purchase and checkout element for that
  visit (Guideline 3.1.1 outside the US storefront; link-out purchases in the
  US are allowed but carry a commission still being set in court). The review
  notes say plainly where that material lives.
- **One Pro, one price: $9.99 a month, $99.99 a year**, through Stripe on the
  web and In-App Purchase on iOS.
  - A web subscription unlocks Pro in the iPhone app (Guideline 3.1.3(b),
    Multiplatform Services). In-App Purchase stays on offer in the app, which
    that guideline requires.
  - An iPhone subscription shows a key in Settings ("Use Pro on the web") that
    unlocks Pro on the web, calculators and assistant included.
  - The app never mentions web prices.
- **The public reference pages and calculators stay free.** They are how
  people find TherapyLog. Pro on the web is everything that works with the
  person's own log.
- **No bring-your-own-key plan on iOS** (unchanged from below).
- **Welcome.** Web buyers get a welcome email through Resend explaining the
  web toolbox, the iPhone app, the key, and sending a stack to the phone.
  iPhone buyers get an in-app welcome, because Apple does not share their
  email, with an optional "email me my web key".
- **Sync is not iCloud.** Guideline 5.1.3(ii) bars apps from storing personal
  health information in iCloud. Data TherapyLog writes *into Apple Health*
  (weight, body composition, blood pressure) syncs across the person's devices
  through Health itself. Everything else waits for TherapyLog's own
  end-to-end encrypted sync (step 4), which covers iPhone, iPad, web and
  Android in one system. Attorney sign-off before that is built.

## Release order

**1. First submission (iOS)**
- Store edition flag, exclusions and CI guard (this repo).
- **Data off web-view storage.** iOS can evict a web view's localStorage and
  IndexedDB when the phone runs low on space, and that is where the native app
  keeps logs today. Move logs to native storage and photos to files
  (`therapylog-app`). This goes first among the native work.
- Native shell refresh: Capacitor 6 to 8, retire the stale `shell/overrides`
  (see *Before the next sync-app.js* below), sync the redesign, the fonts,
  round alerts from `tlAlertPlan`, Info.plist usage strings.
- Purchases that work end to end:
  - `APPLE_SHARED_SECRET` is not set in Vercel, so `verify-license` refuses
    every App Store receipt today. Move the check to the App Store Server API
    (Apple has deprecated `verifyReceipt`).
  - App Store Server Notifications revoke Pro on refund or cancellation
    (Stripe already does).
  - "Already Pro? Enter your key" and "Use Pro on the web" on iPhone.
  - Keys limited to a set number of active devices (today a key works on any
    number).
- Site: `?from=ios` hides every purchase element.
- Welcome email and in-app welcome.
- TestFlight (internal) on an iPhone and an iPad. Then submit with review notes
  and one reply covering all three issues above.

**2. First updates**
- Apple Health, read and write: weight, body composition, waist, blood
  pressure; Apple Watch heart rate, resting heart rate, HRV, sleep, workouts.
  Smart scales, blood pressure cuffs and glucose monitors that write to Health
  come along, so on iPhone this covers most of the Bluetooth plan.
  `@capgo/capacitor-health` also covers Health Connect on Android.
- Face ID App Lock (built in June, parked).
- Round alerts with a "Log round" action; they show on Apple Watch with no
  Watch app.
- **Send to phone:** a stack built on the web travels as a file or QR code and
  merges into the iPhone protocol without touching logs (today restore
  replaces everything and is only offered at onboarding).
- **Add to my log:** each web calculator gets a button that opens the iPhone
  app with the dose filled in; the person saves it. Needs
  `apple-app-site-association` on the site, easier once the site is on Vercel
  (PR #63). Disclosed in the review notes.

**3. Next**
- Health Records lab results: FHIR records from the health systems people
  connect in the Health app, keyed by LOINC into `MARKER_REGISTRY`. Needs the
  Clinical Health Records capability; Apple may reject apps that misuse it.
- Read medications and dose events from Apple Health (iOS 26, read-only;
  apps cannot write dose events, so TherapyLog's log cannot live there).
- On-device lab scanning with Apple's text recognition: no upload, no AI.

**4. Bigger**
- End-to-end encrypted sync across iPhone, iPad, web and Android, with a
  recovery code.
- Home and Lock Screen widgets, Siri (App Intents), an Apple Watch app.

## Decisions, 15 December 2026 (late)

Joel answered the open questions the same night:

1. **AI assistant: web only for the first iOS submission.** It stays in the web
   app as a Pro feature. iPhone subscribers reach it through their web key.
   It may come to iOS in an update once the app is approved.
2. **iPhone log picker:** prescription compounds listed, plus "add your own" so
   anything can be logged by name.
3. **Research peptides stay in the store edition** as encyclopedia reference
   and logging, with no dosing, each carrying a plain regulatory-status line
   (not FDA-approved). Wording to settle with the attorney: "research use only"
   next to a dose log reads as a contradiction to a reviewer (a label that
   says "not for human use" beside a record of human use), so the status line
   should state the fact without that phrase. If Apple flags it, the reply is
   that the entries are reference material and the app records what people
   already do; it gives no dosing.
4. **iPad in the first release:** yes.
5. **Bring-your-own-key: $7.99 a month, $79.99 a year.** Checked in Stripe on
   15 December: there are no paying subscribers yet (two customer records,
   both Joel's own tests), so nobody is grandfathered. New Stripe prices, then
   swap `STRIPE_BYOK_MONTHLY_PRICE` and `STRIPE_BYOK_ANNUAL_PRICE`.
6. **Device limit per key:** 3 active devices.
7. **Lifetime is retired.** `create-pro-subscription.js` already stopped
   selling it on 24 August 2026, and Stripe shows no lifetime buyers to honour.
   The app's remaining "Lifetime license" display text can go with the next
   cleanup.
8. **Google Play: submit the same store edition**, in parallel with iOS. Its
   own follow-up session in this project.
9. **App Store listing:** Health & Fitness, age rating 18+.
10. **Domain to Vercel: go.** PR #63 merged on 15 December; `therapylog.app`
    and `www` (308 to the apex) added to the Vercel project; DNS at
    Squarespace switches the apex A records and the `www` CNAME only, leaving
    every email and verification record alone. Once Vercel serves the domain,
    the repository goes private.

**Vercel plan.** The team is on Hobby, which Vercel limits to personal,
non-commercial use. TherapyLog takes payments through its Vercel API, so the
team should move to Pro.

## Owner tasks (only Joel can do these)

- Accept the Paid Apps Agreement (App Store Connect → Business).
- Check the Small Business Program enrolment went through (15% instead of 30%).
- Create an In-App Purchase key for the App Store Server API (App Store
  Connect → Users and Access → Integrations) and put it in Vercel.
- Once the endpoint exists, set the App Store Server Notifications URL.
- Attorney: the 1.4.1 reply before it is sent; encrypted sync before it is
  built.

---

# Technical checklist from the redesign

The native apps are built in `therapylog/therapylog-app`. Its `www/index.html`
is generated by `scripts/build-shell.js` from `vendor/app.html` (a copy of this
repo's `app.html`, pulled by `scripts/sync-app.js`) plus `shell/overrides/*.js`
and `shell/native.js`. `vendor/app.html` there is still the 5 September copy.

## Before the next `sync-app.js`

- **Delete `shell/overrides/importData.js` and `shell/overrides/sd.js`.** Both
  are frozen copies of the pre-redesign functions, with no native-only branch.
  If they stay, the generated build replaces this repo's `importData` and `sd`
  with the old ones, and restoring a backup on a phone silently drops the
  redesign's keys (`doseChanges` today; `protocol`, `settings` and `v` once
  the new screens write them). Found by the Phase 1 review, finding 12.
  After deleting, run `node scripts/build-shell.js` and check that
  `importData` in `www/index.html` contains the `tlImportModel(` call.
- Review every other file in `shell/overrides/` the same way. The shell README
  says most are drift, not platform differences. Any override of a function the
  redesign changed (for example `renderPKLevels`, `scheduleAllReminders`,
  `checkAndFireReminder`) has to be retired or rewritten, or the store build
  runs old behaviour under the new screens.
- Copy the new font files into `www/vendor/fonts/`: `inter-latin-400.woff2`,
  `inter-latin-500.woff2`, `inter-latin-ext-400.woff2`,
  `inter-latin-ext-500.woff2`, `phosphor-regular.woff2`,
  `phosphor-fill.woff2`, with `Inter-LICENSE.txt` and
  `Phosphor-LICENSE.txt`. The stylesheet loads them from `/vendor/fonts/`.
  Without them the app falls back to the system font and the icons are blank.

## Notifications

- The redesign sends one alert per round, not one per compound.
  `src/logic/alerts.js` has the text and `tlAlertPlan(protocol, entries, from,
  days)` returns `{ at, alert }` for every round to schedule.
  `TLNative.reschedule` in `shell/native.js` still schedules per compound from
  `proto` and `reminderTimes`; it needs to schedule from `tlAlertPlan` instead.
- The round alert has two actions, "Log {round} round" and "Open"
  (LocalNotifications action types). "Log round" should call `tlLogRound` and
  then show the "logged" notification from `tlRoundLoggedAlert`, with Undo.
- The discreet variant hides compound names on the lock screen.
- The supply alert comes from `tlSupplyAlerts`.

## App Store

- Camera and photo library usage strings in `ios/App/App/Info.plist`
  (`NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`, and
  `NSPhotoLibraryAddUsageDescription` if photos are saved). No Info.plist is
  committed today, so the camera crashes the app. Commit the `ios` folder or
  write the keys from a post-sync script.
- Restore Purchases: `tlRestorePurchases()` already starts the App Store
  restore on iOS. Settings (screen 5b) shows the row permanently.
- No bring-your-own-key plan on iOS; both upgrade gates sell Pro.
- Steroid and cycle content is stripped from store builds except in the
  Encyclopedia. That needs a build flag; the web build keeps everything.

## Play Store

- Its own price point and feature set, decided later.
- The bring-your-own-key plan is allowed here.
