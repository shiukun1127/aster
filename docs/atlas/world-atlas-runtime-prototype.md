# World Atlas Runtime Prototype

Status: prototype UI and authoring boundary. The atlas is separate from the study-progression map.

## What the prototype adds

- An interactive directional reference map inside the existing map page.
- Three selectable broad anchors: Windwait Village in the northern frontier, the Royal Capital as a clearly marked provisional placement, and Lumina on the southern coast.
- A separate list of established places whose precise physical positions are not yet known.
- Detail panels showing the existing source anchor and what remains unknown.
- A player-controlled bookmark list stored additively in `db.atlasBookmarks`, included in the existing JSON backup flow.
- Validation of imported bookmark IDs against the known atlas registry.

## Cartographic truth rules

The drawn land silhouette is decorative and schematic. It is not a surveyed coastline, map projection, scale, route network, or distance model.

The UI deliberately does not draw roads or travel-time connections. It does not place the Shadow City, Starseer Tower, Moon Temple, Crystal Palace, forest community, or volcanic island ranch at invented coordinates.

The Royal Capital's central placement is a provisional design hypothesis, not approved canon. The northern frontier and southern port labels reflect existing character/story anchors, but their exact coordinates and distances remain unknown.

Selecting a place opens its source-grounded summary and unresolved questions. Bookmarking means "save to my travel notes"; it does not claim that the player physically visited or discovered that place.

## Separation from the study map

The existing progression map remains unchanged and continues to express study-time milestones and exam progression. The World Atlas is a distinct geographic reference layer. Study hours do not unlock physical geography, and map positions do not imply story chronology.

## Persistence and compatibility

- Existing `aster-data-v1` storage remains the source of truth.
- `atlasBookmarks` is an additive field with an empty default.
- Existing records, bonds, inventory, story-read flags, character IDs, and story IDs are not renamed or rewritten.
- Existing JSON export naturally includes the additive field; import validates bookmark IDs before replacement.
- No migration or destructive rewrite is introduced.

## Next map-development stages

1. Review and approve the broad regional topology before drawing coastlines or rivers.
2. Resolve watershed alternatives and settlement constraints from the world-bible documents.
3. Add routes only when endpoints, terrain, seasonality, and travel evidence are approved.
4. Add fog-of-war and discovery states only when the game has explicit exploration actions and progression rules.
5. Add regional detail maps and character-specific memory maps without treating a character's blank map as proof that a region is unknown to everyone.
