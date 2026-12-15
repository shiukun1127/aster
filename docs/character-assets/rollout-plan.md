# ASTER character asset rollout audit

Updated: 2026-12-13
Scope: character asset Issues #10 and #16–#26 (12 characters).

## Project rule

Reuse approved original artwork first. Do not redraw an existing full-body illustration merely to create another copy. Generate only assets that unlock a real UI use case and are missing. Transparent irregular poses must be individual PNGs; never combine multiple transparent poses into one sheet. Expression sheets are allowed only for regular, equally sized cells and only if the renderer needs them.

## Existing character source inventory

| Character | Source issue | Existing source art | Image status | Confirmed gaps |
|---|---:|---|---|---|
| リリア | #10 | Full-body transparent art, 2 chibi cutouts, 21 close-up expression candidates, 3 scene illustrations, existing `assets/lilia.webp` | Full-body/chibi assets have alpha; expression crops are mostly opaque | Import and wire selected existing assets; no replacement art needed before UI test |
| カイル | #16 | 1 full-body character illustration | 1024×1536 PNG, RGBA | Dedicated chibi, face/portrait crop validation, expression set |
| ナギ | #17 | 2 full-body character illustrations / poses | 1024×1536 PNGs, RGBA | Dedicated chibi, face/portrait crop validation, expression set |
| テオ | #18 | 1 full-body character illustration | 832×1248 PNG, RGBA | Dedicated chibi, face/portrait crop validation, expression set |
| セレナ | #19 | 1 full-body character illustration | 1024×1536 PNG, RGB opaque background | Dedicated chibi, face/portrait crop validation, expression set; transparent home overlay would need a separately approved asset |
| レン | #20 | 1 full-body character illustration | 832×1248 PNG, RGBA | Dedicated chibi, face/portrait crop validation, expression set |
| ミラ | #21 | 1 full-body character illustration | 1024×1536 PNG, RGB opaque background | Dedicated chibi, face/portrait crop validation, expression set; transparent home overlay would need a separately approved asset |
| ハル | #22 | 1 full-body character illustration | 832×1248 PNG, RGB opaque background | Dedicated chibi, face/portrait crop validation, expression set |
| ユナ | #23 | 1 full-body character illustration | 832×1248 PNG, RGBA | Dedicated chibi, face/portrait crop validation, expression set |
| ノエル | #24 | 1 full-body character illustration | 832×1248 PNG, RGBA | Dedicated chibi, face/portrait crop validation, expression set |
| イツキ | #25 | 1 full-body character illustration | 1024×1536 PNG, RGBA | Dedicated chibi, face/portrait crop validation, expression set |
| アカリ | #26 | 1 full-body character illustration | 832×1248 PNG, RGB opaque background | Dedicated chibi, face/portrait crop validation, expression set; transparent home overlay would need a separately approved asset |

## Verified alpha-channel correction (Issue #64 / PR #64)\n\nThe earlier table's provisional transparency notes were inaccurate. The source-level alpha audit confirms: Kael, Nagi, Theo, Ren, Haru, Yuna, Noel, and Akari are RGBA with transparent pixels; Serena and Mira are opaque RGB. Itsuki (#25) was retrieved and visually verified on 2026-12-13; it is 1024×1536 PNG / RGBA with transparent pixels. Do not use the earlier provisional alpha labels as implementation evidence.\n\n## Important implementation implications

- Issue #32 records that the non-Lilia character display currently falls back mainly to generic `portraitSvg()` output. The official character art therefore needs a character-ID-to-asset mapping before the encyclopedia/profile experience can be considered complete.
- Existing full-body art should be tested in the profile and character-detail card first. A face crop may be sufficient for small list icons; do not commission a second portrait until the actual crop has been evaluated on an iPhone-sized viewport.
- Transparent full-body art exists for most characters, but Serena, Mira, Haru, and Akari source images are opaque. Do not claim these are transparent cutouts or erase their backgrounds automatically.
- The dedicated chibi gap is now specified for all eleven non-Lilia characters. Itsuki's official Issue #25 reference was retrieved and visually verified on 2026-12-13; its dedicated spec is included in PR #76. Lilia already has two chibi candidates. Create one individual transparent PNG per character, based on the corresponding official full-body reference. Each image must preserve face, hair, costume, palette, and signature accessories.
- Expression art for the other 11 characters should be staged after the dialogue scene renderer in Issue #30 is ready to consume semantic expression IDs. Avoid generating 16 expressions per character before the renderer and required emotional vocabulary are established.
- For home layout Issue #33, first test the approved full-body assets in the main slot and crop/scale rules for sub-slots. Only request new home-specific art if the actual composition cannot be achieved without distorting or awkwardly cropping the source art.

## Recommended production order\n\nThe machine-readable chibi batch is tracked in Draft PR #76 and now covers eleven verified non-Lilia references, including Itsuki. It defines specifications only; no chibi binaries have yet been generated or integrated.

1. Finish importing and wiring Lilia's existing full-body, chibi, and selected expression assets.
2. Build a shared character asset manifest keyed by stable character ID, with separate fields for portrait, full-body, chibi, expression map, and scene art.
3. Integrate each of the 11 existing full-body images into the character detail/profile experience and validate icon crops.
4. Produce 11 individual transparent chibi images, one per non-Lilia character, using each character's official issue art as the reference. Do not put multiple characters in one image.
5. Implement home main/sub placement using approved full-body art; commission special poses only where layout testing proves they are necessary.
6. Add expression sets only when Issue #30's scene UI can select and display them by semantic ID.
7. Test iPhone Safari and installed PWA, including missing-image fallbacks and offline loading.

## Source issues

- Lilia: https://github.com/shiukun1127/aster/issues/10
- Kyle: https://github.com/shiukun1127/aster/issues/16
- Nagi: https://github.com/shiukun1127/aster/issues/17
- Theo: https://github.com/shiukun1127/aster/issues/18
- Serena: https://github.com/shiukun1127/aster/issues/19
- Ren: https://github.com/shiukun1127/aster/issues/20
- Mira: https://github.com/shiukun1127/aster/issues/21
- Haru: https://github.com/shiukun1127/aster/issues/22
- Yuna: https://github.com/shiukun1127/aster/issues/23
- Noel: https://github.com/shiukun1127/aster/issues/24
- Itsuki: https://github.com/shiukun1127/aster/issues/25
- Akari: https://github.com/shiukun1127/aster/issues/26
