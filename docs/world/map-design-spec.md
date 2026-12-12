# Map Design Specification

> Status: implementation/design boundary.  
> Source checked: current `index.html` on main.  
> Purpose: prevent the existing study-progression journey from being mistaken for the physical geography of ASTER.

## 1. Two different maps currently coexist conceptually

The current home UI contains a vertical `.world-map` with nodes such as:
- はじまりの村;
- 知識の森;
- 星明かりの平原;
- 共通テストの門;
- 試練の山脈;
- 北の星、北海道大学.

The first areas unlock from cumulative study time, and later nodes represent the user's exam milestones. This is a **study-progression map**: it translates the player's learning journey into a fantasy metaphor.

It is not yet a complete in-world geographic map. Its vertical node order does not prove that the places are adjacent, that the player physically travels between them, or that the exam gates are literal locations in the world's geography.

The story chapter data separately names 北天の山脈 as a region in a narrative chapter. This is an in-world place reference, but it does not establish the coordinates or borders of a full continent.

## 2. Required map layers

ASTER should eventually support distinct map views that share stable location IDs:

### A. Study journey map
Purpose: show study progression, unlocks, exam milestones, and the player's learning journey.

Rules:
- Keep current stage IDs and unlock thresholds stable unless separately migrated.
- Do not force real geography to follow the order of study unlocks.
- Study nodes may be symbolic, thematic, or metaphorical.
- A node can reference an in-world location, but that relationship must be explicit.

### B. World atlas
Purpose: show the world's large-scale physical and political geography.

Layers:
- landmasses and coastline;
- mountains, plateaus, rivers, lakes, forests, grasslands, drylands and islands;
- climate and seasonal patterns;
- countries, leagues, autonomous communities and disputed jurisdictions;
- major cities, villages, temples, towers, archives, academies and ports;
- roads, trails, river routes, sea lanes and travel-time ranges;
- explored, rumored, restricted and unknown areas.

### C. Regional travel map
Purpose: support exploration and travel gameplay.

Each route segment should include:
- from/to location IDs;
- terrain and route type;
- normal duration range;
- seasonal and weather constraints;
- transport options;
- rest stops, shelters, water and supply points;
- legal checkpoints, tolls and permissions;
- route condition and reliability.

### D. Character memory maps
Purpose: show how an individual character understands a place.

A character map may be incomplete, outdated, biased, or based on hearsay. Noel's detailed northern map and blank southern margin are an example of personal coverage, not an authoritative world atlas.

## 3. Shared data contract

The maps should share entity identity, not share presentation or imply the same progression.

A future location record should have:
- immutable `location_id`;
- display name and aliases;
- parent region;
- coordinates or relative map geometry when established;
- location type;
- physical setting;
- political jurisdiction;
- access status;
- story references;
- map visibility conditions;
- source and canon status.

A future route record should have:
- immutable `route_id`;
- endpoint location IDs;
- route segments and intermediate stops;
- travel mode;
- duration range;
- seasonal modifiers;
- access requirements;
- story references;
- canon status and source.

Do not assign fake coordinates merely to make an early map renderer work. A schematic graph is acceptable until scale and physical geography are validated.

## 4. Existing map and story integration constraints

- Preserve current study-stage IDs, unlock thresholds, and progress state.
- Preserve story chapter IDs and companion episode IDs.
- A study node may link to a geographic location through a separate field, never by reusing its stage ID as a location ID.
- Existing names such as はじまりの村 and 知識の森 must be checked against their story text before adjacency is asserted.
- A character's home location must not be changed merely because a map layout looks more attractive.
- The world atlas may include locations not yet implemented in gameplay.
- The regional travel map should reveal only what the player has plausibly learned, while the authoring source retains the full setting.

## 5. Proposed UI progression

1. **Now:** keep the study journey map intact; maintain world geography in version-controlled design data.
2. **Next:** add a non-interactive atlas prototype with provisional regions and clearly marked unknowns; do not replace the current home map.
3. **After map review:** implement a region detail panel with locations, local context, and discovered information.
4. **After route validation:** add route selection, estimated travel duration, and travel events.
5. **Later:** add fog-of-knowledge or character-specific map annotations without altering study progress.

## 6. Acceptance criteria before a world atlas becomes a game feature

- [ ] Study progression and physical geography are separate data models.
- [ ] Every map marker resolves to a stable location ID.
- [ ] No fake adjacency or coordinates are used.
- [ ] Existing stage unlocks and study records remain unchanged.
- [ ] Travel routes have plausible intermediate segments and time ranges.
- [ ] Unknown areas are represented as knowledge states, not deleted empty space.
- [ ] Mobile map interaction works without obscuring study controls.
- [ ] The atlas remains useful even when no new story chapter is unlocked.
- [ ] All new lore remains provisional until approved.
