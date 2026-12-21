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

## Planned implementation
1. Change selected-range comparison to render one continuous passage block per selected translation, preserving verse labels and versification mapping.
2. Reconcile the dedicated Bible route with the normal Reader stack so annotations, highlights, bookmarks, notes, search and Reader settings use existing implementations. Prefer opening the existing Bible EPUB through the Reader and keeping Bible-specific tools as a provider/adapter; do not create a parallel annotation database or a second reader engine.
3. Keep JSON-backed Bible data only where it is needed for translation mapping/comparison, not as a replacement for Reader rendering/interaction.
4. Add characterization and regression tests for the comparison grouping and Reader/Bible tool integration.

## Validation matrix
- Bible selected range: one block per translation, correct range order, verse numbers, chapter crossings, alternate versification, unavailable/missing verse handling.
- Bible Reader parity: annotate/edit/delete note; highlight/edit/delete; bookmark/add/jump/remove; search; TOC; font/theme/layout; progress persistence.
- Existing EPUB regression: normal EPUB selection toolbar, annotations, notebook, bookmarks, search and Reader settings remain unchanged.
- Responsive: phone portrait/landscape, tablet, desktop narrow/wide; keyboard and touch.
- Run targeted unit/component tests, TypeScript, Biome, and browser E2E where available. Record actual results; do not claim unrun tests pass.

## Status
- [x] Baseline source inspection and feature inventory.
- [x] Dedicated development branch created.
- [x] Translation-grouped passage comparison implemented (tests still pending).
- [ ] Bible Reader parity integration designed and implemented (architecture investigation confirms `/bible` is a standalone JSON view; the normal Reader already has an EPUB Bible tool provider, but the dedicated route does not mount Reader/annotator/notebook).
- [ ] Regression suites run and independently reviewed (not run in this GitHub-only execution environment).
- [ ] PR preview / deployed behavior / device acceptance.
