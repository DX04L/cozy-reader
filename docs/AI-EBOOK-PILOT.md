# AI eBook Reader v0.1 | Web baseline

> 這是開發日誌。目前狀態與接手方式以 [HANDOFF.md](../HANDOFF.md) 為準；下面 2026-12-20 的兩節交接已被取代。
2026-12-05
- Source fork: DX04L/cozy-reader; upstream package version 0.12.26; actual fork base 37e39c7fee97915be61bbf7c5acb53022c271281 (main head at inspection, not asserted identical to release tag).
- Pilot branch: pilot/web-baseline. Preserve upstream AGPL and licenses; no product code changed.
- CI: .github/workflows/pilot-web-baseline.yml, commit a54bf16663cbe5b20e7735cca09deb5ee6f8e58f. Uses upstream pinned actions, Node 24, pnpm lockfile and PDF vendors, upstream Playwright unauthenticated suite; placeholder local service endpoints; no production credentials or deployments. Other external requests may still exist; inspect before using private books.
- [x] Source fork and push permission verified.
- [x] Existing Web E2E suite and build scripts identified and reused.
- [x] Isolated CI workflow committed.
- [x] Actions enabled and run started: https://github.com/DX04L/cozy-reader/actions/runs/47538513122.
- [x] First build: checkout, submodules, Node/pnpm setup, frozen dependencies, PDF vendors, Web build and Chromium install all succeeded for CI commit a54bf16663cbe5b20e7735cca09deb5ee6f8e58f (run 47538513122, job 145731259555).
- [x] Upstream Playwright: 65 passed, no failed tests, 2 workers, 2.7 min; job completed successfully. Evidence: run 47538513122, job 145731259555, CI commit a54bf16663cbe5b20e7735cca09deb5ee6f8e58f. Desktop Chromium unauthenticated baseline only.
- [ ] Add mobile viewport tests and multi-format acceptance fixtures for gaps in upstream coverage.
- [ ] Independently verify local-only import, library, EPUB/PDF and other formats, resume, annotations, font settings, navigation, and external traffic. No real books or accounts in CI.
- [ ] Establish preview deployment after security/architecture review (Next.js Web is not a plain static Pages site). No cloud billing or production deployment authorized.
- [ ] After baseline passes, change library/reader UI, NoFear page curl, QT annotation UI. Preserve existing engine and data models.
- [ ] Universal import with authorized DRM compatibility only; see Ideas Incubator.
Canonical requirements: https://github.com/DX04L/ideas-incubator/blob/main/apps/ai-ebook-reader/TODO.md
Actions: https://github.com/DX04L/cozy-reader/actions
Next: validate isolated Cloudflare package; no deployment before account authorization and guest-only privacy review.

## 2026-12-06 Cloudflare pilot preparation
- [x] Added isolated wrangler.pilot.toml and open-next.pilot.config.ts; no official domains, scheduled worker, R2/KV, voice or analytics binding. Placeholder .invalid service endpoints do not constitute a complete privacy audit.
- [x] Added package check workflow .github/workflows/pilot-cloudflare-check.yml at 8dadf8cf6218a2abc4cdba6588692f587c0fc60c. Disposable CI checkout copies isolated configuration over upstream config, builds and runs Wrangler dry-run only, without secrets or uploads.
- [x] Cloudflare package check run 47540318407, job 145736894253 succeeded. OpenNext build and Wrangler dry-run passed; uncompressed 43242.94 KiB, gzip 9813.79 KiB; current Cloudflare limit 64 MiB uncompressed both plans (2026-09-04 change). https://developers.cloudflare.com/changelog/post/2026-09-04-increased-worker-size-limit/
- [ ] Actual deployment and guest privacy audit pending. Do not use real books or sign in yet.

## Deployment authorization (2026-12-06)
- [x] Created .github/workflows/pilot-deploy.yml (e946224672406670bca7996cc589526b941d2fea). Only a new explicit authorized request at pilot/deploy-request.json on pilot/web-baseline can trigger deployment; file was subsequently created with explicit user authorization (see below). Build and dry-run precede deploy. Credentials are passed only to deploy step via Actions secrets, and must never be committed or pasted into chat.
- [x] Owner reported adding repository Actions secrets CLOUDFLARE_API_TOKEN (Cloudflare Edit Cloudflare Workers template restricted to the intended account) and CLOUDFLARE_ACCOUNT_ID. Do not grant other repositories access or reuse a broad account token. If a workers.dev subdomain is not active, enable it in Cloudflare dashboard. No paid plan activation without approval.
- [x] Authorized request created in commit 8933cec994cc86ce07eddc3b9f8071040d998509; deployment run 47542795676 started. Secrets presence reported by owner; actual API token validity awaits deployment.
- [ ] Inspect deployed URL, verify guest pilot with public/synthetic test books only; privacy audit remains before real books or sign-in.
- References: https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/ ; https://developers.cloudflare.com/workers/platform/limits/ . Deployment workflow has started; result pending.

## 2026-12-06 Deployment and acceptance follow-up
- Added mobile 390x844 EPUB and synthetic PDF browser tests (commit 345b6d112881e2e16d8a0011bd05f2a2836cf59a; test run 47542861394). Not yet passed. No real books, no account, no product changes.
- Deployment run: https://github.com/DX04L/cozy-reader/actions/runs/47542795676
- Extended tests: https://github.com/DX04L/cozy-reader/actions/runs/47542861394

## Guest browser isolation acceptance (2026-12-06)
- [x] Added e2e/tests/pilot-guest-isolation.spec.ts (commit 2a1fcb1dfeb149af2c6b04ab80c28a88adffb6a6). Test blocks external HTTP(S) and same-origin write requests, disables service workers, imports public-domain EPUB, jumps chapters, reloads library and reopens the book. Reports only blocked origins and request method/path. It does not claim server-side egress or untested features are safe.
- [ ] New baseline run 47543179619 includes mobile/PDF and guest isolation; prior run 47542861394 may be superseded by concurrency. Check latest final result and correct evidenced failures, not merely retry.
- [ ] Authorized deploy run 47542795676 still compiling at last check. Verify actual deployment URL from its logs. No user action needed unless account authorization, hosting limit, or real-device test requires it.

## 2026-12-06 00:39 Taipei — Deployment succeeded / 部署成功
- [x] Authorized run 47542795676, job 145744615883, all steps succeeded. Wrangler deployed at 00:39:14 Taipei; version 3c473931-b432-4d0b-9868-f4647d2042b2. Actual log URL: https://ai-ebook-reader-pilot.darren710404.workers.dev
- [ ] Direct web retrieval could not access /library; this is not proof of a site outage. Added isolated live HTTP/Chromium smoke workflow .github/workflows/pilot-live-smoke.yml, commit 5f85b48b5a0614bd998cf7953cc241db723f305c, to test deployed guest EPUB/PDF/mobile and isolation without credentials. Await run registration/results.
- [ ] Latest local baseline run 47543179619 still building. No real books, login, paid activation or changes to application main. Do not declare real-device or privacy acceptance complete yet.

## 2026-12-06 01:33 Taipei — Live acceptance evidence and targeted correction
- [x] Live smoke run 47543338831: /library HTTP 200 at actual workers.dev URL; guest EPUB import, chapter jump, reload/reopen with external browser requests and same-origin writes blocked passed; synthetic PDF rendering passed. 2 passed, 1 failed. This is not a full privacy audit.
- Local baseline run 47543179619: 67 passed, 1 failed. Both local and live failures were mobile TOC automation waiting on hidden desktop Toggle Sidebar. Mobile NavigationBar.tsx exposes Table of Contents in footer instead.
- [x] Corrected mobile test to reveal footer, click actual Table of Contents, assert sidebar, select chapter (2ed8d6d8592e933e64e5342643db3d071f23c849). No product code changed. Updated live workflow path triggers (7ffb3ee2e9739fc6b460c1827998dc10f723849c). New runs not yet registered at first query; verify next check, no blind retries.
- [ ] Mobile retest and final acceptance pending; no user action yet. No private books, login, paid services or application main changes.

## 2026-12-06 02:20 Taipei — Mobile retest
- Retest local run 47548544362: 67 passed, 1 failed; live run 47548548148: 2 passed, 1 failed. TOC button now resolves but is outside viewport. FooterBar.tsx explicitly disables bottom hover trigger on mobile and translates hidden footer offscreen. Prior desktop revealFooter helper is unsuitable for touch layout.
- Changed test only (5922cc0f1a0a5eec9d9d2c854478d7220fcfc2c6): tap book center using touchscreen if TOC outside viewport, assert in viewport and tap TOC. No forced click or weakened chapter assertion. Await CI; mobile acceptance remains pending, no user action. No product deployment or private data used.

## 2026-12-06 03:36 Taipei — Real-device acceptance gate
- Deployment run 47542795676 confirmed successful; live run 47553128809 confirmed HTTP 200 at https://ai-ebook-reader-pilot.darren710404.workers.dev/library and 2/3 tests passed. Local run 47553128820: 67/68 passed.
- Mobile TOC still outside viewport after touchscreen center tap (viewport ratio 0, all retries). This is unresolved; cannot distinguish emulator/test interaction from product defect without further evidence. Stop blind retries; no product code changes or redeploy in this run.
- Owner real-device check: open pilot on phone, import a public-domain or synthetic EPUB, tap center to reveal controls, open TOC and select a chapter; report whether controls appear and chapter changes, with screenshot if not. Desktop/PDF optional acceptance. Do not sign in or import private books; browser isolation tests are not a full privacy audit.
- Pilot deployment/desktop guest smoke accepted; mobile acceptance pending. No paid services or application main changes.

## 2026-12-06 — Reading AI assistant UX requirement
Owner approved the selection-based reading helper: any selectable word/sentence → explain or translate → same popup for successive text or microphone questions, visible text replies, per-answer speech and optional auto-read. Fixed glossary is optional; arbitrary selection must work. Use provider-neutral LLM/STT/TTS interfaces; Gemini is the first LLM adapter, not a permanent dependency. Do not alter upstream import/reader engines or send private book context without consent. LF Christmas reading is the isolated UX prototype ([commit db66adf](https://github.com/DX04L/LinFamily/commit/db66adf0c569c71873894d07bb1d3e593b5846ad)); syntax checked only, actual speech/AI/mobile acceptance pending. Full specification: https://github.com/DX04L/ideas-incubator/blob/main/apps/ai-ebook-reader/TODO.md . This feature is planned for Readest UI, not yet implemented in this repository. No change to pilot deployment or application main.

## 2026-12-06 Web reader UI continuation

- Google Play Books informs navigation and display groupings. The visual design uses Readest components and themes.
- The Web reader reserves space for the toolbar and progress controls. Fullscreen uses the existing reveal controls. Book content, file import, notes, bookmarks and persistence remain on Readest's existing paths.
- The desktop search, contents and display controls reuse existing panels. The phone footer provides direct access to the table of contents and progress. EPUB opens the Font tab and fixed-layout books open Layout.
- The Assistant panel accepts a reading selection from the annotation toolbar and clears it on close. The version 1 adapter is a provisional provider-neutral contract with explicit content sharing consent. It carries source, document, chapter, location, selection, action and conversation context. The pilot has no configured adapter.
- The Worker remains a guest pilot. The existing Google entry uses Supabase Auth and the production OAuth return uses the configured API base plus /auth/callback. Before enabling sign-in, identify a dedicated backend, use the pilot origin for the Web callback, configure Google OAuth and verify account isolation for stored books, notes and progress on the same browser and across sessions.
- Existing Web page turn styles depend on browser support. Web exposes Push and, on supported engines, Slide and Page Curl. The upstream Flip setting exposes a distinct effect on native clients and maps to Curl on Web.
- The rollout requires a fresh explicit request on main after verification. Previous known Worker version: 3c473931-b432-4d0b-9868-f4647d2042b2.

## 2026-12-06 Pinky-L cross-app adoption
- Reader toolbar and selection panel now expose Pinky-L 閱讀助手. Versioned first-use introduction is vendored from Shared Engines@d76352ee9c43201fd317328cd580acb371293103. Try/skip acknowledge the version; later defers until next reader entry.
- Explicit consent before LF iframe loads; maximum 320 characters of selected text only, using exact-origin postMessage to https://linfamily.pages.dev/pinky/. No book ID, title, location or full book transmitted. LF authorized account and existing AI provider are required; no new eBook secret, no anonymous access. Direct external fallback does not transfer selection.
- Independent Cloudflare package check extended to main changes for the assistant, no deploy-request change. TypeScript/build, real browser, LF auth, speech, embedded login and deployment remain pending until check results; do not label as live.

- Pinky-L introduction now only offers 下次再提醒 / 我知道了; neither opens the assistant or navigates. Existing acknowledgement keys retained. No pilot deployment requested by this edit.

## 2026-12-18 Home side panel, reading colours, page layout, Extreme Bible Reading
Owner request (project thread, 2026-12-18): Google Play Books-like home with a left side panel named "AI eBook Reader"; portrait = side panel + one page, wide = side panel + two pages; white/paper/black reading colour settable from home; themes/background images for home only, reading area plain; a 1–3 month Bible reading plan with check-off and reminders, built as a reusable engine; the full public-domain 和合本.
- Baseline: main 31ed5f0. Existing features kept: library grid/list, search, import menu, groups/breadcrumbs, select mode, settings, reader, Pinky-L, theme scopes (library/reader).
- Added: `HomeSidePanel` (Books, Reading Plans, top-level shelves from groups, reading colour swatches that set the reader theme pair). Below `md` it is a drawer opened from a header menu button.
- Changed (owner-approved): reader never paints a background image; the Theme panel's background picker edits the home scope only. Portrait windows render one column (`limitColumnsToOrientation`), landscape keeps the column setting (default 2).
- Reading Plan Engine: `src/services/readingPlan/engine.ts` (pure: weighted daily split, status, .ics export), templates in `templates.ts`, local store `aiebook.readingPlans.v1`. Reminders: in-app status plus an .ics calendar file with a daily alarm (Apple/Google Calendar deliver it while the app is closed). Other books can add a template of units.
- Bible: `public/bible/cuv-bible.epub` built by `scripts/bible/build-cuv-epub.mjs` (since 2026-12-19 `build-bibles.mjs`) from scrollmapper/bible_databases `ChiUn.json` (SWORD ChiUn, 1919 CUV Traditional, Public Domain). Segmentation spaces removed; honorific space before 神 kept as U+3000 except at verse start; merged verses shown as ranges.
- Not done / limits: plans are per browser (no sync, guest pilot); no push notification; plan open jumps by EPUB href in preview mode (progress saves after the first page turn).

## 2026-12-19 Dialog pattern, fuller side panel, fonts, branding, logo, Bible cover
- Dialogs: one pattern app-wide, following Material 3 / Play Books: 50% scrim, elevated surface, 28px corners, bottom sheet with a drag handle below 640px. Dialog.tsx already did this; the vendored Pinky-L intro (flat, no shadow) is aligned through `globals.css`.
- Side panel: Import Books, Books, Reading Plans, Finished, Continue Reading (covers, %), Shelves with cover thumbnails, reading colour and Chinese font (黑體 Noto Sans TC default, close to Microsoft JhengHei; 楷體 LXGW WenKai TC). Default CJK font changed from LXGW WenKai GB Screen to Noto Sans TC.
- Branding: tab title, PWA manifest, Apple web app title and About now say AI eBook Reader; About credits Readest (AGPL-3.0).
- Logo (draft): hexagon with open book and spark, `scripts/brand/logo.svg` → icon.svg, icon.png, icon-192/512, apple-touch-icon (180), favicon.ico. Also added to the LF app cabinet (owner only).
- Bible: cover `scripts/brand/bible-cover.svg` → `public/bible/bible-cover.jpg`, embedded in the EPUB. It names no translation; the Bible is imported into a 聖經 shelf so later translations join it. A copy imported before this change has no cover and sits outside the shelf: delete it and press Add to Library again.

## 2026-12-19 Shorter Worker name and desktop delete menu
- Worker renamed `ai-ebook-reader-pilot` -> `aiebook` (owner approved breaking the old URL). New URL: https://aiebook.darren710404.workers.dev/library. Wrangler deploys a new Worker; the old Worker keeps serving until the owner deletes it in the Cloudflare dashboard. Same Actions secrets, no account-level change by Claude.
- Pinky-L origin check accepts both old and new origins during the transition.
- Desktop web: right-click (or Shift+F10) on a book now opens the in-app menu with Delete; actions that need native files or cloud sign-in are hidden on web.
- Logo v3 (owner feedback): black hexagon with a yellow bookmark on the right side and a small black hexagon with a yellow dot at the top right (v4); source `apps/readest-app/scripts/brand/logo.svg`. Apple touch, PWA 192/512 and maskable icons use `logo-touch.svg` (full-bleed yellow tile, mark at 78%, inside the maskable safe zone).

## 2026-12-19 Product name: Cozy Reader
- Official product name is **Cozy Reader**; "AI eBook Reader" is only the descriptor. Updated: tab title, PWA manifest, Apple web app title, About, side panel, ICS PRODID, workflow names, Worker name `cozy-reader` (URL https://cozy-reader.darren710404.workers.dev/library; the `darren710404` part stays until the owner gets a domain).
- Kept on purpose: localStorage key `aiebook.readingPlans.v1` (renaming would orphan saved plans) and the Bible EPUB identifier `urn:ai-ebook-reader:cuv-bible-1919-zh-hant` (book identity). Workflow repo guards accept both `DX04L/cozy-reader` and the old `DX04L/cozy-reader`. Old Workers `ai-ebook-reader-pilot` and `aiebook` are left for the owner to delete in the Cloudflare dashboard.

## 2026-12-19 Bible migration and desktop context menus
- Cause of "old Bible, no new cover": the plan view treated any book titled 和合本聖經 as the Bible, so once an old copy existed it never offered the new EPUB, and each Worker URL has its own browser storage. Fix: `BIBLE_VERSION` in `templates.ts`; on library load, a Bible imported by an older build is deleted and the current EPUB is imported into the 聖經 shelf (once per browser/origin), and duplicates collapse to one. Reading position inside the old Bible copy is not carried over; plan check-offs are stored separately and are kept.
- Desktop browser right-click menus: book cards (Open, select, group, status, details, Export Book File, Delete), shelves (Open Shelf, select, group, Delete), side-panel nav / Continue Reading / shelf entries.
- Still using old names on purpose: GitHub repo `DX04L/cozy-reader` until the owner renames it (workflow guards accept both), localStorage key `aiebook.readingPlans.v1`, Bible EPUB identifier, LF cabinet id `ai-ebook-reader`, old Worker origins in the Pinky-L allow-lists until those Workers are deleted.
- GitHub repo renamed to `DX04L/cozy-reader` by the owner; workflow guards and doc URLs updated (old URLs redirect).

## 2026-12-19 First-load Bible, zh-TW default, View-menu look controls
- Empty library on a new origin was expected (browser storage is per origin), but the owner wants the Bible present: on first load the bundled 和合本 is imported into the 聖經 shelf once (`cozy.bibleVersion` marks it, so a deliberate delete stays deleted).
- UI language: default and fallback are zh-TW (i18n no longer follows `navigator`); an existing saved "auto" language is switched to zh-TW once (`cozy.uiLanguageDefault.v1`). Choosing another language in Settings is kept.
- Reading Background and Chinese Font moved from the side panel to the top-right View menu (`ReadingLookControls.tsx`). Settings menu now says "About Cozy Reader"; the Readest download / premium promos are removed on web.
- Bible cover v3: portrait 600x900 (2:3), same design, so library cards and the shelf thumbnail show it uncropped (v2 was square and was centre-cropped). `BIBLE_VERSION` bumped to 4, so existing libraries swap to the new EPUB once. Plan data (`cuv-bible.json`) is unchanged.
- Bible cover v4: the owner's portrait leather reference (gilt double frame, cross, red ribbon) with the Chinese title removed and HOLY / BIBLE written under the cross. A shelf that holds one book now shows that cover full-bleed in the library grid instead of one small tile of the 2x2 collage (`GroupItem.tsx`). `BIBLE_VERSION` is 5, so existing libraries swap to the new EPUB once.
- Bible cover v5: flat front cover at the library card ratio (28:41), without spine or page edges, like Play Books. Library auto columns now aim at ~150px covers (`bookshelfColumns`: floor(width/150), 2..12). `BIBLE_VERSION` is 6.
- Why the old cover kept coming back: `handleImportBible` fetched `/bible/cuv-bible.epub` through the service worker's network-first runtime cache, which serves the saved copy when the 1.4 MB file takes over 3 s, so a migration could re-import the outdated EPUB. The fetch now uses `cache: 'no-store'` and a `?v=<BIBLE_VERSION>` query.

## 2026-12-19 Book-specific toolbar, Bible verse/paragraph mode, translations and compare
Owner request (project thread, 2026-12-19): a book-type toolbar framework at the top of the reader; Bible verse mode (one verse per line) and paragraph mode; translation switching and side-by-side comparison of the same chapter. NIV source named by the owner: bible.com version 111.
- Framework: `src/app/reader/components/bookTools/`. A book type registers a `BookToolProvider` (`registry.ts`, registered in `providers.ts`): `match(book)`, menu sections (choices/actions) shown from one header button, optional per-book effects and an optional pane beside the book (below it under 640px). Books with no provider look exactly as before.
- Bible provider (`bookTools/bible/`): menu 顯示方式 (經文模式 / 段落模式), 版本 (和合本 / WEB / NIV disabled), 版本對照 (off / other translation). Layout and compare choice are stored in localStorage (`cozy.bible.layout`, `cozy.bible.compare`) and shared by all translations.
- Translation format (`src/services/bible/translations.ts`): every bundled translation is an EPUB with the same file per book (`OEBPS/text/bNN.xhtml`), chapter anchors `#cN` and verse anchors `#cNvM`, plus per-book JSON `public/bible/<id>/<BOOK>.json` (`[verse, label, text, paragraphStart]`). Switching translation opens the other EPUB at the verse at the top of the page; the compare pane shows the same chapter and follows the reader's verse.
- Data: `scripts/bible/build-bibles.mjs` replaces `build-cuv-epub.mjs`. 和合本 from scrollmapper ChiUn (text checked verse by verse identical to the previous EPUB, 31,035 verses, 0 differences; plan JSON unchanged). World English Bible from seven1m/open-bibles `eng-web.usfx.xml`, footnotes dropped, psalm titles kept. 和合本 has no paragraph marks in any public-domain source found, so its paragraph mode uses the WEB paragraph starts by verse reference (layout only).
- Library: both translations are seeded into the 聖經 shelf once per origin (`BUNDLED_BIBLES`, keys `cozy.bibleVersion` and `cozy.bibleVersion.web`). `BIBLE_VERSION` is 7 (the 和合本 EPUB gained verse anchors; cover v5 kept), so existing libraries swap 和合本 once; position inside the old copy is not carried over, plan check-offs are kept.
- NIV: not bundled. The menu has a disabled NIV entry; it gets connected through an API provider once the owner supplies access (the owner handles that part).
- Verified: unit tests `src/__tests__/services/bible/translations.test.ts` (9 pass); Playwright on dev-web at 1280x800 and 390x844: Bible shelf holds both translations, menu, paragraph mode class applied to the section, compare pane shows John 3 in WEB and follows page turns into John 4, switching to WEB opens it at the same place. Full unit suite: 25 failures in 7 files that fail identically without this change (document loader, novel import, footnote ruby, TTS sheet). Not checked: e-ink mode, dark mode, RTL UI, real phones.

## 2026-12-20 Bible work: status and handoff
Owner direction (project thread, 2026-12-20): the Bible is ONE book in the library; translations are switched inside it, like YouVersion, with side-by-side compare and a same-verse multi-translation list later. Built in stages. Work was paused here by the owner so another AI can continue.

### Where the code is
- `main` (deployed, commit 418ea76): the EPUB-reader version. A book-type toolbar framework, a Bible menu (verse or paragraph mode, switch translation, compare pane) for the two bundled EPUBs 和合本 and World English Bible.
- Branch `claude/project-thread-06iro6` (NOT on main, not deployed): stage 1 of the new Bible view (commit ba793a2) plus one work-in-progress commit with the multi-translation build script (see "Known issues"). Merge or rebase onto current `main` before continuing; `pilot/deploy-request.json` on main is the deploy trigger.
- Pushing to `main` and deploying needs the owner's explicit OK each time. The pre-push hook runs the whole unit suite, which has 25 failures in 7 unrelated files (document loader, novel import, footnote ruby, TTS sheet) that fail the same without any Bible change; the owner approved skipping it once per push.

### Done
1. Book-type toolbar framework: `src/app/reader/components/bookTools/` (`registry.ts`, `providers.ts`, `BookToolbar.tsx`, `BookToolPane.tsx`). A book type registers a `BookToolProvider` (match, menu sections, per-book effects, optional pane). Bible provider in `bookTools/bible/` (`bibleTools.ts`, `BibleComparePane.tsx`, `bibleStore.ts`, `currentVerse.ts`).
2. Translation format and catalogue: `src/services/bible/translations.ts` (`BIBLE_TRANSLATIONS`, book codes, names, chapter counts, `stepChapter`, `loadBibleBook`, `refFromPosition`). A translation is per-book JSON at `public/bible/<id>/<CODE>.json`: `{ code, name, chapters: [{ n, d?, v: [[verseNo, label, text, paragraphStart 0|1]] }] }`. 66 book codes in canonical order. Bundled EPUBs (`cuv-bible.epub`, `web-bible.epub`) share the same files per book and verse anchors `#c<ch>v<v>`.
3. Build: `apps/readest-app/scripts/bible/build-bibles.mjs` (run notes below). 和合本 text was checked verse by verse against the previous EPUB (31,035 verses, 0 differences).
4. Stage 1, on the branch only: `/bible` page (`src/app/bible/`): book and chapter picker, verse or paragraph mode, translation dropdown, previous/next chapter (arrow keys too). Position, translation and layout live in localStorage (`cozy.bible.position`, `cozy.bible.translation`, `cozy.bible.layout`). The library holds one Bible book (和合本聖經); opening it, or the Bible shelf entry, goes to `/bible` (`useOpenBook.ts`, `library/page.tsx`). The English translation is no longer seeded as a separate library book (`BUNDLED_BIBLES` has only 和合本). The EPUB reader and its Bible toolbar remain for links that carry a position.
5. Verified: `src/__tests__/services/bible/translations.test.ts` (10 pass), tsc and biome clean, Playwright on dev-web at 1280x800 and 390x844 (library opens `/bible`, pick John 3, paragraph mode, switch translation, next chapter, reload keeps place). Not checked: e-ink, dark mode, RTL UI, real phones.

### In progress: more translations (owner approved this first batch)
English KJV, ASV, BSB; Hebrew Old Testament WLC; Greek New Testament Byzantine and SBLGNT. Sources, all fetched from raw.githubusercontent.com:
- `seven1m/open-bibles` master: `eng-kjv.osis.xml`, `eng-asv.zefania.xml`, `eng-bsb.usfx.xml`, `eng-web.usfx.xml`
- `scrollmapper/bible_databases` master `formats/json/`: `ChiUn.json`, `WLC.json`, `Byz.json`
- `LogosBible/SBLGNT` master `data/sblgnt/text/<Book>.txt` (26 NT files, lines `John 1:1<TAB>text`)

The script already has parsers for all of them (`parseOsis`, `parseZefania`, `parseScrollmapper`, `parseSblgnt`; BSB reuses `parseUsfx`); output goes to per-book JSON only (no EPUB yet). Command:
`node scripts/bible/build-bibles.mjs --chiun ChiUn.json --web eng-web.usfx.xml --kjv eng-kjv.osis.xml --asv eng-asv.zefania.xml --bsb eng-bsb.usfx.xml --wlc WLC.json --byz Byz.json --sblgnt <dir> --cover public/bible/bible-cover.jpg --out public/bible --plan src/data/readingPlans/cuv-bible.json`

### Known issues (found, not fixed)
- `parseOsis` throws: the KJV OSIS file holds 81 books (extra books beyond the 66); keep only the 66 canonical ones, then check chapter and verse counts against 和合本.
- ASV, BSB, WLC, Byz and SBLGNT outputs are not yet inspected: check book, chapter and verse counts, stray markup, and that paragraph marks look sane (translations without their own paragraph marks borrow WEB's by verse reference; that is layout only).
- Hebrew uses its own chapter numbering: Joel has 4 chapters and Malachi 3 (English: 3 and 4), and some verse numbers differ (psalm titles, a few others). `BIBLE_CHAPTER_COUNTS` is the English count; the picker, `stepChapter` and the compare pane need a per-translation chapter count and a "no such chapter" message.
- Partial translations: WLC is Old Testament only, Byz and SBLGNT are New Testament only. Add scope metadata to `BIBLE_TRANSLATIONS`, grey out or explain missing books, and handle the missing JSON file (a 404 today shows "Unable to load").
- Hebrew needs right-to-left text (`dir='rtl'`), language codes `he` and `grc`, and a font that renders the marks; paragraph mode adds a space between verses only for non-Chinese text (the view currently checks for English).
- The Byzantine file from this source has no accents or punctuation; SBLGNT is the readable Greek.
- `biome.json` now excludes `apps/readest-app/public/bible/**` from the formatter so the generated JSON stays compact (the pre-commit hook used to pretty-print it to about four times the size). Regenerate `public/bible/cuv` and `public/bible/web` once so they shrink.
- The Bible toolbar in the EPUB reader lists every translation, but switching needs a library book. Make it navigate to `/bible` with the chosen translation instead.

### Next stages
- Stage 2: inside `/bible`, side-by-side compare (stacked on narrow screens) and a same-verse list of several translations; tap a verse to pick it. The existing `BibleComparePane.tsx` and `groupVerses` can be reused.
- Stage 3: highlights, notes and bookmarks keyed by verse reference (book, chapter, verse) so they follow the verse across translations; the reading plan (`src/services/readingPlan/`) opens `/bible` instead of EPUB hrefs.
- Stage 4: download as EPUB (the generator `writeEpub` exists), offline reading, notes export.
- Stage 5: NIV and other translations that arrive through an API: add a provider that returns the per-book JSON shape above; the menu already has a disabled NIV entry. Key supplied by the owner, never committed.
- Separate feature (not started, own thread): a "recently deleted" trash where any deleted book can be restored for 30 days. Web delete today tombstones the book (`handleBookDelete` in `library/page.tsx`) and removes the file.

### Working rules from the owner
- Do not add unrequested features, names or renames; suggest first and wait.
- Reply to the owner in Traditional Chinese, without mixing in English unless it is a technical term.
- UI default language is zh-TW; new strings go through i18n (`public/locales/zh-TW` and `zh-CN`).
- Every push to `main` and every deploy needs the owner's explicit OK that same turn.

### Run and test notes
- Setup: `git submodule update --init` for `packages/foliate-js`, `packages/js-mdict`, `packages/simplecc-wasm`, `packages/qcms` and `apps/readest-app/src-tauri/plugins/tauri-plugin-turso`, then `pnpm install --frozen-lockfile` and `pnpm setup-vendors` in `apps/readest-app`.
- Dev server `pnpm dev-web -p 3123`; checks: `pnpm exec tsc --noEmit -p .`, `pnpm exec biome lint <paths>`, `pnpm test --run src/__tests__/services/bible`.
- Browser check: headless Chromium with Playwright. On a fresh origin the library seeds the Bible once; click the Bible card above its title (the title opens details) and it goes to `/bible`. Close the Pinky-L intro dialog first if it shows.


## 2026-12-20｜Cozy Reader 接手交接（Titus；Owner 最新需求）

**接手目標：先完成聖經閱讀器，再融合全平台標註工具，接著調整桌面/手機閱讀介面與書庫。** 不重建 Readest，不新建聖經書架，不變更現有品牌。不商業化、不大量公開散布書籍；「Knowledge Should Be Free／知識應該是自由的」，移除不必要的平台限制，尊重合法內容及授權，保障私人閱讀及個人知識資產可攜性。

### 接手入口與現況
- 初始化 Second Brain：`DX04L/core-AI` main 的 README，依其指引只讀取適用的治理及開發規範，遵守資源效率。
- Repo：`DX04L/cozy-reader`；既有實作分支 `claude/project-thread-06iro6`。本次交接只寫文件，未改程式、未合併、未部署。原環境無完整 checkout、pnpm 不可用、gh 未登入且 Git HTTPS 連線失敗。新環境先確認 GitHub 授權、完整 checkout、submodules、Node/pnpm 與測試環境。
- 交接前核對過 main 與分支，各有 2 個不同程式提交；兩邊都改過 `apps/readest-app/src/app/library/page.tsx`。交接文件提交後，分支 ahead 數會增加，請重新核對實際 SHA、分歧與 PR。依專案 CLAUDE.md 合併最新 main 至開發分支、解決重疊，保留主頁近期 logo/搜尋/表頭變更。先驗證再繼續。
- 完整產品待辦與 Owner 已確認規格：[Ideas Incubator PR #4](https://github.com/DX04L/ideas-incubator/pull/4)；[待開發文件](https://github.com/DX04L/ideas-incubator/blob/docs/cozy-reader-adaptive-reading-20261220/apps/ai-ebook-reader/TODO.md)。該文件 PR 尚未合併，若之後已合併以最新正本為準。

### 第一階段立即開工：一本聖經與兩種比較
1. 移除系統產生的聖經 shelf，書庫只呈現一本 Holy Bible（既有封面）；所有譯本在 `/bible` 內切換。保留一般書架、使用者匯入的書籍、原有筆記、閱讀進度、計畫與備份，不以刪除全部同名書籍遷移。
2. 修好前節的六譯本資料：KJV、ASV、BSB、WLC（OT）、Byzantine/SBLGNT（NT）；CUV、WEB 保留。校驗逐卷 JSON、章節/節數、來源授權、雜訊、譯本章節差異、希伯來文 RTL。NIV 與新普及譯本需依可用授權來源接入，尚無金鑰，勿承諾已支援或自行存入未獲准資料。
3. 在 `/bible` 完成雙譯本同步比較（桌面左右、窄螢幕響應式）；EPUB 的版本選單導向聖經閱讀器，而非依賴獨立譯本書籍。
4. 多譯本比較：選字工具列加入操作；只選半句或選到多節時，使用文字範圍與經節元素相交取得所有觸及經節，右側窗格按節分組列出選定各譯本的完整經文。處理合併節、缺卷節、原文章節編號差異及取消選取；未知對應不錯配。共用既有 `BibleComparePane` 與譯本服務。手機以響應式提供同等能力。
5. 後續經節 ID 標註、書籤與閱讀計畫定位、可授權匯入與離線等仍依原 Next stages 推進。

### 第二階段（聖經完成後）：共用註記工具融合
- Readest 原始證據：`src/app/reader/components/annotator/AnnotationTools.tsx`（Copy、Highlight、Annotate、Search、Dictionary、Translate、Speak、Proofread、Context Dictionary 等）及 `HighlightOptions.tsx`（反白、底線、波浪線、五個預設色票）。
- LF 參考：`DX04L/LinFamily` main 的 `QT/reader.js`、`sg-discussion/sg-reader.js`；四個色票 F9DB82、F7AE9C、BDE4A2、ADE4EE，筆記、複製、Pinky-L、手機拖曳控制點與小組教材刪除標記。
- 推薦外觀沿用 QT/小組教材的簡潔樣式，保留 Readest 成熟原生定位、標註種類、自訂色彩及其他有用功能；次要功能是否隱藏/保留先與 Owner 核對。不另建重複的標註引擎；依能力偵測原生優先、缺少功能才使用允許的補充註記層。按需本機 OCR 只在無可用文字層、使用者需要且允許辨識時處理必要區域，避免預先全書 OCR 或不必要的 AI 成本；不得以此規避明確的授權限制。
- 個人註記、書籍及閱讀成果分離，EPUB CFI/文字錨點、PDF 頁面與正規化座標、聖經 canonical verse ID；保留原有資料及可攜匯出。

### 第三階段：書庫、搜尋及閱讀介面
- 桌面書本右上角不用 X；保留 Cozy Reader logo＋搜尋列的 header；書內搜尋該書內容，書庫搜尋可選書名/內容。手機閱讀採全螢幕；顯示控制列時左側返回箭頭。
- 書庫第一排最近常閱讀橫向清單、依閱讀紀錄更新；適度分隔後展示所有書籍與可用的最近/格式/進度/來源或所有權/閱讀資訊等篩選。功能參考 Google Play Books，但使用 Cozy Reader 自有設計。保留現有書庫、書架、匯入、主題及操作；不假造欄位資料或新增未要求功能。

### 驗收及發布
- 先讀 `apps/readest-app/CLAUDE.md` 與其要求的 LESSONS/規則；使用現有專案測試方式與 Git 工作流。
- 必跑：`pnpm test --run src/__tests__/services/bible`、`pnpm exec tsc --noEmit -p .`、`pnpm exec biome lint <改動的路徑>`；Playwright 1280×800 及 390×844。既有 7 檔 25 項非聖經失敗與新增失敗分開回報。未測的實體手機、e-ink、深色、RTL 等明列，不聲稱完成。
- 所有新介面文字透過 i18n（zh-TW/zh-CN）；每階段完成先給 Owner 看，繁體中文簡潔回覆「改了什麼／驗證／未驗證／需決策」。推 main、修改部署觸發 `pilot/deploy-request.json` 及部署均需當次明確同意，不自動上線。

**新對話啟動指令：**「Initialize Second Brain。接手 DX04L/cozy-reader，讀取 `claude/project-thread-06iro6` 的 `docs/AI-EBOOK-PILOT.md` 最後這節與既有 handoff、專案 CLAUDE.md，以及 Ideas Incubator PR #4。先整合最新 main，再實作第一階段聖經閱讀器；完成驗證後回報，未經當次核准不得合併 main 或部署。」

## 2026-12-24 The Bible opens in the full reader (PR #9)
- `/bible` no longer has its own text view. It opens the translation last read in the normal reader, so highlights, notes, bookmarks, search, read aloud, fonts and themes are the reader's own. There is one annotation store and no second reader.
- All eight translations have an EPUB in `public/bible/`. `scripts/bible/build-epubs.mjs` builds the six new ones from the per-book JSON. The 和合本 and WEB files are unchanged, so books and notes already in a library stay valid.
- A translation is added to the library the first time it is opened (`src/services/bible/openTranslation.ts`) and hidden from the shelf (`libraryBible.ts`). The shelf shows one Holy Bible.
- `fileHash` in `translations.ts` is the library id of each EPUB. Rebuilding an EPUB changes it and makes a new book: notes stay with the old one. A unit test fails when the file and the hash differ.
- The reader's 聖經 menu has the chapter picker, previous and next chapter, layout, version and compare. Switching version keeps the verse, with the versification mapping. The text selection menu has 比較所選經節.
- Highlights and notes belong to the translation they were made in. Notes that follow a verse across translations are still "Stage 3" above.
- Editing shelves or tags saved only the books on screen as the whole library. It now keeps hidden and filtered books (`mergeDisplayedLibrary`).

## 2026-12-28 Bible reading plans, stage 1: plan files and the new plan page
- A plan is a data file (`cozy-plan/1`, `src/data/readingPlans/extreme-bible-89.json`): sections, and one list of passages per portion in USFM codes (`GEN.43-EXO.6`). The page has no Bible knowledge of its own, so other plans can be added as files. The first is 極限讀經: 9 sections, 89 portions, 1,189 chapters.
- The reader sets the start date, end date and rest days; `engine.ts` spreads the portions over the days. Checking off is per chapter. 補進度 moves everything unread from today to the end date.
- `PlanReadingBar` appears under the reader when it was opened from a plan (`?plan=&portion=`): it checks the chapter off and opens the next one.
- Storage key is `aiebook.readingPlans.v2`. Plans in `aiebook.readingPlans.v1` are converted once with their check-offs, and the old key is kept.
- Storage keys starting with `cozy.` are shared by every account on a browser (`cozyProfile.ts`), so plans must not use that prefix.
- Invite links (`/join?...`, `services/readingPlan/invite.ts`): the link itself holds the plan, event name, host and dates, so there is no server part. Joining makes the plan with one tap, and may start before the event does. `openExternalBrowser=1` makes LINE open the phone's browser, whose storage is the one the reader keeps using.
- Limits: nobody sees anyone else's progress yet. Next stages: a read-only progress API with sharing chosen on the join page, then importing plans.

## 2026-12-28 Reading plans follow the account (stage 2)
- Signed in, plans are kept in Firestore `users/{uid}/plans/{planId}` as `{ plan: <JSON text>, updatedAt }` (text, because Firestore has no lists inside lists). A finished plan is about 48 KB. The rules must be published by hand first; until then plans stay in the browser and the plan page says so.
- The browser's copy stays the one the app reads (`planStorage.ts`). `planSync.ts` merges both sides: per chapter the latest check or uncheck wins, dates and event come from the last change, and a deleted plan stays deleted everywhere. It runs at sign-in, 2 seconds after a change, and when the tab is hidden or shown.
- Plans made before signing in move to the account that signs in, unless the person chooses to leave what is on the device for signed-out use.
