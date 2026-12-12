# Lilia character asset audit

Source: [Issue #10](https://github.com/shiukun1127/aster/issues/10). Audit status: all 27 attachments visually classified, 2026-12-13.

## Confirmed current app usage

The current app references `./assets/lilia.webp` via `characterArt()`. This is already used by:
- Home party display (`renderHomeParty()`)
- Party/companion cards (`renderParty()`)
- Companion profile portrait (`openCompanionProfile()`)

The repository `assets/` directory was previously found to contain only `home-scenes.webp` and `lilia.webp`. The current shared portrait remains in place; do not replace it until each surface has been checked against the candidate images.

## Issue #10 attachment inventory (27/27 reviewed)

The first 19 attachments were downloaded and visually inspected at full image resolution/contact-sheet scale in this audit. The final eight were already visually inspected and described in the previous audit. IDs below are the exact GitHub attachment UUIDs.

| # | Attachment UUID | Visual classification | Format / notes | Recommended role |
|---:|---|---|---|---|
| 1 | b34935f6-d7ca-4e50-afbc-c5887f4e4392 | Full-body Lilia, standing, complete costume and staff | 832×1248 PNG, alpha channel | Main/profile full-body candidate |
| 2 | 2f681b6c-af6a-4884-b3e6-6fbdc57e5603 | Magical scene illustration, Lilia looking upward | 1254×1254 PNG, opaque | Story/event scene |
| 3 | 9101a7eb-bf81-4c57-ab3f-0c9a1d4dd693 | Dynamic happy scene, Lilia reaching forward | 1672×941 PNG, opaque | Story/event scene |
| 4 | 8f751012-7857-486d-9ad4-efa5bfffc2a0 | Seated / calm magical scene | 1672×941 PNG, opaque | Story/event scene |
| 5 | 56fc7823-a082-4a88-b5b0-e3c44993f436 | Worried / tearful, strained expression | 356×358 JPEG, opaque | Dialogue expression |
| 6 | 7a8e4e1a-b8fd-4deb-98eb-0befc8a87a68 | Open-mouth cheerful expression | 882×846 JPEG, opaque | Happy dialogue |
| 7 | a1e85de3-d0af-4626-b394-2497cfb1a84f | Closed-eye bright smile | 856×853 JPEG, opaque | Happy / pleased dialogue |
| 8 | 5de962dd-4cc1-4d83-ad01-cd1dca4dc010 | Blushing / embarrassed, eyes lowered | 1179×1168 JPEG, opaque | Shy dialogue |
| 9 | 866cb04f-c9ab-4671-9c73-09933b720d45 | Surprised, mouth open, alert marks | 1107×1100 JPEG, opaque | Surprise dialogue |
| 10 | c7d04d1c-77c5-499d-bcc5-89dcbc135859 | Chibi Lilia, full figure with star wand | 1331×1181 PNG, alpha channel | Chibi / small reactions |
| 11 | a92bced6-f84c-42d4-a381-3c3151af444e | Chibi Lilia, front-facing cheerful pose | 1216×1293 PNG, alpha channel | Chibi / home and reward |
| 12 | 47039df2-ce3e-4690-babc-cde0da247d36 | Gentle neutral smile | 307×304 JPEG, opaque | Dialogue / portrait crop |
| 13 | 2884da6b-b217-4ddb-800b-8744a8547d4b | Eyes-closed broad smile | 307×304 JPEG, opaque | Happy dialogue; similar to #7/#22 |
| 14 | beebc218-1811-4d44-92de-65b85abe3885 | Wide-eyed surprised / open-mouth | 307×304 PNG, opaque | Surprise dialogue |
| 15 | f2c19a95-5a9d-408b-b4bf-6478d18bbd09 | Thinking, finger near chin | 307×303 PNG, opaque | Thinking dialogue; similar to #20 |
| 16 | 0b96f005-36e4-47f6-a9b3-76eb9d9e17ce | Calm / serious focused expression | 306×298 JPEG, opaque | Serious dialogue |
| 17 | ebf8f32a-f671-4ee7-ba3e-c4cd90e1d921 | Angry / irritated with anger mark | 306×298 JPEG, opaque | Angry dialogue |
| 18 | 651baf70-2443-4fe5-ba0a-29ff07ebcd3a | Sleepy / drooping eyelids | 303×298 JPEG, opaque | Tired dialogue |
| 19 | ecbc8d60-4315-4f61-a549-2c03d4a8a1da | Uneasy / pleading, hands clasped | 303×298 JPEG, opaque | Worried / requesting dialogue |
| 20 | 638fc444-c3d6-4d2c-8db8-0a5d1867f842 | Thinking / pondering, hand near chin | Previously inspected; square close-up | Thinking dialogue; similar to #15 |
| 21 | 625ad57e-e9a9-492d-b3d2-392a54446627 | Bright open smile, hand reaching forward | Previously inspected; square close-up | Greeting / happy dialogue |
| 22 | f7ee0ccc-d433-4fed-a9f9-84047f3560d8 | Closed-eye gentle smile, hands together | Previously inspected; square close-up | Warm / pleased dialogue; similar to #7/#13 |
| 23 | 214cd338-eef3-43ea-b40f-2ef3cee3c7de | Sleepy yawn | Previously inspected; square close-up | Tired dialogue |
| 24 | baa10e94-f1dc-430d-a0eb-e6d1749e597d | Puffed cheeks / pout | Previously inspected; square close-up | Frustrated / playful dialogue |
| 25 | d2fa58d0-6003-4e52-8449-c03517ffe4e3 | Downcast, subdued expression | Previously inspected; square close-up | Sad / discouraged dialogue |
| 26 | c816dded-85a8-47a9-bbc5-914098c6d462 | Wink with finger raised | Previously inspected; square close-up | Idea / playful dialogue |
| 27 | 2ee16fd8-a957-43d8-998e-188e0945308e | Wide-eyed excited smile, fists raised | Previously inspected; square close-up | Excited / celebration dialogue |

## Findings and gaps

- 27/27 attachments now have a visual classification; this is not the same as having all 27 integrated into the app.
- There is already one transparent full-body candidate (#1) and two transparent chibi candidates (#10–11). Do not generate replacements for these until their quality and actual UI fit are tested.
- There are 21 close-up expression candidates (#5–9 and #12–27). They are separate images, not a sprite sheet. Several are similar in emotional role (especially happy and thinking), so select a compact set by actual dialogue use rather than importing all indiscriminately.
- The expression close-ups are mostly opaque JPEG/PNG images, not transparent cutouts. Use them inside a framed dialogue portrait/portrait card, or commission transparent redraws only if the UI specifically requires cutout placement. Do not remove backgrounds destructively without approval.
- Three scene illustrations (#2–4) are available for event/story backgrounds.
- A dedicated new icon is not automatically required: first compare the existing `lilia.webp` and the close-up candidates in the actual icon/card crops.
- The full-body and chibi assets have alpha channels. Preserve transparency and store them as individual files.
- Do not merge transparent irregular figures into a sprite sheet. Expression images may be arranged into a regular sheet only if the app renderer actually requires that format; separate files are safer for the existing candidates.

## Recommended implementation order

1. Compare `assets/lilia.webp` with #1 and the close-up candidates in home, party card, and profile contexts. Keep the current asset until replacements are proven better per surface.
2. Import #1 as a dedicated full-body local asset and #10/#11 as two individual chibi local assets, after validating their alpha edges and dimensions. Do not stretch one image into a different pose.
3. Select the strongest non-duplicative expression set from the 21 candidates. Preserve original files and use stable semantic IDs (for example `neutral`, `happy`, `surprised`, `thinking`, `serious`, `angry`, `sleepy`, `worried`, `shy`, `sad`, `excited`, `playful`). Keep variants where they add a clearly distinct acting beat.
4. Import selected expression images into local `assets/characters/lilia/expressions/` files. Do not reference Issue attachment URLs from the app; local assets are needed for reliable offline/PWA behavior.
5. Use scene art #2–4 only in story/event contexts with matching aspect ratio and safe cropping.
6. Wire expressions to the scene renderer only after checking Issue #30's scene data contract. Current `talkCompanion()` is toast-only and does not render an illustrated dialogue scene.
7. Align profile/encyclopedia display with Issue #32 and home placement with Issue #33. Do not treat those issues as already implemented.
8. Verify the imported assets in the actual iPhone/PWA UI and test fallback behavior before marking the work complete.

## Constraints

- Preserve the supplied art exactly; do not redraw, recolor, or alter Lilia's face, hair, outfit, or proportions.
- Do not stretch the existing standing art into new poses.
- Do not use Issue attachment URLs directly in the app.
- Do not mark character asset work complete until files are committed locally and verified in the relevant UI.
