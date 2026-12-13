# Lilia expression semantic map

Source: [Issue #10](https://github.com/shiukun1127/aster/issues/10). Contract target: [Issue #30](https://github.com/shiukun1127/aster/issues/30).

This file selects existing approved candidates for the first dialogue-expression set. It is a mapping plan, not an integration claim. The source images remain GitHub issue attachments and must be imported as local assets before the app references them. Do not put issue attachment URLs in runtime code.

## First-pass semantic set

| Semantic ID | Source attachment # | Attachment UUID | Intended use | Selection note |
|---|---:|---|---|---|
| `neutral` | 12 | `47039df2-ce3e-4690-babc-cde0da247d36` | Default / calm response | Gentle neutral smile |
| `happy` | 21 | `625ad57e-e9a9-492d-b3d2-392a54446627` | Greeting / positive feedback | Open smile with reaching hand |
| `warm` | 22 | `f7ee0ccc-d433-4fed-a9f9-84047f3560d8` | Appreciation / reassurance | Closed-eye gentle smile; distinct from open-mouth happy |
| `surprised` | 14 | `beebc218-1811-4d44-92de-65b85abe3885` | Unexpected result / discovery | Wide-eyed open-mouth |
| `thinking` | 15 | `f2c19a95-5a9d-408b-b4bf-6478d18bbd09` | Hint / reflection | Finger near chin |
| `serious` | 16 | `0b96f005-36e4-47f6-a9b3-76eb9d9e17ce` | Important advice / focus | Calm, focused expression |
| `angry` | 17 | `ebf8f32a-f671-4ee7-ba3e-c4cd90e1d921` | Playful protest / frustration | Irritated expression; use sparingly |
| `sleepy` | 23 | `214cd338-eef3-43ea-b40f-2ef3cee3c7de` | Rest / late-session dialogue | Yawning expression |
| `worried` | 19 | `ecbc8d60-4315-4f61-a549-2c03d4a8a1da` | Concern / checking in | Uneasy, pleading expression |
| `shy` | 8 | `5de962dd-4cc1-4d83-ad01-cd1dca4dc010` | Embarrassed reaction | Blushing, eyes lowered |
| `sad` | 25 | `d2fa58d0-6003-4e52-8449-c03517ffe4e3` | Disappointment / empathy | Downcast, subdued |
| `excited` | 27 | `2ee16fd8-a957-43d8-998e-188e0945308e` | Achievement / celebration | Fists raised, excited smile |

## Deferred variants

- `playful`: #26 `c816dded-85a8-47a9-bbc5-914098c6d462` (wink / idea gesture)
- `pout`: #24 `baa10e94-f1dc-430d-a0eb-e6d1749e597d` (puffed cheeks)
- `happy_alt`: #13 `2884da6b-b217-4ddb-800b-8744a8547d4b` (similar closed-eye smile)
- `thinking_alt`: #20 `638fc444-c3d6-4d2c-8db8-0a5d1867f842` (similar thinking pose)
- `worried_alt`: #5 `56fc7823-a082-4a88-b5b0-e3c44993f436` (tearful / strained)
- #6, #7, #9 and #18 remain alternates pending an actual dialogue-use review.

## Integration contract

- Keep semantic IDs stable and separate from filenames and source attachment numbers.
- The scene renderer may omit `expressionId`; missing or unknown IDs must fall back to `neutral` or the existing no-portrait presentation without blocking dialogue text.
- Expression images are opaque close-ups. Render them inside a bounded portrait frame; do not pretend they are transparent cutouts.
- Store each selected image as an individual local file under `assets/characters/lilia/expressions/` after binary import is available. Preserve the original pixels; do not crop faces or remove backgrounds destructively.
- Issue #30's scene model must own optional `expressionId`; do not add expression state to save data or companion profile records.
- Do not wire the mapping until the scene renderer and fallback contract are implemented and tested.


## Architecture gate (2026-12-13)

- Do not wire this map into the legacy monolithic `index.html` or merge the older PR #29/#31 stack independently.
- PR #11 is the active modularization/stability baseline. Its story and companion modules must be the integration target after that baseline is settled.
- PR #29/#31 remain useful renderer/scene-adapter specifications, but their current branch ancestry is stale relative to the modular direction and needs a deliberate port/rebase before any integration.
- The canonical scene contract remains Issue #30: optional `speakerId`, `expressionId`, and `backgroundId`; shared cross-system identity/asset rules are coordinated by Issue #90. Do not invent a parallel expression engine or a second character identity.
- This document owns only Lilia's source-candidate-to-semantic-ID mapping. The scene model owns the optional `expressionId`; the asset manifest owns file path, dimensions, alpha, provenance, and fallback; the renderer owns visual presentation.
- Next implementation checkpoint: after the PR #11 baseline is stable, port the legacy-safe scene adapter behavior into the modular story engine, then add portrait/expression resolution with a neutral/no-image fallback and tests. Only then import the selected binary images locally.
