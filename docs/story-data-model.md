# ASTER Story Data Model

This document describes the compatibility target for future story content. It does not claim that branching dialogue, portraits, voice, or animated presentation are implemented.

## Current compatibility contract

Existing story records use these fields:

- `id`: stable episode identifier
- `title`: episode title
- `eyebrow`: short display label
- `unlock`: required cumulative study minutes (number)
- `text`: plain-text story body

The shared `playStoryEpisode()` renderer currently consumes `eyebrow`, `title`, and `text`. Unlock checks remain at each content entry point so the existing thresholds are not bypassed.

## Proposed extensible record

New content can gradually adopt the following shape while retaining the current fields:

```js
{
  id: "companion-lilia-episode-01",
  category: "companion", // main | companion | region | bond | seasonal | event
  episodeNumber: 1,
  title: "星図の空白",
  eyebrow: "LILIA — EPISODE 01",
  unlock: 0, // legacy-compatible total study minutes
  text: "既存互換の本文。段階移行中は必須。",
  presentation: {
    speakerId: "lilia",
    expressionId: null,
    backgroundId: null,
    bgmId: null
  },
  scenes: [],
  choices: []
}
```

## Migration rules

1. Keep `id` stable; never derive it from a title that may change.
2. Keep `unlock` numeric until a separately tested data migration is approved.
3. Keep `text` as a readable fallback while scene-based presentation is introduced.
4. Treat `presentation`, `scenes`, and `choices` as optional until a renderer supports them.
5. Keep read-state IDs stable so existing `db.storyRead` entries remain valid.
6. Do not rewrite, delete, or normalize unrelated study records, companion profiles, inventory, or backup fields as part of story rendering.

## Future scene contract

A scene may contain optional `speakerId`, `expressionId`, `backgroundId`, and required string `text`. Choices should reference stable scene IDs rather than array positions. Audio and visual assets must be referenced by stable manifest IDs, not embedded data URLs or arbitrary paths.

The scene adapter in `js/story-scenes.js` accepts both legacy episode records and ordered scene arrays:

- A legacy episode with `id`, `title`, and `text` becomes one scene with deterministic ID `<episode-id>:scene:1`.
- Every explicit scene must have a stable, unique `id` and string `text`.
- Missing optional identifiers normalize to `null`; normalization does not load assets.
- The adapter does not mutate source records. Malformed optional scene data falls back to the legacy `text` when available and marks `usedLegacyFallback`.
- If neither valid scenes nor legacy string text exists, normalization fails explicitly.
- `getScene` rejects out-of-range indexes. `getProgress` returns a bounded, one-based position.

The adapter stage does not switch the story modal to multi-scene playback, update read state, or load portraits/backgrounds. UI integration and device checks remain separate stages.

## Asset reference contract

The scene model owns semantic IDs only. The local asset manifest owns file paths, MIME types, dimensions, alpha metadata, readiness, and source provenance. The renderer owns presentation and missing-asset fallback behavior.

See [Story Asset Manifest Contract](story-asset-manifest.md) for ID scoping, local-only asset requirements, validation, and neutral/generic fallbacks.

Any runtime rollout requires tests for old saves, backup export/import, locked episodes, missing optional assets, and unchanged episode-level read state.
