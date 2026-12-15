# ASTER AI Image Studio — Architecture and First Implementation Slice

> Status: implementation foundation / provider-independent design.
> Tracking: Issue #242.
> Branch: `feat/ai-image-studio-foundation-20261216`.
> Baseline: current `main` (branch created directly from `main`).
> This document does not claim that image generation is connected or available yet.

## 1. Product boundary

AI Image Studio is a production tool for creating and governing ASTER visual assets. It has two user-facing modes:

- **Manual Studio:** a user authors a brief, optionally selects an approved reference, requests candidates from a configured provider, compares results, and explicitly approves/rejects them.
- **Asset Audit / Assisted Production:** the system compares actual runtime references and the existing canonical asset manifest with files in the repository, identifies gaps, drafts bounded prompts from approved source material, and proposes candidate work.

The Studio is not the five task agents from Issue #80 and is not one of the twelve in-world companion personas. It is a separate production capability.

## 2. Verified constraints from current main and existing work

- Current application is a static HTML/CSS/JavaScript PWA with no build step; `package.json` runs `node --test` and requires Node 22+.
- Current README describes local browser storage and a small offline shell; do not add a provider secret to this client application.
- Issue #80 documents an AI foundation integration path, but its prior broad AI branch is not a safe wholesale merge candidate.
- Issue #82 and Issues #27/#32 track visual requirements and asset gaps.
- PRs #156 and #182 are the canonical asset-manifest workstream. Their status and exact canonical path must be reconciled before any manifest edit. Do not create a competing registry.
- Issue #34 owns offline asset integration. The Studio must coordinate with it rather than independently changing Service Worker behavior.
- Issue #125 owns cross-team platform and AI integration boundaries.

## 3. Non-negotiable safety and integrity rules

1. Local-only operation is the default. External image generation is unavailable until a provider is configured behind an authenticated server boundary.
2. The browser never receives provider API keys. Never put credentials in HTML, JavaScript, public repository files, prompts, screenshots, or logs.
3. Before sending prompts or reference images externally, show what will be sent, identify the provider, and obtain explicit user consent.
4. Every generation request is bounded by an allowlisted asset category, prompt length, reference count/size, timeout, quota, and cost limit.
5. Outputs are quarantined candidates. Generation never writes directly to `assets/` or replaces an approved file.
6. AI can prepare and evaluate candidates, but cannot approve its own work, change canon, merge a PR, or deploy assets.
7. Existing character identity is grounded in approved source art and canonical character data. A generated image is not canon merely because it looks plausible.
8. No change to study records, saves, rewards, progression, or unrelated app features is in scope.
9. All repository work occurs on a dedicated branch. No direct `main` writes, force-pushes, or autonomous merges.

## 4. Proposed job lifecycle

`draft → awaiting-consent → queued → generating → generated → qa-pending → approved | rejected → staged → pr-open`

- `draft`: prompt and intended asset use can be edited locally.
- `awaiting-consent`: external transmission is clearly described and awaits user approval.
- `queued` / `generating`: server-side work with bounded execution and cancellation.
- `generated`: candidate bytes and provenance are stored outside production asset paths.
- `qa-pending`: deterministic file checks and human visual review are pending.
- `approved`: a named reviewer has explicitly approved this exact candidate checksum for a stated use.
- `rejected`: candidate is retained only according to the documented review-retention policy and is never used by the app.
- `staged`: an approved candidate is copied to a dedicated feature branch and referenced in the canonical manifest update.
- `pr-open`: a Draft PR contains the exact files, provenance, preview, QA evidence, and test results.

A candidate approval is scoped to a checksum + asset ID + intended surface. Any edit creates a new candidate and requires a new review.

## 5. Provider-neutral data contract (v1 proposal)

### Generation job

Required fields:
- `schemaVersion`: literal `1`.
- `jobId`: stable opaque ID.
- `assetId`: existing canonical asset ID or an explicitly marked proposed ID awaiting manifest-owner review.
- `category`: allowlisted category such as `character-profile`, `character-sd`, `background`, `ui-decoration`, or `event-illustration`.
- `intendedSurface`: known ASTER surface/slot; never free-form code or a filesystem path.
- `prompt`: bounded user-authored or reviewed prompt text.
- `references`: zero or more approved source references with stable provenance identifiers.
- `externalProcessingConsent`: explicit boolean plus consent timestamp/provider disclosure when external processing is requested.
- `status`: one of the lifecycle values above.
- `createdAt` and `updatedAt`: ISO timestamps.

### Candidate provenance

Required fields:
- `candidateId`, `jobId`, `assetId`.
- `provider` and `model` (or `local` for a local tool).
- `promptVersion` and a digest of the exact submitted prompt.
- `referenceIds` (IDs only; do not copy private reference bytes into logs).
- `mimeType`, `width`, `height`, `byteLength`, `sha256`.
- `createdAt`, `qaStatus`, `reviewStatus`.
- Approval record, when present: reviewer identity, timestamp, exact candidate checksum, intended use, and decision.

Never persist provider secrets or unnecessary personal/study data in these records.

## 6. QA gates by asset category

Common checks:
- Supported image format and successful decode.
- Maximum pixel dimensions and byte size.
- Non-empty image and non-corrupt file.
- Stable asset ID, expected category, unique checksum handling, and provenance completeness.
- No baked-in text, watermark, unintended border, or UI controls unless explicitly part of the asset brief.
- Preview against the actual target surface and at realistic mobile size.

Transparent character cutouts:
- Require PNG with a real alpha channel and genuinely transparent pixels.
- Reject fake transparency/checkerboards baked into RGB.
- Check safe margins and accidental edge contact.
- Preview on both light and dark backgrounds.
- Automated alpha checks do not prove identity fidelity; human visual review remains mandatory.

Backgrounds and opaque scene art:
- Do not require transparency by default.
- Validate aspect ratio and crop behavior against the intended surface.
- Preserve a separate record of source reference and approval.

UI controls, buttons, dynamic gauges, labels, and changing text should generally remain HTML/CSS/SVG components, not generated raster images.

## 7. Asset audit design

The audit must keep these source states separate:
- A binary that exists on the current target branch.
- A source attachment on an Issue.
- A candidate contained only in a PR branch.
- A proposed or generated candidate not yet staged.
- A production-approved asset referenced by the canonical manifest.
- A planned asset with no candidate.

Audit output should identify:
- Runtime references with no matching file.
- Manifest entries with missing files.
- Files not referenced by runtime or manifest.
- Duplicate checksums or conflicting IDs.
- Candidate/production state mismatches.
- Offline/cache references that need coordination with Issue #34.

The audit is read-only. It must not automatically delete, rename, overwrite, or adopt any file.

## 8. Implementation sequence

### Slice A — read-only foundation
- Reconcile the canonical manifest location and schema from PR #156/#182.
- Inventory current main asset files and runtime image call sites.
- Add provider-independent job/provenance validators and focused Node tests.\n- Add a consent-gated provider adapter boundary with timeout, candidate-count, MIME/signature, and byte-size checks. The adapter is injected and does not configure a live provider.
- Add a deterministic read-only asset audit command.
- Do not touch the app shell, Service Worker, save schema, or external provider.

### Slice B — manual Studio UI
- Add an opt-in Studio view behind a disabled-by-default feature flag.
- Support local brief editing and candidate review before provider integration.
- Display consent, provider, quota/cost, and retention information before external transmission.
- Keep generated bytes in a quarantined review location.

### Slice C — secure generation service
- Choose and document provider/deployment only after requirements and hosting constraints are confirmed.
- Add authenticated server-side provider calls, secrets management, quotas, rate limits, request limits, timeouts, cancellation, and safe logging.
- Test disabled/no-consent/unauthenticated/quota-exhausted/provider-failure paths.
- Do not enable live generation until a deployed end-to-end security check passes.

### Slice D — controlled PR staging
- Stage only explicitly approved candidate checksums on a dedicated branch.
- Update the existing canonical manifest, coordinating offline/cache changes with Issue #34.
- Open a Draft PR with previews and full QA evidence.
- Require explicit user approval before merge.

### Slice E — bounded autonomous assistant
- Scan the asset inventory on request or a user-configured schedule.
- Rank missing assets using documented priority and dependencies.
- Draft prompts from approved canon and existing art rules.
- Generate only within explicit category, run, and cost budgets.
- Never self-approve, overwrite, merge, or change canon.

## 9. Immediate audit checklist

- [x] Read latest Issue #80 and its integration plan (`docs/AI_FOUNDATION_INTEGRATION_PLAN.md` on the audit branch).
- [x] Read latest Issue #82 visual audit and #27 asset inventory.
- [x] Inspect PR #156 and #182 descriptions and dependency relationship: #182 is stacked on #156; #156 is the parent canonical inventory draft.
- [x] Confirm the canonical manifest candidate path: `docs/character-assets/asset-manifest.json` on PR #156's branch `creative/character-asset-manifest-v1`; its schema is v1 with 12 characters and 21 asset records. This file is not confirmed on current `main` and must not be treated as production-integrated.
- [x] Confirm the companion docs in that branch: `docs/character-assets/usage-matrix.md` and `rollout-plan.md`.
- [x] Inspect Issue #34: it owns local asset localization and Service Worker/offline integration; coordinate rather than duplicate.
- [x] Confirm current-main asset truth from #82/#182: `assets/lilia.webp` and `assets/home-scenes.webp` are the only audited local image binaries; other character paths are planned/source-attached/PR-only.
- [ ] Inspect current-main image resolver call sites and current server/deployment options at file level before writing runtime code.
- [ ] Produce the final file-level implementation map and minimal test plan.

## 10. Honest status

The branch now contains architecture, job validation, read-only asset audit, and an injected consent-gated provider adapter contract. It still does not configure a live image provider, expose a Studio UI, persist or write generated files, or autonomously commit assets. Those capabilities require the staged implementation and security gates above.
