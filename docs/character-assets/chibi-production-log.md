# Chibi asset production log

Updated: 2026-12-13  
Tracking: Issue #65  
Status: prototype stage; no new chibi is production-approved or integrated.

## Kael — prototype status requires artifact recovery

- Character ID: `kael`
- Official reference: Issue #16, attachment `31984668-a6f7-43b9-80f3-2e5a551a75b1`
- A prior work note described a 1254×1254 RGBA prototype, but its exact file is not currently available in this execution environment for independent inspection.
- Therefore its dimensions, alpha channel, and visual fidelity are not treated as verified here. Do not register or commit it until the actual image file is recovered and checked.

## Nagi — first visual prototype (not production-ready)

- Character ID: `nagi`
- Official reference: Issue #17, primary attachment `bdc77ac9-7e5f-4f52-a61b-757345845932`
- Reference metadata checked: 1024×1536 PNG, RGB source artwork.
- Prototype output: 1254×1254 PNG, RGB (no alpha channel).
- Pose: full-body wave while holding the ornate vine-wrapped bow; distinct from the official standing pose.
- Identity checks: dark green hair, green eyes, gold floral hair ornament, botanical forest-green cloak, white shirt, leather straps, quiver, floral bow, dark trousers, and boots are represented.
- Critical defect: the checkerboard transparency preview is baked into the RGB pixels. The output has no alpha channel and is NOT a transparent cutout.
- Current status: v1 is visual-only and rejected for production. A second generation (v2) now exists as a 1254×1254 RGBA PNG with all four corner alpha values verified as 0. v2 is locally generated but not committed; inspect edge fringe and target-size readability before approval.

## Itsuki — reference gate cleared

- Character ID: `itsuki`
- Official reference: Issue #25, attachment `9c8c55d9-ca5e-42c8-bb70-94689168062e`
- Retrieved and visually inspected on 2026-12-13.
- Reference metadata checked: 1024×1536 PNG, RGBA with transparent pixels.
- Visible identity anchors to preserve: brown tied-back hair, glasses, dark green cloak, cream shirt, dark layered clothing, and book.
- Itsuki is now eligible for a future SD brief; no Itsuki SD image has been generated.

## Production gate for each character

1. Retrieve and inspect the exact official reference.
2. Generate one character and one pose per transparent PNG.
3. Verify dimensions, PNG/RGBA, transparent corners/edges, full silhouette, and no crop.
4. Compare face, hair, costume, palette, and signature accessories against the official reference.
5. Check the pose/silhouette is distinct from other SD characters.
6. Obtain author approval before production registration.
7. Commit the binary locally, register the final path and metadata, connect only to the intended UI, and verify online/offline behavior.

Do not turn an unapproved prototype into a production asset. Do not combine irregular transparent character cutouts into a sheet.


### Nagi — v2 transparent regeneration

- Output: `/mnt/data/a_clean_chibi_style_anime_illustration_on_a_transp.png`
- Dimensions: 1254×1254.
- Format/mode: PNG / RGBA.
- Alpha verification: all four corner pixels have alpha 0; genuine transparency is present (unlike v1).
- Pose: open-hand wave with ornate floral bow held upright in the other hand.
- Status: local candidate; not committed to the repository, not UI-tested, and not production-approved.
