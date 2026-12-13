# ASTER Asset Pipeline

This directory defines a source-controlled contract for planning, generating, reviewing, and integrating visual assets. It is intentionally separate from runtime code: adding a spec must never change the app until an approved binary is integrated.

## Pipeline stages

1. **Inventory** — identify the UI slot, character, source art, and all current usages.
2. **Plan** — create one asset spec per deliverable. Choose an output profile and define identity locks, composition, and acceptance checks.
3. **Generate** — hand the approved brief and references to an image-generation provider. Provider credentials and generated binaries are deliberately out of this repository contract.
4. **Validate** — run structural checks, inspect dimensions/alpha/format, and perform a visual review against the source references.
5. **Approve** — record reviewer approval. A generated file is not production-ready merely because it passes technical checks.
6. **Integrate** — copy the approved file to its declared path, update runtime references and the Service Worker cache manifest together, then run regression and visual checks.

## Commands

```sh
npm test
node scripts/inventory-image-assets.cjs > /tmp/aster-image-inventory.json
node scripts/validate-asset-specs.cjs
node scripts/export-asset-prompts.cjs > /tmp/aster-prompt-pack.json
node scripts/export-asset-prompts.cjs --id=lilia-home-halfbody
npm run assets:coverage
node scripts/validate-generated-assets.cjs
```

The inventory command scans app source files for GitHub attachment image URLs and emits a deterministic JSON report with stable IDs, occurrence counts, file paths, line numbers, and source-line context. It does not download or alter assets. `npm run assets:coverage` joins the UI source registry with the asset-spec manifest by exact source URL, reports every registry entry as needing a spec or at its current spec lifecycle stage, and flags target-path drift. It never invents dimensions, art direction, alpha rules, or generation specs. `export-asset-prompts.cjs` validates the manifest and emits deterministic, provider-neutral prompt jobs for `planned` specs only. Use `--id=<asset-id>` to export one deliverable. Each job includes the exact output profile, references and roles, identity locks, art constraints, negative prompt, and human review checklist. The exporter never calls a provider and never creates image files. The spec validator uses only Node.js built-ins. It checks key contract invariants, unique IDs and output paths, safe repository-relative paths, per-asset file rules, and sprite-sheet geometry. The generated-file validator inspects PNG/WebP headers and SVG dimensions, then checks actual dimensions, format, alpha-channel requirements, and missing files for generated or approved specs. SVG alpha cannot be certified automatically and therefore requires a manual review with alpha set to optional.

## Non-negotiable art rules

- A transparent, irregularly shaped character cutout is one deliverable per file. Never combine several cutouts into a sheet.
- Dedicated chibi art uses the `character_chibi` kind and is one transparent PNG per character and pose; it must never be combined with other cutouts.\n- Sprite sheets are permitted only for regular rectangular grids with explicit rows, columns, and cell dimensions.
- Never infer a new pose by stretching or simply enlarging a full-body image.
- Preserve character identity: face, hair, costume-defining features, palette, and silhouette are locked unless a change is explicitly approved.
- Never remove backgrounds from opaque RGB artwork by assumption. Alpha requirements must be based on the inspected source and intended use.
- Reuse existing approved art before requesting a new generation. The current first chibi batch plans eleven non-Lilia characters with visually verified source references. Itsuki's Issue #25 reference was retrieved and visually checked on 2026-12-13; its dedicated spec is now included. Lilia already has two chibi candidates in Issue #10 and should reuse those before generating replacements. Lilia already has two chibi candidates in Issue #10 and should reuse those before generating replacements.
- Keep generated assets out of runtime until human visual approval and integration checks are complete.

## Status boundary

This pipeline establishes inventory, specification, deterministic prompt export, and binary validation. It does **not** call an image-generation API, create image binaries, or automatically alter runtime references. Those are later adapters and integration stages; keeping that boundary explicit prevents a planning document from being mistaken for working automation.
