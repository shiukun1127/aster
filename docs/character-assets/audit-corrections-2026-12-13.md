# Character asset audit corrections — 2026-12-13

This addendum resolves stale or conflicting statements in `rollout-plan.md`.
It is intentionally documentation-only and does not authorize any candidate for runtime use.

## Authority and interpretation

- Use `asset-manifest.json` for the current character/asset identity, provenance, localization, and approval record.
- Use `usage-matrix.md` for current surface coverage and implementation gates.
- Use `chibi-production-log.md` for candidate-specific visual QA and rejection history.
- This addendum supersedes contradictory earlier alpha and source-verification statements in `rollout-plan.md` as of 2026-12-13.
- A verified alpha channel is not production approval. A source attachment or planned path is not a committed local asset.

## Corrected official full-body source facts

| Character | Source status | Alpha / decoded mode | Implementation note |
|---|---|---|---|
| Lilia | Reference confirmed | Transparent candidate | New full-body source remains pending localization; existing `assets/lilia.webp` is the only current local character image. |
| Kael | Reference confirmed | RGBA with transparency | Source is suitable for transparent-art evaluation; do not infer local availability. |
| Nagi | Reference confirmed | RGBA with transparency | Source is suitable for transparent-art evaluation; do not infer local availability. |
| Theo | Reference confirmed | RGBA with transparency | Earlier alpha classification corrected. |
| Serena | Reference confirmed | Opaque RGB | Preserve the original background; do not treat as a transparent cutout. |
| Ren | Reference confirmed | RGBA with transparency | Earlier alpha classification corrected. |
| Mira | Reference confirmed | Opaque RGB | Preserve the original background; do not treat as a transparent cutout. |
| Haru | Reference confirmed | RGBA with transparency | Earlier provisional opaque classification corrected. |
| Yuna | Reference confirmed | RGBA with transparency | Transparent source. |
| Noel | Reference confirmed | RGBA with transparency | Earlier alpha classification corrected. |
| Itsuki | Reference confirmed; Issue #25 source visually verified 2026-12-13 | RGBA with transparency | Itsuki is no longer blocked on official-reference verification. The Issue #25 chibi attachment is also identified, but still needs approval and UI QA. |
| Akari | Reference confirmed | RGBA with transparency | Earlier provisional opaque classification corrected. |

## Chibi candidate status (not production approval)

| Character | Candidate evidence | Current disposition | Remaining gate |
|---|---|---|---|
| Lilia | Two Issue #10 chibi attachments | Candidate-review-required | Compare both in intended home/party/reward layouts; choose only after UI-fit review. |
| Kael | User-provided Issue #16 attachment, 1024×1024 PNG/RGBA | Human-review-required | Final edge QA on actual UI backgrounds and explicit approval. |
| Nagi | User-provided Issue #17 attachment, 1254×1254 PNG/RGBA | Human-review-required | Final edge QA, allow horizontal room for bow/hand, and explicit approval. |
| Itsuki | User-provided Issue #25 attachment, 896×1097 PNG/RGBA | Human-review-required | Final edge QA and explicit approval. |
| Ren | Generated draft recorded in Issue #65 | On hold; not accepted | Existing draft touches canvas edges; regenerate with safe transparent margins, then re-review. |
| Serena | Issue #19 candidate, 1024×1024 RGBA | On hold; not accepted | Alpha bounds touch the top edge and come within 2 px of the left edge; regenerate/review with safe margins. |
| Theo | Two generated attempts recorded in Issue #65 | Rejected | Both have checkerboard baked into RGB pixels and no alpha channel. Do not register or commit. |
| Mira, Haru, Yuna, Noel, Akari | Production specifications only | Not yet generated | Generate individually only when the official reference and intended pose are available for review. |

## Required production gates

1. Verify the exact source attachment and character identity.
2. Verify file format, dimensions, actual alpha channel, transparent margins, and no baked checkerboard.
3. Compare face, hair, costume, palette, and signature accessories against the official reference.
4. Review the full silhouette at 64 px and at the actual mobile target size, on both light and dark UI backgrounds.
5. Obtain explicit human approval for the intended use.
6. Commit the approved binary at its local planned path and update the manifest.
7. Integrate only through the owning renderer and coordinate Service Worker changes with the offline/cache owner.
8. Verify online loading, offline loading after the shell is cached, and missing-file fallback.

## Current runtime truth

- The current main asset tree contains only `assets/home-scenes.webp` and `assets/lilia.webp`.
- PR #172 adds a shared resolver, but its manifest currently registers only Lilia.
- PR #156 remains an inventory proposal; its 19 planned paths are not evidence of 19 committed binaries.
- No new character candidate described above is production-ready or offline-ready.
