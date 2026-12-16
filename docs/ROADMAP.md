# Roadmap: what is left before the redesign ships

Updated 22 November 2026. This follows the build sequence in the design handoff's README (Phases 0 to 7). Each item says where it stands in the code today, not in the handoff's November counts.

Sizes: **S** is part of one working session, **M** is about one session, **L** is several sessions.

## Where things stand

| | Where | Status |
|---|---|---|
| Phase 0: baseline (backup fixture, data-model inventory, mobile-fit patch, test runner) | `main`, [#59](https://github.com/therapylog/Therapylog.github.io/pull/59) | **Live** |
| Phase 1: logic layer (protocol model, rounds, supply, alerts, sites, dose changes, confirm sheet, gates, backup, theme) and its review fixes | `main`, [#59](https://github.com/therapylog/Therapylog.github.io/pull/59) | **Live** |
| Schedule accuracy (section 1) | `main`, [#61](https://github.com/therapylog/Therapylog.github.io/pull/61), merged into the UI branch | **Live** since 22 November |
| Phase 2: design foundation (tokens, fonts, icons, components) | UI branch, [#60](https://github.com/therapylog/Therapylog.github.io/pull/60) | Done, not live |
| Phase 3: shell and navigation (five tabs, router, Ask bar, segments) | UI branch | Done, not live |
| Phase 4: screens | UI branch | **Done:** every screen in the handoff (3a, 3b, 3c, 3d + 4b, 2a, 2b, 2c, 4a, 4c, 5a, 5b, 5c, 5d, 6a, 6b, 6c, 6d); the remaining old screens wear the design's tokens (`src/ui/legacy.css`) |
| Phase 5: hardening | UI branch | **Release items done** (dialogs, clickable elements, emoji, checked by `scripts/ui-check-hardening.js`); removing the old code is after release |
| Phase 6: website templates W1 to W6 | | Not started |
| Phase 7: release checklist | | Not started |

The new UI goes live in one release, when #60 merges. Until then the live app is the old UI running on the new logic.

## 1. Schedule accuracy: fix now, on the live app (before the visual work)

**Done: live since 22 November ([#61](https://github.com/therapylog/Therapylog.github.io/pull/61)).** The reader replaces the old reading only for text it reads in full, and keeps the old reading for everything else. Nine review rounds, a sweep of every line they reported and a generated corpus of 22,866 lines found no line that reads differently and wrong. The one-time note, the "biweekly" question and the check on an unreadable schedule show on the old home screen and at the top of the redesign's Today. Left for the redesign:

- **A line the reader keeps the old reading for becomes a fixed rule when the model is stored.** "2x weekly, Sat & Sun off" keeps its old reading (twice weekly from the start day), and storing the model writes that as named days, which can fall on a rest day, and drops the note on the next save. In the new UI such a line should be a compound to check, with no rule until the user chooses one, as "biweekly" is. **S.**
- **"Every 2 weeks" and other whole-number intervals are written to the old text as a pulse** (never due on the old screens) when the model is stored, as designed before the reader could read them back. The reader now reads "Every 14 days" from the start day; writing it would keep them scheduled on the old screens, but a note naming days after it then reads as a conflict and the line falls back to daily. Revisit with the item above. **S.**

The original analysis follows.

**This is what live users notice.** The old app reads a protocol from free text with `parseFrequency()` and `parseMeds()`. Phase 1 pinned about twenty of its misreadings in the tests as suspected bugs, and left fixing them as a product call. The new protocol model reads an existing user's protocol through the same parser, so it inherits most of the same mistakes (it does read weekday names like `Mon/Thu` correctly). The new screens show a wrong reading plainly ("Daily" where the user wrote "once a week"), but the reading stays wrong until the user corrects it by hand.

The parser is shared, so one fix corrects the live old UI now and every migration into the new model later. It can go to `main` as its own small PR, without waiting for #60.

| The user wrote | The app reads it today | The right reading |
|---|---|---|
| `once a week`, `every 7 days`, `every 2 weeks`, `every other week`, `once a month`, `QOD`, `Mon/Thu`, `M/W/F` | **Daily.** A weekly injection is scheduled, reminded and counted seven times a week. | What it says |
| `3x daily`, `three times daily`, `twice a day`, `TID`, `2x/day` | Once a day | Two or three doses a day, each its own round |
| `2x per week`, `3x per week`, `3x weekly`, `Twice per week` | Once a week | That many days a week, spread out |
| `Sema, 1,000mcg, weekly` (a comma inside a number) | Dose `1`, frequency `000mcg`, so **daily**. The weekly schedule is lost. | 1,000 mcg weekly |
| A dose range, `250-500mcg` | The level chart reads **250 mg**, a thousand times the low end | No single amount: keep the text, and draw no curve |
| `10-day pulse cycle` | No dose days, reminders or refill alerts in one engine; daily in the other | "No schedule set", with a prompt to set one |
| A start date in the future | Dose days before the protocol starts | Nothing until the start date |
| Monthly, started on the 31st | No dose in months without a 31st | The last day of short months |
| `biweekly` | Twice a week | Ambiguous: ask the user (see the decisions below) |
| The app's own templates: `Split dose AM and noon`, `250mcg AM + 250mcg PM`, `Mon/Thu alongside Test injection`, `Before bed SubQ` | Once daily, in the morning | Two rounds; Monday and Thursday; the bedtime round |

The same review found three more inaccuracies in other old code:
- **Blood pressure:** a diastolic above the systolic, or a number no person has, is staged like any other reading. Fix: refuse it with a message (systolic 60 to 250, diastolic 30 to 160, systolic above diastolic). The new BP screen will do this anyway.
- **Injection sites:** a subcutaneous compound with "test" in its name is offered glute and quad sites. Fix: decide by route, not by name.
- **Refill alerts:** they only work for compound names that match the price table exactly, and they reset to a full vial on every log, so someone who logs daily is never warned. The Phase 1 supply walk already fixes this in the new UI. On the old UI the fix is to use it there too.

**Size:** M. **Risk:** existing users' reminders and checklists change on their next load. That is the point, but the change should come with a one-time note: "We now read 'once a week' as weekly. Check your protocol."

## 2. Independent review of the Phase 4 screens

An independent review of onboarding, Today, round alerts, the Log sheet, the site map and Protocol. It was started, but usage limits stopped it before any reviewer ran. It can run again after **22 November, 21:00 UTC**. Confirmed findings get fixed on the UI branch. **Size:** S to run, M to fix.

## 3. The rest of Phase 4: screens

Each screen is wired to the Phase 1 logic, matched to the design and its screenshot, and checked in both themes at 320 px, with its own browser check in CI. This is the handoff's order.

| # | Screen | What it involves | Size |
|---|---|---|---|
| 5 | ~~**Library 3a** and the compound page~~ **Done** | The 131-compound encyclopedia in the new list and page layout: classes, search, one status tag. The content is unchanged. `scripts/ui-check-library.js`. | M |
| 5 | ~~**Tools 3c**~~ **Done** | Reconstitution calculator plus the tools list, the PCT builder included. Each other tool is its own route (`#/library/pct` and so on) showing the old tool's panel without the old row of tabs, until Phase 5 restyles them. `scripts/ui-check-library-tools.js`. | M |
| 6 | ~~**Health: Bloodwork 3b**~~ **Done** | Lab panels and range bars, on the same panel reader as Today (`tlLabPanels`, `tlPanelOf`, `tlMarkerBar` in `src/logic/home.js`). A marker's trend (`#/health/trend/<key>`), every panel (`#/health/panels`), the report builder (`#/health/report`) and the lab form are still the old screens, reached from it. `scripts/ui-check-health-bloodwork.js`. | M |
| 6 | ~~**Health: BP 4c**~~ **Done** | The latest reading and its ACC/AHA category (with the AHA's note for the crisis range), 14 days of bars with dose-change markers, the averages, a validated new reading stored as the old form stored one. Device, notes, history and the Apple Health import are the old section, at `#/health/readings`. `scripts/ui-check-health-bp-body.js`. | S |
| 6 | ~~**Health: Body 6c**~~ **Done** | Weight and its 30-day chart, body fat, lean mass, FFMI and waist, a new weight (60 to 700 lb), the latest measurements; lb/kg and in/cm from the profile. The measurement form (`#/health/measure`), the daily check-in and the body-composition tool are the old forms. | S |
| 6 | ~~**Health: Photos 6d**~~ **Done** | Photos by pose, compressed to JPEG in IndexedDB `TherapyLogPhotos`, outside the record and the backup, with a zip export. Taking them is free; the first-and-latest comparison is Pro. The written check-ins are the old page at `#/health/checkins`. On iOS and Android the camera usage strings are still needed (store blockers), and moving the images to an app-owned album in the native apps is a follow-up. `scripts/ui-check-health-photos.js`. | M to L |
| 7 | ~~**Settings 5b**~~ **Done** | Profile, the plan card (Upgrade or the active plan with Manage; Restore worded per platform), backup (warning, Back up now, the weekly file, restore, export), rounds and alerts with their own screen (`#/settings/rounds`), discreet alerts, notifications, the calendar file, Appearance, the body map figure, clinic mode, History, demo data, delete all, About. `scripts/ui-check-settings.js`. | M |
| 7 | ~~**Pro 5c**~~ **Done** | Every gate opens it with the feature's name. Yearly / Monthly, and on the web the own-key plan; iOS buys through the App Store, Android takes a license key, the web starts the same checkout as pro.html. `scripts/ui-check-pro.js`. | S to M |
| 7 | ~~**Confirm 5d**~~ **Done** | The sheet in the design's tokens: the hexagon with each kind's icon in its tone, the stacked buttons (export first, the outlined action, Cancel). Behaviour unchanged; `scripts/ui-check-confirm.js` still passes. | S |
| 8 | ~~**Ask 6b**~~ **Done** | The new screen around the existing assistant: it borrows the assistant's own thread and input (so the local answers, consent, own key, allowance and memory are unchanged), with the design's header, suggestions, send button and message styling. Fixed on the way: local answers, the calculator handoff and the under-age guard had been written to a `#chat-log` that does not exist, so they never showed. The answer's sections ("What the evidence says", "Worth asking your physician") come from the assistant's prompt in the API repo. `scripts/ui-check-ask.js`. | M |
| 9 | ~~**Restyle only**~~ **Done, as one skin** | History, Profile, Clinic mode, FemCycle, the old forms and the tool and trend panels all wear the design's tokens through `src/ui/legacy.css`: the old palette's variables point at the new ones (both themes), and the old card, field, button and segmented-tab classes take the new shapes and Inter. Rebuilding any of them as its own screen later is optional. Fixed on the way: a weight entry's mood read "undefined undefined" in History and was left out of the CSV when stored as a word (the demo data does). | L in total |

## 4. Phase 5: hardening

Measured in `app.html` today:

| Item | Now | What it takes |
|---|---|---|
| Browser dialogs | **Done**: `prompt()` 0 (`tlSetSupply` is an in-app sheet), `confirm()` 0, `alert()` 0, checked in the source | |
| Clickable `div`/`span` (screen readers cannot use them) | **Done**: under the shell every one is `role="button"` with a tab stop, Enter and Space click it, and an icon-only "✕" button has a name | |
| Emoji used as icons | **Done** where anyone can see them: none on any of the 39 screens, with a plan or without (the old code still holds some in pages no route shows) | |
| Text under 12 px | **342** declarations in the old CSS | Goes with the old UI |
| Screen-reader pass (VoiceOver, TalkBack), pinch zoom, large text | | One pass over every new screen. M |
| Offline | Service worker cache v7 | Check every screen with the network off, after the old code is removed. S |
| Render only the active tab | `app.html` is 1.55 MB | Build a screen when its tab is opened. M |
| Remove the old UI code | Old pages, hub grids, `.fab-ai`, the Google Fonts request | Last, once every route has a new screen. Shrinks the file and removes most of the lines above. L |

## 5. Phase 6: the website (its own PR, can run alongside Phase 4)

The website does not depend on the app screens. It shares only the Phase 2 tokens, which are done. It can be built and shipped as a separate PR whenever there is room.

- **Generated pages (140):** compounds 82, markers 17, tools 37, directory 2, providers 2. Built by `scripts/build-pages.js` from `scripts/page-templates/`. Port the tokens and components into `shell.js` and `widgets.js`, then rebuild W2 (index pages), W3 (reference), W4 (calculators). M to L
- **Hand-written pages (11):** `index`, `marketing`, `download` (W1); `pro` (W5); `privacy`, `health-data-privacy`, `terms`, `support`, `guide`, `partnership`, `404` (W6). Each is restyled by hand, or moved into the generator. M to L
- **Must not change:** every URL, title, meta description, canonical link and piece of structured data. `validate-public-pages.js` (6,004 checks) and `validate-compliance.js` (1,491 checks) already guard this.

## 6. Phase 7: release checklist (before #60 merges)

- A backup round trip on the Phase 0 fixture and on a real user's data.
- Round notifications fire, and the web fallback banner works.
- Gate → Pro → purchase → restore.
- Both themes, at 320 px and 430 px, on every screen.
- No `confirm()`, `prompt()` or `alert()`, and no emoji icons, left in the code.
- The three AI-scan checks in `scripts/ui-check-bloodwork.js` fail, on `main` as well. Find out why before release.

## 7. Decisions (answered 21 November)

1. **Schedule accuracy: fix it now on the live app.** Yes. Built as its own PR to `main`, with a one-time note on the home screen for anyone whose protocol now reads differently.
2. **"Biweekly": ask.** The live app asks on the home screen ("Every 2 weeks" or "Twice a week") and writes the answer into the line. Until then the line has no reminders. The redesign's Today and Protocol still need the same question (item 3).
3. **Today's Levels: Pro.** Done on the UI branch, for both views drawn from estimated levels (Levels and In your system). Supply and Labs stay free.
4. **Protocol stays free; peptide templates free, the rest Pro.** Done on the UI branch: the three templates made only of peptides are free and listed first; any template with a hormone, a steroid or a PCT drug is Pro, showing its compounds but not its doses. Only three of the thirteen templates are peptide-only. Getting to six means writing new templates, and their doses need sign-off first; see the open question below.
5. **Photos: on the device, kept out of the backup file.** See the note in the chat of 21 November: on the web, images live in the browser's private storage for this site, compressed, with their own export; in the native apps, an album or folder the app owns, read back with permission limited to the photos it made.

**Open:** the Female GLP-1 template says semaglutide rises "by 0.25mg every 4 weeks to max 2.4mg". The labelled schedule is not even steps (0.25, 0.5, 1, 1.7, 2.4 mg, four weeks each). Template doses need a check by someone qualified before any new peptide template is written from them.

## 8. Parked

- **iOS and Android store builds.** Un-parked 15 December 2026: the plan, Apple's June review, the release order and the open decisions are in `docs/STORE-BUILDS-NOTES.md`. Note: `therapylog-app/vendor/app.html` was last synced on **5 September**. It has none of #59's fixes, so the native apps run the September app until the store-build work syncs it.

### Templates from a checkable source (done)

- Semaglutide and tirzepatide titration lines now say the FDA label's steps (semaglutide 0.25 → 0.5 → 1 → 1.7 → 2.4 mg, 4 weeks each; tirzepatide 2.5 mg for 4 weeks, then up 2.5 mg no sooner than every 4 weeks, maintenance 5, 10 or 15 mg). The old lines ("titrate by 0.25mg every 4 weeks to max 2.4mg", "titrate to 10-15mg over 3 months") were wrong against the labels.
- Three new free templates: semaglutide and tirzepatide label titrations (DailyMed links in each), and BPC-157 at the Library's literature-reported starting row. Six free templates in all, the peptide-only ones.
- The injury-recovery template no longer calls itself "the most validated" or "low risk": almost all of its evidence is from animal studies, as the Library says.
- Still open from the schedule work: a line the reader is unsure of should become a compound to check in the protocol model, and the every-N-days writer still writes a pulse.
