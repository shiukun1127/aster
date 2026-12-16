# ASTER Image Studio — Local-first asset production

> Status: local-first foundation plus decoded-pixel QA slice.
> Tracking: Issue #242.
> Foundation: `feat/ai-image-studio-foundation-20261216`.\n> Pixel QA: `feat/ai-image-studio-pixel-qa-20261216` (stacked on the foundation PR).
> No paid image-generation API, provider credentials, or autonomous generation is part of this workflow.

## 1. Product boundary

Image Studio helps turn images created in ChatGPT or another user-selected tool into reviewed, traceable ASTER assets. Image creation happens outside the repository workflow; the Studio focuses on intake, inventory, quality checks, preview, approval, and controlled staging.

The Studio is separate from ASTER's five development agents and its in-world characters.

## 2. Local-first operating rules

1. No external image-generation API calls or provider SDKs.
2. No API keys, billing configuration, provider endpoints, or background generation workers.
3. User-created image files are imported deliberately; importing never implies approval.
4. Imported candidates remain separate from production assets until a human approves the exact file.
5. Never overwrite or delete an existing asset automatically.
6. Keep canonical character identity grounded in approved source art and character records.
7. Do not modify study records, saves, rewards, progression, or unrelated app behavior.
8. All repository work stays on a dedicated branch; no direct main writes or autonomous merges.

## 3. Local job lifecycle

`draft → imported → qa-pending → approved | rejected → staged → pr-open`

- `draft`: local brief, asset ID, target surface, and approved reference IDs are recorded.
- `imported`: the user has selected a candidate image file; provenance is recorded.
- `qa-pending`: deterministic file checks and visual review are pending.
- `approved`: a human has approved this exact file checksum for this asset ID and target surface.
- `rejected`: the candidate is not eligible for app use.
- `staged`: an approved candidate is copied to a dedicated feature branch and coordinated with the canonical manifest.
- `pr-open`: a Draft PR contains the file, preview, provenance, QA evidence, and test results.

Any edit creates a new checksum and requires a new review.

## 4. Job contract

A job records:
- `schemaVersion`, `jobId`, and `assetId`.
- An allowlisted asset `category` and `intendedSurface`.
- A bounded local prompt/brief and up to four approved reference IDs.
- A lifecycle `status` and UTC `createdAt` / `updatedAt` timestamps.

Provider selection, consent for external processing, credentials, and network execution are deliberately absent from this schema.

## 5. Asset QA

Common checks:
- Supported image format and successful decode.
- Maximum pixel dimensions and byte size.
- Non-empty, non-corrupt image data.
- Stable asset ID, expected category, unique checksum handling, and provenance completeness.
- No baked-in text, watermark, unintended border, or UI controls unless explicitly part of the brief.
- Preview against the actual target surface at realistic mobile size.

Transparent character cutouts:
- Require PNG with a real alpha channel and genuinely transparent pixels.
- Reject fake transparency/checkerboards baked into RGB.
- Check safe margins and accidental edge contact.
- Preview on light and dark backgrounds.
- Automated checks cannot prove character identity fidelity; human review remains mandatory.

Backgrounds and opaque scene art:
- Do not require transparency by default.
- Validate aspect ratio and crop behavior against the target surface.

Buttons, dynamic gauges, labels, and changing text should generally remain HTML/CSS/SVG, not generated raster images.

## 6. Read-only asset audit

Keep these source states separate:
- A binary that exists on the current target branch.
- A source attachment on an Issue.
- A candidate contained only in a PR branch.
- A proposed/imported candidate not yet staged.
- A production-approved asset referenced by the canonical manifest.
- A planned asset with no candidate.

Report runtime references without files, manifest entries with missing files, unreferenced files, duplicate checksums/conflicting IDs, candidate/production mismatches, and offline/cache references requiring coordination with Issue #34.

The audit is read-only. It must not automatically delete, rename, overwrite, or adopt files.\n\nThe pixel-QA page is a standalone local utility, not yet linked from the ASTER app navigation. It rejects files over 8 MiB or 40 megapixels, decodes the selected file in the browser, and reports measurements only. It never approves, stages, uploads, or writes candidate files.

## 7. Implementation sequence

### Slice A — read-only foundation
- Reconcile the canonical manifest from PR #156/#182 before editing it.
- Inventory current-main image files and runtime references.
- Validate local jobs and metadata.
- Audit manifest, repository files, and runtime references without mutation.

### Slice B — local candidate intake
- [x] Accept user-selected image bytes only through a local inspection function.
- [x] Validate extension/signature agreement, byte size, PNG/JPEG/WebP header structure, dimensions, declared alpha-channel metadata, and configurable pixel-count limits.
- [x] Compute SHA-256 and return a `qa-pending` record without writing or mutating the source bytes.
- [x] Add a pure decoded-RGBA QA function that counts transparent/opaque/semi-transparent pixels, finds visible-content bounds, and checks configurable safe margins.
- [x] Connect a browser-side local decoder/canvas to supply decoded RGBA pixels to the QA function. A standalone local utility is available at `tools/image-studio/pixel-qa.html`; it uses File API, `createImageBitmap`, and Canvas without uploading image bytes.
- [ ] Detect baked checkerboards using a separately validated heuristic; do not infer this from alpha counts alone. The current tool explicitly does not claim to detect baked checkerboards.
- [x] Keep imported candidates in a dedicated local review workspace; image bytes remain in memory only and are never copied into production assets.

### Slice C — review and preview
- [x] Add an unlinked, standalone local review workspace at `tools/image-studio/review.html`.
- [x] Show light/dark previews, dimensions, byte size, target surface, source/provenance, QA findings, and SHA-256.
- [x] Keep only review metadata in the browser ledger; never persist candidate image bytes.
- [x] Require an explicit human decision bound to the exact checksum; blocking QA errors prevent approval.
- [ ] Add separately validated baked-checkerboard detection; do not infer it from alpha counts.

### Slice D — controlled staging
- Stage only explicitly approved candidate checksums on a dedicated branch.
- Coordinate canonical manifest and offline/cache changes with Issue #34.
- Open a Draft PR with previews and QA evidence.
- Require explicit user approval before merge.

## 8. Verified repository constraints

- Current application is a static HTML/CSS/JavaScript PWA with no build step; tests use Node's built-in test runner and require Node 22+.
- Issue #34 owns local asset/offline integration.
- PR #156/#182 are the existing canonical asset-manifest workstream; do not create a competing registry.
- No changes to the app shell, Service Worker, save schema, or production assets are included in this foundation slice.
