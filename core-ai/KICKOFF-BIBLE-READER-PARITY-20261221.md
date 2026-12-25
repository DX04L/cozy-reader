# Cozy Reader — Holy Bible Reader Parity

Date: 2026-12-21
Base: main @ 0789bb9eaa5b5cca03ed1efe18d1bbf7a63af897
Branch: feat/bible-reader-parity-range-compare

## Goal
Preserve the dedicated Holy Bible experience while restoring the complete existing Reader interaction model. Bible-specific navigation and translation comparison are additive; they must not replace general reading capabilities. The user has already imported the EPUB comparison book; no EPUB import task is in scope.

## Baseline feature inventory

### Dedicated Bible view (preserve)
- Book/chapter picker and remembered reading position.
- Translation selector and verse mapping when switching translation.
- Verse / paragraph layout.
- Previous / next chapter navigation and keyboard navigation.
- Text selection and selected-verse range detection.
- Multi-translation selection and comparison pane.
- Translation/source/licence notice.

### Existing general Reader capabilities to retain / make available to Bible
- Selection toolbar and annotation creation/editing.
- Highlight colors/styles and highlight editing/deletion.
- Bookmarks and navigation to bookmarks.
- Notes / notebook, note editing and note list.
- Reader menu / book tools, table of contents and in-book search.
- Font, typography, layout, theme and reading settings.
- Reading progress persistence and sync behavior.
- Keyboard, touch, mobile and desktop selection behavior.

### Existing Bible-in-EPUB integration
- `bookTools/bible/bibleTools.ts` already registers a Bible book-tool provider for EPUB books.
- The normal Reader can show its native menu and Bible comparison pane when a Bible EPUB is opened.
- `/bible` currently renders a separate JSON-backed `BibleView`; this route does not mount the normal Reader / annotator / notebook stack. This is the primary architectural gap to resolve without removing the dedicated Bible navigation.

## Change classification
- Preserve: all features listed above; current Bible translations and source data; existing EPUB Bible book-tool integration; current library and reading-plan contracts.
- Fix: selected passage comparison currently groups UI by each selected verse row, rather than by translation.
- Add: translation-grouped passage output; full Reader interaction parity for the dedicated Holy Bible entry.
- Do not: change the already imported general EPUB test book; remove Bible navigation; replace or duplicate the general annotation engine; delete or migrate existing user annotations without a compatibility plan.

## Reader parity architecture finding (2026-12-21)
The dedicated Bible route is currently a custom JSON renderer (`/bible` → `BibleView`). The native Reader's full annotation stack is coupled to the Foliate document/view lifecycle and EPUB CFI locations; simply mounting the existing annotation toolbar or notebook around `BibleView` would not preserve correct selection anchors, persistence, page navigation or sync.

The normal Reader's Bible provider identifies EPUBs by metadata. In the current translation registry, CUV and WEB have EPUB URLs; KJV, ASV, BSB, WLC, Byzantine and SBLGNT are JSON-backed only. The Bible library seed currently imports the bundled CUV EPUB; this means redirecting every Bible translation to the same CUV EPUB would display the wrong text and is not acceptable.

**Required direction:** create a Bible document adapter that presents the Bible translation data as a normal Reader-compatible document with stable book/chapter/verse locations (or generate and manage valid translation-specific EPUB documents from the JSON source at build/runtime). It must use the existing Reader/Foliate/Annotator/BookData contracts and keep Bible verse IDs stable for annotations, bookmarks, notes, progress and sync. Do not create a second annotation store. The chosen adapter must be validated against EPUB CFI / selection / cross-chapter navigation before replacing the dedicated view.

The native Reader must also provide a Bible-specific navigation surface for book/chapter selection; its existing TOC can be reused only if the adapter exposes correct hierarchical navigation and chapter anchors. Translation comparison stays a Bible provider pane and should remain available on phone/tablet/desktop.

## Planned implementation
1. Change selected-range comparison to render one continuous passage block per selected translation, preserving verse labels and versification mapping.
2. Reconcile the dedicated Bible route with the normal Reader stack so annotations, highlights, bookmarks, notes, search and Reader settings use existing implementations. Prefer opening the existing Bible EPUB through the Reader and keeping Bible-specific tools as a provider/adapter; do not create a parallel annotation database or a second reader engine.
3. Implement and test the Reader-compatible Bible document adapter / translation-specific document packaging. Keep JSON as the source for translation mapping/comparison; it must render through the Reader's document lifecycle.
4. Add characterization and regression tests for the comparison grouping, stable Bible locations, annotation persistence, Reader/Bible tool integration, and translation switching.

## Validation matrix
- Bible selected range: one block per translation, correct range order, verse numbers, chapter crossings, alternate versification, unavailable/missing verse handling.
- Bible Reader parity: annotate/edit/delete note; highlight/edit/delete; bookmark/add/jump/remove; search; TOC; font/theme/layout; progress persistence.
- Existing EPUB regression: normal EPUB selection toolbar, annotations, notebook, bookmarks, search and Reader settings remain unchanged.
- Responsive: phone portrait/landscape, tablet, desktop narrow/wide; keyboard and touch.
- Run targeted unit/component tests, TypeScript, Biome, and browser E2E where available. Record actual results; do not claim unrun tests pass.

## Related icon review
- Full current Reader icon/function inventory: [READER-ICON-INVENTORY-20261221.md](READER-ICON-INVENTORY-20261221.md). It is a review-only catalogue; no icon or layout changes are authorized until Owner selects the changes.

## Status
- [x] Baseline source inspection and feature inventory.
- [x] Dedicated development branch created.
- [x] Translation-grouped passage comparison implemented and tested.
- [x] Bible Reader parity integration implemented 2026-12-24 with build-time EPUBs; see docs/AI-EBOOK-PILOT.md. (Finding of 12-21: architecture investigation confirms `/bible` is a standalone JSON view; the normal Reader already has an EPUB Bible tool provider, but the dedicated route does not mount Reader/annotator/notebook).
- [ ] Regression suites run and independently reviewed (not run in this GitHub-only execution environment).
- [ ] PR preview / deployed behavior / device acceptance.

## Approved implementation decision — 2026-12-21
Owner approved build-time JSON-to-EPUB generation instead of a custom document adapter. This supersedes adapter alternatives above. Keep JSON canonical for comparison; generate deterministic translation-specific EPUBs with stable chapter and verse anchors, preserve existing EPUB identities and annotations, verify redistribution rights per translation, and reuse the native Reader. Keep one Holy Bible entry and hide managed translation books from the general shelf. Do not change the imported test EPUB. Implementation and regression testing remain pending; do not merge before validation.

## Local verification — 2026-12-22
- Reconstructed the PR #9 changed files from its verified head (`2106958884ff1bdf4f3d5f26c768e1632e8c10e2`) over the current main source (`df4c79699bc16a4cd3a7c793a86d76ecd5da1119`) using the available local checkout and dependencies.
- Added automated range grouping and missing mapping cases using bundled translation JSON. Before the fix: 21 passed, 1 failed (KJV Romans 16:24 has no counterpart in CUV; empty mapping lost the missing-reference notice).
- Preserve empty mapping groups; report missing references even when the target list is empty. After the fix, Bible tests 22/22 passed. No change to the document adapter, Bible route, cross-chapter selection, or existing annotations. PR remains draft pending the approved EPUB adapter work and full acceptance.
