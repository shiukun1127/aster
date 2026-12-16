# Profile scene and character-art layers

Updated: 2026-12-16

## Runtime composition

The profile hero is composed from two independent visual layers:

1. **Shared abstract backdrop** — `assets/profile-scenes/archive-ambient.svg`. It is deliberately character-neutral (night-sky geometry, restrained stars and light), matching Issue #237's shared-background rule. It contains no UI text or character-specific scenery.
2. **Character foreground** — resolved by `characterArt(character, 'profile')`. The only currently localized character-specific foreground in the audited main baseline is Lilia at `assets/lilia.webp`. All other characters retain their own identity-safe SVG fallback until their approved transparent cutouts are localized.

The foreground is contained over the shared background; it is not baked into the scene file. Name, role, tabs, and actions remain HTML UI.

## Asset status

| Layer | Asset | Status |
|---|---|---|
| Shared backdrop | `assets/profile-scenes/archive-ambient.svg` | Added on this feature branch; visual review pending |
| Lilia foreground | `assets/lilia.webp` | Existing local asset reused; final profile crop/alpha review pending |
| Kael foreground | `assets/characters/kael/full-body.png` (planned canonical path) | Not present in audited runtime; official source is reference-only and not localized |
| Other 10 foregrounds | canonical paths in PR #156/#182 manifest | Not present in audited runtime; per-character fallback retained |

## Rules

- Never load GitHub attachment URLs from runtime.
- Never use another character's art as a substitute.
- Do not promote a planned manifest path to a runtime asset until the binary is committed and the canonical manifest is updated.
- Do not make a character-specific background per character: Issue #237 specifies one restrained shared abstract background layer.
- Do not add the shared SVG to the Service Worker cache from this branch. Issue #34 / AI① own cache policy and versioning; coordinate after the current cache/persistence PR baseline is reconciled.
- The asset is online-loadable from the same origin, but offline availability is **not claimed** until the Service Worker cache entry and offline test are completed.

## QA remaining

- Inspect Lilia's actual alpha/crop and its profile-stage fit.
- Localize Kael's official transparent foreground only after source-file retrieval and edge/safe-margin review.
- Confirm all 12 characters render with their own fallback while the shared backdrop loads or fails.
- Add the approved shared backdrop to the canonical manifest/cache policy with AI①/AI⑤ review.
- Capture 844×390, 740×360, and 667×375 browser screenshots and test iPhone Safari/PWA.
