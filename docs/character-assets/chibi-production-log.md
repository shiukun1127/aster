# Chibi asset production log

Updated: 2026-12-13  
Tracking: Issue #65  
Status: prototype stage; no new chibi is production-approved or integrated.

## Kael — local prototype recovered and verified

- Character ID: `kael`
- Official reference: Issue #16, attachment `31984668-a6f7-43b9-80f3-2e5a551a75b1`
- Prototype output: `/mnt/data/a_clean_high_detail_chibi_anime_illustration_on_a.png`
- Output metadata: 1254×1254 PNG / RGBA.
- Alpha verification: all four corner pixels have alpha 0; the image contains transparent pixels.
- Visual comparison: silver-lavender hair, blue-violet eyes, navy uniform, wine-red cape, silver shoulder armor, star ornaments, gloves, and sword are consistent with the official reference.
- Pose: upright formal salute with one gloved hand over the chest; distinct full-body chibi silhouette.
- Status: local candidate; not committed to the repository, not UI-tested, and not production-approved.

## Nagi — first visual prototype (rejected)

- Character ID: `nagi`
- Official reference: Issue #17, primary attachment `bdc77ac9-7e5f-4f52-a61b-757345845932`
- Prototype v1: 1254×1254 PNG / RGB, no alpha channel.
- Defect: checkerboard transparency preview is baked into the pixels. Rejected for production; do not commit as a transparent character asset.

## Nagi — v2 transparent regeneration

- Output: `/mnt/data/a_clean_chibi_style_anime_illustration_on_a_transp.png`
- Dimensions: 1254×1254.
- Format/mode: PNG / RGBA.
- Alpha verification: all four corner pixels have alpha 0; the image contains genuine transparent pixels.
- Pose: open-hand wave with ornate floral bow held upright in the other hand.
- Identity anchors represented: dark green hair, green eyes, gold floral hair ornament, botanical forest-green cloak, white shirt, leather straps, quiver, and floral bow.
- Status: local candidate; not committed, not UI-tested, and not production-approved. Edge fringe and target-size readability still require review.

## Itsuki — reference gate cleared; generation attempts rejected

- Character ID: `itsuki`
- Official reference: Issue #25, attachment `9c8c55d9-ca5e-42c8-bb70-94689168062e`
- Retrieved and visually inspected on 2026-12-13; 1024×1536 PNG / RGBA.
- Identity anchors to preserve: brown tied-back hair, glasses, dark green cloak, cream shirt, dark layered clothing, and book.
- Latest attempt: `/mnt/data/a_clean_chibi_anime_illustration_on_a_transparent.png`, 1254×1254 PNG / RGB. The checkerboard is baked into pixels; there is no alpha channel. Reject for production and do not commit.
- The depiction is closer to the verified reference (brown tied-back hair, glasses, green cloak, cream shirt, dark layered clothing, and book), but it fails the required transparent-background gate.
- No valid Itsuki SD candidate exists yet.

## Production gate for each character

1. Retrieve and inspect the exact official reference.
2. Generate one character and one pose per transparent PNG.
3. Verify dimensions, PNG/RGBA, transparent corners/edges, full silhouette, and no crop.
4. Compare face, hair, costume, palette, and signature accessories against the official reference.
5. Check the pose/silhouette is distinct from other SD characters.
6. Obtain author approval before production registration.
7. Commit the binary locally, register the final path and metadata, connect only to the intended UI, and verify online/offline behavior.

Do not turn an unapproved prototype into a production asset. Do not combine irregular transparent character cutouts into a sheet.
