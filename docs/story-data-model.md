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

## Future scene contract (not implemented)

A future scene may contain `speakerId`, `expressionId`, `backgroundId`, and `text`. Choices should reference stable scene IDs rather than array positions. Audio and visual assets should be referenced by manifest IDs, not embedded data URLs.

Any rollout of these fields requires separate tests for old saves, backup export/import, locked episodes, and missing optional assets.


## Scene model adapter (stage 1)

The runtime-independent adapter in `js/story-scenes.js` accepts both the legacy episode shape and the optional scene shape.

- A legacy episode with `id`, `title`, and `text` becomes one scene with the deterministic ID `<episode-id>:scene:1`.
- A scene-based episode may provide an ordered `scenes` array. Every scene must have a stable, unique `id` and string `text`.
- `speakerId`, `expressionId`, and `backgroundId` are optional asset-manifest identifiers. Missing values normalize to `null`; they do not trigger asset lookups.
- The adapter never mutates the source episode. If optional scene data is malformed but legacy `text` exists, it falls back to that text as one scene and marks `usedLegacyFallback`.
- If neither a valid scene list nor legacy string text exists, normalization fails explicitly. The caller must show a safe fallback instead of silently dropping content.
- `getScene` rejects out-of-range indexes. `getProgress` returns a bounded, one-based scene position.

This stage only establishes and tests the data contract. It does not yet change the existing story modal, mark scenes as read, or load portrait/background assets. UI integration, navigation controls, and missing-asset presentation remain separate stages.
