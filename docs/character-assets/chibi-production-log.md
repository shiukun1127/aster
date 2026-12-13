# Chibi asset production log

Updated: 2026-12-13  
Tracking: Issue #65  
Status: prototype stage; no new chibi is production-approved or integrated.

## Kael — first prototype

- Character ID: `kael`
- Official reference: Issue #16, attachment `31984668-a6f7-43b9-80f3-2e5a551a75b1`
- Reference metadata checked: 1024×1536 PNG, RGBA with transparent pixels.
- Prototype output: 1254×1254 PNG, RGBA; all four corners have alpha 0.
- Pose: formal hand-to-chest salute, distinct from the standing reference pose.
- Identity checks: silver hair, blue-violet eyes, navy-and-gold uniform, white chest crest, silver shoulder armor, burgundy-lined navy cape, ornate sword, and dark boots are retained.
- Current status: generated locally; awaiting author review. Not committed to `assets/`, not wired to UI, not marked production-ready.

## Nagi — generation attempt

- Character ID: `nagi`
- Official reference: Issue #17, primary attachment `bdc77ac9-7e5f-4f52-a61b-757345845932`
- Reference metadata checked: 1024×1536 PNG, RGBA with transparent pixels.
- First image-generation attempt returned an error. No Nagi image was produced.
- No retry was made. Resume only in a later explicit generation turn.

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
