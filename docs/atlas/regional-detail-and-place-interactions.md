# Regional Detail Maps & Place Interactions

Status: design specification. Nothing in this document is automatically canon or runtime content.

## Purpose

Turn the World Atlas from a list of names into a navigable view of lived-in places. A regional map should answer four questions:

1. What can the player meaningfully find here?
2. Who works, lives, visits, or passes through here, and what evidence supports that link?
3. What changes when the player returns at another time or after a story event?
4. What can the player learn about the region without turning exploration into a checklist grind?

The regional map is a separate layer from the study-progression map and from any character's personal memory map.

## Map hierarchy

Use a progressive hierarchy rather than one enormous map:

- **World atlas:** broad, schematic reference; only established anchors are shown.
- **Regional overview:** a bounded area with a confirmed or explicitly provisional geographic frame.
- **Settlement map:** a readable illustrated plan of a town, village, port, campus, ranch, or institution.
- **Interior/floor map:** only for a building whose rooms and vertical structure are established.
- **Place detail:** a compact card for a named facility, public space, workshop, home, landmark, or service.

A region must not become a new map merely because a character's story mentions a place. A stable regional boundary, a coherent set of locations, and enough source evidence are required.

## Place categories

Use a small, extensible category vocabulary. Categories describe the function of a place, not its political ownership.

| Category | Examples of eligible content |
|---|---|
| settlement | village, town, city district |
| civic | council hall, gate office, public square |
| work | workshop, market, harbor, farm, ranch |
| learning | library, archive, school, observatory |
| care | inn, rest house, clinic, public kitchen |
| faith | temple, shrine, gathering hall |
| travel | road station, bridge, ferry landing, shelter |
| nature | forest clearing, riverbank, pass, coast |
| history | ruin, monument, excavation, memorial |
| social | music venue, cafe, bathhouse, community room |

A place may have multiple tags, but one primary category. Do not infer services from a building name alone.

## Marker record contract

Every place or map marker needs:

- stable `id` that never depends on its display name;
- `name` and optional aliases;
- `category` and optional secondary tags;
- `parentPlaceId` for containment, never for geographic adjacency;
- `regionId` only when regional membership is supported;
- `mapStatus`: `mapped`, `unplaced`, or `interior_pending`;
- `canonStatus`: `established`, `provisional`, or `design_sample`;
- `provenance[]`: exact source file/story/episode and a concise supporting fact;
- `visibilityRule`: when the player may see the marker;
- `interactionIds[]`: optional links to authored interactions;
- `unknowns[]`: important facts deliberately left unresolved.

Coordinates, adjacency, route edges, travel duration, elevation, and opening hours are separate data, each requiring its own evidence. Never derive them from list order or a decorative illustration.

## Settlement design: lived-in, not icon clutter

A settlement view should have three visual layers:

1. **Landmarks:** a small number of orientation anchors.
2. **Functional districts:** work, civic, residential, learning, and public spaces, only where supported.
3. **Momentary activity:** people, sounds, queues, deliveries, weather, and small events that can change without changing the underlying map.

Keep the default view calm. Use category toggles and search for detail. Avoid pinning every unnamed household or every prop.

### Place detail card

A place detail should show, in order:

- name and what the place does;
- current source/canon status;
- known people linked to it, with relationship type (resident, worker, visitor, story appearance, or uncertain);
- one or two authored environmental details;
- available interactions and their conditions;
- what remains unknown.

Do not present a provisional idea in the same visual style as an established fact.

## Interaction grammar

Interactions should be short, contextual, and optional:

- **Observe:** notice a changed detail, weather, work rhythm, or public notice.
- **Talk:** begin a character/NPC conversation with context appropriate to the speaker.
- **Help:** assist with a small task that has a believable local cause and outcome.
- **Read:** inspect a public record, sign, notice, ledger, or artifact.
- **Rest:** use a supported rest/care facility; never imply free services where none are established.
- **Return:** revisit after a story flag or time period to see a grounded change.

Each interaction must define its trigger, outcome, persistence, and whether it is repeatable. Do not use fake clickable markers.

## Time and change

Use broad authored time bands (morning, midday, evening, night) unless the game has a reliable world clock. Avoid minute-accurate schedules that create obligations.

A place may change through:
- time band;
- weekday/market day, only if the calendar is established;
- season/weather, only if supported;
- story flags;
- player choices with recorded consequences.

If no condition is met, show the stable default scene. Missing schedule data must not hide a character or make the location appear abandoned.

## First candidate regions (not approved maps)

These are candidates for future authoring, not a declaration that their geography is settled.

### Windwait Village / northern frontier

Evidence supports a northern frontier village, snowy roads, shelters, and a practical guide/postal network around Noel's experience. A first settlement map could focus on village services and winter travel infrastructure. Exact layout, population, distances, and the village's relation to other anchors remain unknown.

### Lumina / southern port

Evidence supports a working port, cargo handling, sailors, repair activity, fish-market context, and public music culture. A first map could show the harbor as a functional workplace rather than a fantasy capital. Specific quays, streets, businesses, and the city plan remain unconfirmed.

### Royal Capital

Existing stories support a gate/guard context, Royal Library, Record Institute, Gearwheel Alley workshop, and Crystal Palace/White Ring Guard references in the broader setting. Do not assume these all occupy one walkable city district or that every named institution is inside the capital. Build separate institution/place cards first; connect them spatially only after evidence.

### Volcanic island / dragon ranch

Evidence supports a local settlement, craftspeople, ranch workers, and dragon care. A useful regional view would communicate supplies, animal welfare, weather, and community coordination. Island size, settlement layout, landing site, and sea route remain unknown.

## Player-authored travel notes

Travel notes are personal annotations, not canon. They may contain:
- free text;
- a private checklist;
- a player-selected category;
- an optional attachment reference.

They must remain local/exportable and must never silently modify shared lore or character knowledge. Export/import must validate referenced place IDs and ignore unknown IDs safely.

## Mobile UX

- Touch targets should be at least 44 CSS px where practical.
- A map marker must have a list-based equivalent for screen readers and users who prefer text.
- Detail panels should open as a bottom sheet on narrow screens.
- Search and category filters must remain usable without horizontal scrolling.
- Never rely on color alone to distinguish canon status.
- Keep the global atlas usable when images fail to load.

## Acceptance criteria

A regional map is ready for implementation only when:

- the region boundary and included places have explicit status;
- every marker has a stable ID, category, provenance, visibility rule, and unknowns;
- no unsupported route, distance, coordinate, or service has been added;
- the map has a list alternative and mobile detail behavior;
- interactions define triggers and persistence;
- save changes are additive and validated;
- a test proves that provisional markers are visibly distinguished from established ones.

## Explicit non-goals

- No energy timers, forced daily visits, streak punishment, or expiring character scenes.
- No paid map unlocks or random-pull-gated places.
- No fog-of-war that implies the player has physically travelled somewhere merely by opening a menu.
- No invented city plan to make the map look complete.
- No route planner until geography, terrain, seasonality, and travel evidence are approved.
