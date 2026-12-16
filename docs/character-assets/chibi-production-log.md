# Chibi asset production log

Updated: 2026-12-13  
Tracking: Issue #65  
Status: three user-provided chibi candidates found in character Issues; localization and UI QA remain open.

## Kael — user-provided chibi found in Issue #16

- Attachment: `6e38e928-5fc3-4fe6-88fd-425da7e07568`
- Dimensions: 1024×1024 PNG / RGBA.
- Alpha: alpha channel present; range 0–255; transparent pixels verified.
- Visual: silver hair, blue-violet eyes, dark navy outfit, red cape, silver shoulder armor, and gold accents.
- Status: source-attached candidate; not localized or UI-tested; human approval required.
- Thumbnail QA (2026-12-13): reviewed at 64×64 on light and dark backgrounds; face, silhouette, cape, and armor remain distinguishable. No obvious baked checkerboard or large matte fringe in the thumbnail composite. Final edge and in-app surface QA remain open.

## Nagi — user-provided chibi found in Issue #17

- Attachment: `b7fe31d6-8511-4880-ba49-5b972be8ef28`
- Dimensions: 1254×1254 PNG / RGBA.
- Alpha: alpha channel present; all four corners alpha 0; transparent pixels verified.
- Visual: dark green hair, green eye, floral hair ornament, botanical green outfit, quiver, and ornate floral bow.
- Pose: energetic wink and open-hand reach while holding the bow.
- Status: source-attached candidate; not localized or in-app UI-tested; human approval required.
- Thumbnail QA (2026-12-13): reviewed at 64×64 on light and dark backgrounds; face and energetic pose remain recognizable. Bow and extended hand make the silhouette wide, so party cards need sufficient horizontal room. No obvious baked checkerboard or large matte fringe in the thumbnail composite. Final edge and in-app surface QA remain open.

## Itsuki — user-provided chibi found in Issue #25

- Attachment: `e45df48f-8c25-4fe5-97d9-e8212066f54c`
- Dimensions: 896×1097 PNG / RGBA.
- Alpha: alpha channel present; range 0–255; transparent pixels verified.
- Visual: brown tied-back hair, glasses, dark green cloak with gold botanical trim, cream shirt, dark layered clothes, and a book.
- Status: source-attached candidate; not localized or UI-tested; human approval required.
- Correction: the earlier local generation attempt was a separate failed RGB image. It must not be confused with this user-provided Issue #25 attachment, which does have an alpha channel.
- Thumbnail QA (2026-12-13): reviewed at 64×64 on light and dark backgrounds; hair, glasses/face, book, and cloak remain broadly recognizable, though fine book/clothing detail softens. No obvious baked checkerboard or large matte fringe in the thumbnail composite. Final gray-matte edge and in-app surface QA remain open.

## Earlier local prototypes

- Nagi v1 local output: rejected; checkerboard baked into RGB pixels.
- Nagi v2 local output: RGBA with transparent corners; remains a local prototype, separate from the user-provided Issue #17 attachment.
- Kael local prototype: historical prototype record only; the newly found Issue #16 attachment is now the primary candidate.
- Itsuki local generation attempt: rejected because it was RGB; it is distinct from the valid RGBA attachment now found in Issue #25.

## Production gate for each character

1. Retrieve and inspect the exact official reference and character-specific SD attachment.
2. Verify PNG/RGBA, transparent pixels, clean edges, full silhouette, and no crop.
3. Compare face, hair, costume, palette, and signature accessories against the official reference.
4. Check distinct pose/silhouette and readability at target mobile sizes.
5. Obtain author approval before production registration.
6. Copy approved binaries into local `assets/characters/<characterId>/...` paths and register metadata.
7. Connect only to intended UI surfaces; verify online/offline behavior.

Do not turn an unapproved prototype into a production asset. Do not combine irregular transparent character cutouts into a sheet.


## Theo — reference reviewed; two local attempts rejected

- Official reference: Issue #18, attachment `f31ea95d-8f2e-437e-a32d-cc70da719246`, 832×1248 PNG / RGBA with transparent corners.
- Identity anchors: tousled brown hair, amber eyes, brass goggles, green-and-gold coat, cream shirt, leather straps, utility satchel with colored vials, and blue potion flask.
- Attempt 1: `a_clean_chibi_anime_illustration_on_a_transparent.png`, 1254×1254 PNG / RGB. Checkerboard is baked in; no alpha channel. Rejected.
- Attempt 2: `a_detailed_chibi_style_anime_illustration_on_a_tra.png`, 1312×1199 PNG / RGB. Checkerboard is baked in; no alpha channel. Rejected.
- Both attempts are visual-only and must not be committed or registered as transparent assets.
- Next attempt should use a different generation/background workflow and be checked for a real alpha channel before any further visual review.


## Ren — user-provided chibi found in Issue #20; on hold

- Attachment: `b1a44ab8-4780-4f30-8cd8-d96f4754e0e1`
- Dimensions: 1254×1254 PNG / RGBA; all four corner alpha values are 0.
- Edge QA: non-zero alpha reaches the canvas edge, so the safe transparent-margin gate is not met.
- Status: source-attached candidate only; do not localize or integrate until re-exported with safe transparent padding and rechecked.

## Serena — user-provided chibi found in Issue #19; on hold

- Attachment: `2a481014-6fbd-49f6-a450-f0981f07e82e`
- Dimensions: 1024×1024 PNG / RGBA; alpha range 0–255 and all four corners alpha 0.
- Edge QA: alpha bounding box is (2, 0, 877, 1007), touching the top edge and leaving only 2 px at the left. This fails the safe-margin gate.
- Status: source-attached candidate only; do not localize or integrate until re-exported with safe transparent padding and rechecked.
