# Character asset documentation index

This directory is the source-of-truth area for character artwork inventory and integration planning.

- `asset-manifest.json`: machine-readable character/asset identity, source provenance, known dimensions and alpha mode, planned local path, localization state, and intended uses.
- `usage-matrix.md`: maps each game surface to the asset kind it needs and documents current fallbacks and integration gates.
- `rollout-plan.md`: cross-character source inventory and production sequencing.
- `lilia.md`: visual classification of all 27 Issue #10 attachments.
- `lilia-expression-map.md`: candidate-to-semantic-expression mapping for the future Issue #30 scene renderer.
- `chibi-production-log.md`: per-character prototype status, reference verification, and production gates for Issue #65.

## Status vocabulary

- `reference-confirmed`: source image and character identity are verified; this does not mean the file is local or approved for every UI use.
- `candidate-review-required`: source candidate is identified but must be tested in its intended UI before selection.
- `blocked-until-reference-visual-verification`: do not generate or map derivative art until the official reference is retrieved and visually checked.
- `localizationStatus: pending`: source is not yet a committed local runtime asset.
- `production-ready`: reserved for a committed local binary with verified metadata, approved use, manifest entry, renderer integration, and offline test. No newly inventoried asset is marked production-ready here.

## Ownership boundaries

- Character identity and profile data: `docs/characters/` and existing `PARTY` / `COMPANION_PROFILES`.
- Character image provenance and file metadata: `asset-manifest.json`.
- Scene expression selection: Issue #30 scene model.
- Runtime image resolution and fallback: the owning UI/asset module, coordinated with AI① / AI⑤.
- Local asset caching and offline behavior: Issue #34 / Service Worker owner.
- World geography and canon approval: Issue #53 before Issue #88 region art.

Do not add external GitHub attachment URLs to runtime code. Do not change `index.html` from this asset-inventory branch.

## Source provenance reconciliation

Nagi's Issue #17 lists two full-body attachments. The canonical manifest records the retrieved, metadata-inspected primary source from PR #66 separately from the second attachment, which remains an alternate source with unknown dimensions and alpha metadata pending retrieval and visual verification. Do not collapse the two URLs or promote the alternate based on filename/order alone.

## PR #66 source-registry reconciliation

The canonical manifest now carries the ten overlapping primary portrait records' audit metadata from PR #66: source filename, byte size, decoded RGB/RGBA mode, alpha-presence finding, and audited revision. All ten were checked against the PR #66 registry for exact source URL and dimensions. PR #66 remains stacked on PR #64; its independent URL inventory and external-dependency findings are not discarded or retargeted by this reconciliation.
