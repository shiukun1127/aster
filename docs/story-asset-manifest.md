# ASTER Story Asset Manifest Contract

Status: design contract for the scene-rendering stages; no runtime asset loader is implemented by this document.

## Ownership

- Story scene data owns semantic references only: `speakerId`, `expressionId`, and `backgroundId`.
- This manifest owns asset metadata and the mapping from stable semantic IDs to local files.
- The story renderer owns layout, visibility, and fallback presentation.
- Character identity remains canonical in the existing companion data. Do not create a second character registry or a second expression engine.

## Manifest shape

Use one versioned manifest, loaded locally with the application:

```json
{
  "schemaVersion": 1,
  "characters": {
    "lilia": {
      "expressions": {
        "neutral": {
          "src": "./assets/characters/lilia/expressions/neutral.webp",
          "mime": "image/webp",
          "width": 307,
          "height": 304,
          "alpha": false,
          "status": "planned",
          "sourceAttachmentId": "47039df2-ce3e-4690-babc-cde0da247d36"
        }
      }
    }
  },
  "backgrounds": {}
}
```

The example path is illustrative only. A `planned` entry must not be rendered as if the file exists. Promote an entry to `ready` only after the binary file is committed and its dimensions, MIME type, and alpha behavior are verified.

## Identifier rules

- IDs are stable, lowercase semantic keys; never use display names or array indexes.
- Scene `speakerId` must resolve against the existing canonical companion IDs.
- Scene `expressionId` is scoped to its speaker: `characters[speakerId].expressions[expressionId]`.
- Scene `backgroundId` resolves against the top-level background registry.
- Scene data must never contain arbitrary file paths, remote URLs, data URLs, or base64 image content.
- Unknown IDs are ordinary missing-asset cases, not fatal story-data errors.

## Required metadata

Every ready image entry must include:
- `src`: repository-local relative path.
- `mime`: verified media type.
- `width` and `height`: verified positive integer pixel dimensions.
- `alpha`: verified boolean indicating whether transparency is present.
- `status`: `planned` or `ready`.
- `sourceAttachmentId`: source UUID for traceability when sourced from a GitHub attachment.

Do not infer alpha from the filename or extension. Do not mark a file ready based only on a design note or hosted attachment URL.

## Resolution and fallback contract

1. Resolve the speaker using the canonical companion ID.
2. Resolve the expression within that speaker's manifest entry.
3. If the speaker or expression is missing, render the existing neutral character portrait when one is available.
4. If no neutral portrait is available, render the existing generic speaker treatment and keep the dialogue text visible.
5. If a background is missing, retain the current story background; never show a broken-image icon or block scene progression.
6. A failed image load must transition to the same fallback without retry loops.
7. Asset failure must not alter episode IDs, scene IDs, unlock conditions, or read-state data.

## Image handling constraints

- Keep source artwork pixel-faithful. Do not stretch a close-up expression into a full-body portrait.
- Opaque expression crops belong inside a bounded portrait frame; do not treat them as transparent cutouts.
- Transparent character cutouts are separate assets and must preserve their alpha channel.
- One irregular transparent subject per file. Multi-item sheets are allowed only for uniform rectangular grids with consistent cell dimensions.
- Keep assets local for offline/PWA operation. Runtime story rendering must not depend on GitHub attachment URLs or third-party image hosts.

## Pure resolver stage

`js/story-asset-resolver.js` resolves scene semantic IDs against the existing canonical companion IDs and the local manifest. It returns a ready requested expression when available, otherwise a ready neutral expression, otherwise a generic speaker treatment. Unknown speakers never gain access to arbitrary manifest keys. Missing or planned backgrounds return `keep-current`. Callers can pass failed local paths after an image load error; the resolver then selects the same fallback without retrying. The resolver does not load images, mutate scene data, change read-state, or touch the DOM.

The resolver tests cover requested assets, planned/missing expressions, unknown speakers, absent neutral portraits, missing backgrounds, failed image paths, and immutability.

## Validation and tests required before runtime integration

- Reject duplicate IDs, invalid dimensions, unsupported MIME types, non-local paths, and ready entries whose file is absent.
- Accept planned entries without attempting to load them.
- Test unknown speaker, unknown expression, unknown background, image-load failure, and no-neutral-portrait fallback.
- Verify legacy one-scene episodes and existing story read-state behavior remain unchanged.
- Test the story module without a browser DOM; keep manifest resolution pure and deterministic.
- Run the existing story playback and scene-model suites together before connecting the renderer.

## Rollout order

1. Finalize the scene adapter contract.
2. Add and validate the manifest schema without changing the renderer.
3. Import selected binary assets locally and verify their metadata.
4. Add a pure resolver with explicit neutral/generic fallbacks.
5. Integrate the resolver into the shared story renderer.
6. Add navigation and presentation UI, then perform iPhone Safari/PWA checks.

Do not skip the local binary-asset step or wire planned entries into production rendering.
