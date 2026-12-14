# World Atlas Runtime Prototype

Status: prototype UI and authoring boundary. The atlas is separate from the study-progression map.

## What the prototype adds

- An interactive directional reference map inside the existing map page.
- Three selectable broad anchors: Windwait Village in the northern frontier, the Royal Capital as a clearly marked provisional placement, and Lumina on the southern coast.
- A searchable place index covering every registered location, including both mapped anchors and locations whose physical positions remain unresolved.
- Four index filters: all places, currently mapped anchors, unplaced anchors, and player-bookmarked places.
- Search across place name, region, facility type, associated character, source-grounded summary, and unresolved questions.
- Character-linked map lenses for all 12 existing companions, showing only locations explicitly linked to each character in the current source material.
- Region filters for the currently registered labels (Northern Frontier, Royal Capital surroundings, Royal Capital, Southern Coast, Volcanic Island, and unresolved location), combinable with character lenses.
- An explicit empty state when a character/region combination has no registered location; no unrelated location is substituted.
- In a character lens, unrelated mapped pins are hidden; the UI explicitly distinguishes "not recorded in this character-linked index" from "the character does not know this place".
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

## Feature research and adoption policy

The feature review compared:
- Genshin Impact / HoYoLAB: region switching, searchable marker categories, player pins, notes, and route planning.
- Honkai: Star Rail / HoYoLAB: separate map layers for multi-level spaces, plus landmarks and readable-item markers.
- Blue Archive: character visits to a customizable shared space, character-specific furniture interactions, and location-based schedules that connect places to character bonds.
- Wuthering Waves community map tools: category toggles, marker search, progress tracking, and multi-floor location layers.

ASTER should borrow the interaction patterns, not reproduce the source games' grind or monetization. Map features must serve exploration, character stories, world understanding, and study-adventure progression.

## Next map-development stages

The detailed specifications are maintained separately:
- [Lumina Regional Blueprint](regions/lumina-regional-blueprint.md): working port, cargo and repair activity, public music, Haru's source-bounded daily-life scenes.
- [Windwait Village Regional Blueprint](regions/windwait-regional-blueprint.md): frontier services, route guidance, postal relays, shelters, and Noel's community role.
- [Regional Detail Maps & Place Interactions](regional-detail-and-place-interactions.md)
- [Character Presence & Daily-Life Model](character-presence-and-daily-life-model.md)
- [Community Network & Local Life Model](community-network-model.md)
- [Lumina Community & Workforce Blueprint](regions/lumina-community-and-workforce.md)
- [Windwait Community & Workforce Blueprint](regions/windwait-community-and-workforce.md)
- [Community Event Chain Specification](community-event-chain-spec.md): persistent event states, evidence provenance, off-screen fallbacks, and mobile tests.
- [Lumina Social Network](regions/lumina-social-network.md): provisional role slots and reciprocal social dynamics around Haru's established context.
- [Windwait Social Network](regions/windwait-social-network.md): provisional role slots and shared responsibility around Noel's established context.
- [Character Life Dossiers v0.1](character-life-dossiers-v0.1.md): twelve source-bounded companion life frameworks, ongoing loops, knowledge limits, and flexible rhythms.
- [Relationship State Model](relationship-state-model.md): multidimensional relationship states, provenance, privacy, and deterministic updates.
- [Character Interaction Seeds](character-interaction-seeds.md): twelve existing profile links translated into optional, non-canon scene prompts.
- [Interregional Contact & Information Flow](interregional-contact-and-information-flow.md): evidence-led exchange of messages, testimony, objects, records, and cultural practices without inventing routes.
- [Companion Long-Term Goal Framework](companion-long-term-goal-framework.md): nonlinear, character-owned goal directions and non-punitive outcomes.
- [Off-Screen Simulation & World-Time Contract](off-screen-simulation-and-world-time.md): deterministic event-driven life updates, no wall-clock penalties, and save/replay boundaries.
- [Resident Identity Dossier Framework](resident-identity-dossier-framework.md): individuality, independent lives, reciprocal relationships, knowledge boundaries, and canon gates for future residents.
- [Resident Dialogue & Knowledge Boundaries](resident-dialogue-and-knowledge-boundaries.md): character-scoped knowledge retrieval, privacy, uncertainty, read-only dialogue generation, and safe fallback behavior.
- [Character Interiority & Voice Bible](character-interiority-and-voice-bible.md): twelve distinct provisional inner-life profiles, voice principles, emotional continuity, and dialogue quality review.
- [Companion Episodic Memory & Perspective](companion-episodic-memory-and-perspective.md): personal memory provenance, subjective interpretation, uncertainty, privacy, and non-destructive reinterpretation.
- [Character Conversation Behavior Atlas](character-conversation-behavior-atlas.md): twelve distinct attention, reasoning, pacing, disagreement, trust, apology, silence, and everyday-scene behavior profiles.
- `schemas/character-conversation-behavior.schema.json` and `data/characters/conversation-behavior.provisional.json`: structured conversation behavior rules for all twelve existing companions, kept provisional and runtime-ineligible.
- `scripts/validate-conversation-behavior.mjs`: checks character coverage, behavioral dimensions, and ordinary scene seed coverage.
- `schemas/companion-memory-card.schema.json` and `data/characters/memory-cards.provisional.json`: six source-bounded memory fixtures with owner, evidence, perspective, interpretation, and disclosure boundaries.
- `scripts/validate-companion-memory.mjs`: checks memory ownership, provenance, uncertainty, and privacy.
- `schemas/character-interiority.schema.json` and `data/characters/interiority.provisional.json`: twelve structured profiles with values, contradictions, blind spots, stress/recovery patterns, humor, speech, boundaries, and 36 voice-calibration lines.
- `schemas/character-pair-scene.schema.json` and `data/characters/pair-scenes.provisional.json`: twelve nuanced scene seeds using existing profile links only, with differing perspectives and unresolved boundaries.
- `scripts/validate-character-interiority.mjs` and `scripts/validate-character-pair-scenes.mjs`: coverage and non-canon relationship-boundary checks.
- [Local Economy & Work Dependency Model](local-economy-and-work-dependency-model.md): role-based work cycles, labor/capability boundaries, information provenance, and non-punitive progression.
- [Resident Actions & Local History Traces](resident-actions-and-local-history-traces.md): action-to-evidence lifecycle, custody, local history, corrections, and journal provenance.
- [Resident Interaction & Ambient Scenes](resident-interaction-and-ambient-scenes.md): optional resident-to-resident scenes, player agency, privacy, and read-only rendering.
- `schemas/community-work-cycle.schema.json` and `data/community/work-cycles.provisional.json`: four role-linked work cycles that can proceed without player intervention and preserve non-punitive fallback states.
- `schemas/local-history-trace.schema.json` and `data/world/local-history-traces.provisional.json`: five event-linked local evidence traces with explicit custody, visibility, confidence, and status.
- `scripts/validate-work-and-traces.mjs`: checks resident/event references, privacy, and non-punitive work-cycle outcomes.
- `schemas/ambient-scene.schema.json` and `data/community/ambient-scenes.provisional.json`: four source-bounded sample scenes for Lumina and Windwait; runtime-ineligible.
- `scripts/validate-ambient-scenes.mjs`: dependency-free participant, region, privacy, and state-effect checks.
- `schemas/resident-knowledge-item.schema.json` and `data/community/resident-knowledge.provisional.json`: four source-bounded knowledge examples, including sealed-message and rumor boundaries.
- `scripts/validate-resident-knowledge.mjs`: dependency-free provenance and disclosure checks.

Provisional resident data (not canon or runtime content):
- `schemas/resident-dossier.schema.json` and `data/community/resident-dossiers.provisional.json`: fifteen anonymous role-based design dossiers across Lumina and Windwait.
- `schemas/resident-relationship-edge.schema.json` and `data/community/resident-relationships.provisional.json`: eleven reciprocal relationship examples with explicit shared basis and productive tension.
- `scripts/validate-resident-dossiers.mjs` and `scripts/validate-resident-relationships.mjs`: dependency-free identity and graph integrity checks.

The provisional event registry remains outside runtime:
- `schemas/world-event.schema.json`: event scope, participants, preconditions, visibility, and idempotency contract.
- `data/world/events.provisional.json`: six bounded event samples; all remain runtime-ineligible.
- `scripts/validate-world-events.mjs`: dependency-free event ID, idempotency, and state-boundary checks.

Additional provisional registries:
- `schemas/contact-packet.schema.json` and `data/world/contact-packets.provisional.json`: five contact examples with explicit source, privacy, and zero geography assertions.
- `schemas/companion-goal-arcs.schema.json` and `data/characters/goal-directions.provisional.json`: twelve character goal directions, all runtime-ineligible.
- `scripts/validate-contact-packets.mjs` and `scripts/validate-goal-directions.mjs`: dependency-free integrity checks.

The provisional character registry remains outside runtime content:
- `schemas/character-life.schema.json`: structured dossier contract.
- `data/characters/life-dossiers.provisional.json`: twelve character dossiers, twenty-four ongoing-life loops, and twelve existing profile links; runtime eligibility is false.
- `scripts/validate-character-life.mjs`: dependency-free integrity checks.

The machine-readable community registry is intentionally kept outside runtime content:
- `schemas/community-network.schema.json`: schema for role, relationship, and event records.
- `data/community/networks.provisional.json`: provisional Lumina and Windwait role graphs and event samples; explicitly not runtime-eligible.
- `data/community/README.md`: data boundaries and promotion policy.
- `scripts/validate-community-network.mjs`: dependency-free ID, reference, and canon-boundary checks.

These documents are design contracts only; they do not add canon or runtime behavior.

### P0 — strengthen the current atlas

1. Keep the searchable place index and its four filters (implemented in this prototype).
2. Add place-type categories and richer detail cards only when the source registry can supply stable metadata.
3. Add a dedicated saved-travel-notes view with optional player-authored notes and images; keep it local and exportable.
4. Add mobile touch targets, keyboard accessibility, empty states, and browser rendering checks.
5. Expand character-linked views only from explicit source links; current first-pass lenses are implemented for all 12 companions.
6. Expand regional detail views only when each region has approved geographic and settlement data; current region filters are an index over existing labels, not new maps or coordinate claims.

### P1 — make places feel inhabited

1. Add a regional detail view for each approved region, with named settlements, institutions, services, and local points of interest. Follow the regional map hierarchy, marker contract, and mobile acceptance criteria in the regional detail specification.
2. Add character presence cards and short ambient scenes at places where a character is canonically connected.
3. Expand the current character-linked place lenses into distinct map annotations: a northern route notebook for Noel, port and shipping notes for Haru, and observation/star records for Lilia. A blank area on one character's map means "not recorded by this character", not "unknown to the world".
4. Add a lightweight daily/weekly schedule layer only after each character has a plausible routine, travel constraints, and off-screen continuity rules. Use broad time bands, provenance, certainty labels, and deterministic off-screen fallbacks from the character-presence specification.
5. Consider a home/camp/cafe-like shared space with character visits and unique object interactions, but make it a lived-in feature rather than an idle reward machine.

### P2 — exploration systems

1. Add map layers for underground spaces, interiors, and multi-floor structures when those spaces exist in the world model.
2. Add discovery/fog-of-war only alongside explicit player exploration actions and a clear save-state model.
3. Add collectible, archive, quest, community, and event markers with category toggles and progress counts.
4. Add route planning only after route endpoints, terrain, seasonality, and travel evidence are approved. Routes must account for closures, ferries, passes, weather, and local knowledge rather than drawing convenient straight lines.
5. Add contextual travel logs and discovered documents that connect map locations to the historical-artifact registry.

## Runtime and design constraints

- Keep the PWA lightweight: responsive 2D maps, compact data, and optional detail layers before considering heavier rendering.
- Avoid energy timers, punitive daily expiry, or forced check-ins. Character schedules should create believable life, not pressure the player to log in.
- Character knowledge must be filtered by what each character plausibly knows; the global atlas and character memory maps are separate views.
- Every map marker must have a stable ID, category, source/provenance, visibility rule, and explicit canon status.
- Do not add routes, exact coordinates, travel times, or physical discovery flags from assumptions.
