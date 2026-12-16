# Character asset usage matrix

Updated: 2026-12-13  
Scope: current main UI, existing character source attachments, and planned visual surfaces.

This is a planning/traceability document. A source attachment is not a local runtime asset. A planned path is not evidence that a file exists. Production use requires a committed local file, a manifest entry, the relevant renderer integration, and online/offline verification.

## Surface-to-asset contract

| Surface | Primary asset kind | Existing source coverage | Current main status | Safe interim behavior |
|---|---|---|---|---|
| Home main character | Full-body transparent art, or a separately approved framed portrait when the source is opaque | Official full-body references exist for all 12 characters. Itsuki's Issue #25 reference was retrieved and visually verified on 2026-12-13. Lilia has a full-body transparent candidate. | Only legacy `assets/lilia.webp` is local; other companions still rely on generic portrait fallback in parts of main. | Keep current main behavior; never force an opaque image into a transparent overlay. |
| Home sub characters (up to 2) | Individual SD/chibi PNG per character; transparent, one pose per file | Lilia has two SD candidates. Kael, Nagi, and Itsuki have user-provided SD candidates; Ren and Serena also have uploaded candidates, but both are on hold for failed safe-margin checks. Theo has two rejected opaque-RGB attempts. Mira, Haru, Yuna, Noel, and Akari have no accepted candidate yet. | No dedicated SD set is integrated in main. | Use existing safe placeholder until the exact character SD is reviewed and local. |
| Party / companion list | Square face crop or framed portrait; derive crop from approved original without altering source | Official full-body source exists for all 12; Lilia has additional close-up candidates. | Lilia uses local legacy art; other characters may use generic `portraitSvg()`. | Retain generic fallback; crop with `object-fit: contain/cover` only after checking each source composition. |
| Character profile / encyclopedia | Full-body art in a bounded `contain` frame; opaque original background is acceptable | Official full-body sources exist for all 12; Itsuki visually verified. | Lilia local; other official art is not confirmed as local in main. | Preserve existing profile content and fallback. Do not remove source backgrounds. |
| Story dialogue portrait | Semantic expression image inside a bounded portrait frame | Lilia has 21 close-up candidates; most are opaque. Other characters have no reviewed expression inventory in this audit. | Main scene renderer does not yet provide the full expression contract; Issue #30 is the dependency. | Do not wire expressions into toast-only talk or create a parallel expression engine. |
| Story / event scene | Scene CG or background with matching aspect ratio | Lilia has 3 reviewed scene illustrations. | No complete character scene-art set confirmed in main. | Use current scene presentation until the scene renderer and content IDs are ready. |
| Collection / memory archive | Reuse profile, story-scene, and chibi assets by stable ID | Source candidates exist; local state is incomplete. | No complete asset registry/runtime integration confirmed in main. | Store references to approved asset IDs, not image bytes or external URLs in save data. |

## Character-level inventory

| Character ID | Official full-body source | Source alpha | Local official art in main | Chibi source | Chibi status |
|---|---|---|---|---|---|
| `lilia` | Issue #10 attachment #1 | Transparent | Legacy `assets/lilia.webp` exists; new full-body candidate not local | Two individual candidates in Issue #10 | Reuse candidates; inspect in target UI first |
| `kael` | Issue #16 | Transparent | Not confirmed | Issue #16 uploaded SD attachment (1024×1024 RGBA) | Source-attached candidate; thumbnail reviewed; in-app test and approval pending |
| `nagi` | Issue #17 official full-body source | Transparent | Not confirmed | Issue #17 uploaded SD attachment (1254×1254 RGBA) | Source-attached candidate; thumbnail reviewed; allow horizontal room; in-app test and approval pending |
| `theo` | Issue #18 | Transparent | Not confirmed | Two generated attempts | Rejected: checkerboard baked into RGB; no alpha channel |
| `serena` | Issue #19 | Opaque RGB | Not confirmed | Issue #19 uploaded SD (1024×1024 RGBA) | On hold: alpha bbox touches top; only 2 px left margin |
| `ren` | Issue #20 | Transparent | Not confirmed | Issue #20 uploaded SD (1254×1254 RGBA) | On hold: non-zero alpha reaches canvas edge |
| `mira` | Issue #21 | Opaque RGB | Not confirmed | PR #76 spec | Planned only; output itself must be transparent |
| `haru` | Issue #22 | Transparent | Not confirmed | PR #76 spec | Planned only |
| `yuna` | Issue #23 | Transparent | Not confirmed | PR #76 spec | Planned only |
| `noel` | Issue #24 | Transparent | Not confirmed | PR #76 spec | Planned only |
| `itsuki` | Issue #25, visually verified 2026-12-13 | Transparent RGBA PNG (1024×1536) | Not confirmed | Issue #25 uploaded SD attachment (896×1097 RGBA) | Source-attached candidate; thumbnail reviewed; in-app test and approval pending |
| `akari` | Issue #26 | Transparent | Not confirmed | PR #76 spec | Planned only |

## Production gates

1. **Source gate:** confirm exact issue attachment and character ID. Itsuki's Issue #25 reference was retrieved and visually inspected on 2026-12-13; its source gate is now cleared.
2. **Binary gate:** download the source, record exact dimensions / format / alpha behavior, and preserve the original file.
3. **Approval gate:** record whether the file is only a reference, an approved candidate, or approved for production.
4. **Localization gate:** commit the actual binary under `assets/characters/<characterId>/...`; do not point runtime code at GitHub user-attachment URLs.
5. **Runtime gate:** update the asset manifest and the owning renderer only after the relevant feature contract is ready.
6. **Offline gate:** add required local files to the Service Worker strategy and verify a fresh online load followed by offline display.
7. **Fallback gate:** missing or invalid image IDs must not break the screen or change character identity.

## Current blockers and sequencing

- PR #43 is an unmerged mapping proposal and is stacked on PR #40. Its source mapping must be reconciled with the corrected alpha audit in PR #64 before use.
- PR #64 is unmerged and corrects the provisional alpha classifications for Ren and Noel.
- PR #76 defines ten chibi specifications only; it contains no generated image binaries.
- Issue #30's scene renderer is a prerequisite for wiring Lilia's semantic expression map and future expression sets.
- Issue #34 owns local asset/offline behavior; coordinate Service Worker changes with the base/persistence work rather than editing `index.html` independently.
- Issue #53 must approve world geography before region map artwork becomes canon.
