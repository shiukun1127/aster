# Lilia character asset audit

Source: [Issue #10](https://github.com/shiukun1127/aster/issues/10). Audit status: partial visual review, 2026-12-13.

## Confirmed current app usage

The current app references `./assets/lilia.webp` via `characterArt()`. This is already used by:
- Home party display (`renderHomeParty()`)
- Party/companion cards (`renderParty()`)
- Companion profile portrait (`openCompanionProfile()`)

Thus Lilia currently has a working shared portrait in these three surfaces. This does not prove that the portrait is the best crop/asset for each surface.

The repository `assets/` directory currently contains only `home-scenes.webp` and `lilia.webp`.

## Visually inspected Issue #10 attachments

The following eight images (the final eight attachment URLs in the issue body at the time of review) were opened directly. All eight are square, close-up facial-expression illustrations of Lilia with the same purple hat, pale hair, purple eyes, and lavender outfit:

| Attachment | Visual description | Suggested use |
|---|---|---|
| 638fc444-c3d6-4d2c-8db8-0a5d1867f842 | Thinking / pondering, hand near chin | Dialogue expression |
| 625ad57e-e9a9-492d-b3d2-392a54446627 | Bright open smile, hand reaching forward | Greeting / happy dialogue |
| f7ee0ccc-d433-4fed-a9f9-84047f3560d8 | Closed-eye gentle smile, hands together | Warm / pleased dialogue |
| 214cd338-eef3-43ea-b40f-2ef3cee3c7de | Sleepy yawn | Tired dialogue |
| baa10e94-f1dc-430d-a0eb-e6d1749e597d | Puffed cheeks / pout | Frustrated / playful dialogue |
| d2fa58d0-6003-4e52-8449-c03517ffe4e3 | Downcast, subdued expression | Sad / discouraged dialogue |
| c816dded-85a8-47a9-bbc5-914098c6d462 | Wink with finger raised | Idea / playful dialogue |
| 2ee16fd8-a957-43d8-998e-188e0945308e | Wide-eyed excited smile, fists raised | Excited / celebration dialogue |

These eight are confirmed expression candidates, but they are still Issue attachments, not local app assets.

## Not yet verified

The other 19 attachments in Issue #10 have not yet been visually opened in this audit. Their roles must not be treated as confirmed. In particular, a dedicated transparent full-body cutout, chibi cutout, profile portrait, or scene illustration has not been verified from the eight inspected images.

## Required remaining work

1. Import the eight confirmed expressions into `assets/characters/lilia/expressions/` as local files. Keep each as an individual image, without adding labels or compositing a sheet.
2. Inspect and classify the remaining 19 issue attachments before deciding whether additional Lilia images are needed.
3. Wire expression selection into the conversation renderer only after checking the scene data contract in Issue #30. Current `talkCompanion()` is toast-only and does not render an illustrated dialogue scene.
4. Review the existing `lilia.webp` crop in home, party, and profile separately. Keep it in place until a verified better asset is imported.
5. Check Issue #32 (encyclopedia) and #33 (home layout) against the final asset mapping.

## Constraints

- Preserve the supplied art exactly; do not redraw, recolor, or alter Lilia's face, hair, outfit, or proportions.
- Do not use Issue attachment URLs directly in the app; local assets are needed for reliable offline/PWA use.
- Do not mark the character asset work complete until the images are committed to the repository and verified in the relevant UI.
