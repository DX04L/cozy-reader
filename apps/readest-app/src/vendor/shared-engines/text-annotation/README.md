# Vendored Text Annotation Engine

Source: [DX04L/shared-engines / Markup Engine / Text Annotation](https://github.com/DX04L/shared-engines/tree/main/engines/markup/text-annotation).

This directory is a build-time, byte-identical source copy, not another engine. See the repository's `migration/shared-engines-lock.json` for the immutable canonical revision and Git blob hashes. Never hand-edit the vendored engine; update its owning Shared Engines source, rerun its tests, copy the pinned files, and verify the lock before testing the Cozy Reader adapters. No runtime network requests or new dependencies.

Cozy Reader's existing EPUB CFI selection, draggable ranges, Foliate overlays and BookNote persistence remain app-owned. The shared module owns marker types, palette, menu ordering/layout metrics and create/update/remove/keep planning. Bible will use this same adapter after regular EPUB acceptance.
