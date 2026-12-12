# ASTER World Bible

> Status: design workspace / PROVISIONAL  
> Scope: geography, societies, history, characters, and story continuity  
> Canon authority: only entries explicitly approved by the project owner become CANON.

ASTER is a world inhabited independently of the player. The setting must support stories that happen off-screen, regional differences, travel constraints, institutions with competing interests, and characters whose lives do not revolve around the academy or protagonist.

## Documents

- [Geography and spatial model](./geography.md) — landforms, climate logic, water systems, travel network, and provisional regional anchors.
- [Polities and institutions](./polities.md) — political entities, civic institutions, trade, faith, research, and unresolved questions.
- [Character-world links](./character-world-links.md) — existing character origins, homes, motivations, and established relationships.
- [History and cultures](./history-and-cultures.md) — plural historical eras, cultural variation, language contact, festivals, and shared memory.
- [Existing place register](./place-register.md) — existing named locations and institutions, known character connections, and unresolved design questions.
- [Existing story continuity audit](./existing-story-continuity.md) — all 36 companion episodes, established facts, continuity distinctions, and unresolved links.
- [Opening journey and chapter continuity audit](./opening-journey-continuity.md) — source-grounded review of the four opening chapters, six study-map nodes, symbolic vs physical geography, and future atlas invariants.
- [Central cities and civic life](./central-cities-and-civic-life.md) — evidence-led design for the Royal Capital, Lumina, the Shadow City, institutional boundaries, everyday work, and character routines.
- [Ren and Shadow City continuity audit](./ren-shadow-city-continuity-audit.md) — source-level audit of Ren's profile and three episodes, unsupported links, and regional-network validation rules.
- [Regional network proposal v0.2](./regional-network-v0.2.md) — a provisional spatial model connecting existing anchors through watersheds, roads, ports, passes, and travel constraints.
- [Physical systems and settlement viability](./physical-systems-and-settlement-viability.md) — climate, watershed alternatives, food systems, route reliability, capital-site criteria, and Shadow City placement constraints.
- [Regional histories and institutional formation](./regional-histories-and-institutional-formation.md) — asynchronous regional development, material causes of institutions, trade networks, evidence, and character-level consequences.
- [Historical artifacts and diegetic evidence](./historical-artifacts-and-diegetic-evidence.md) — artifact schema, four provisional sample records, provenance, player discovery loop, and mobile journal principles.
- [Map design specification](./map-design-spec.md) — separates study progression, world atlas, regional travel, and character memory maps.
- [Independent NPC and community life](./npc-and-community-design.md) — off-screen lives, community networks, schedules, relationship dimensions, and character AI boundaries.
- [Canon and data model](./canon-schema.md) — lore status, stable IDs, proposed entry schema, character knowledge filtering, and continuity validation.

## Design principles

1. **Interdependence:** geography shapes resources and routes; routes shape settlements; settlements shape institutions; institutions shape lives; people can in turn change history.
2. **Independent existence:** places and characters continue to exist when the player is absent.
3. **Regional specificity:** climate, language, food, work, law, architecture, education, and customs vary within and between states.
4. **Plural history:** several civilizations and historical processes exist. No single lost super-civilization or catastrophe explains everything.
5. **Bounded extraordinary systems:** magic, star-reading, relics, and dragons have limits, costs, and disagreements around their use.
6. **Continuity before novelty:** existing IDs, character traits, stories, saves, and assets are protected. New lore may clarify them but must not silently overwrite them.
7. **Reveal versus existence:** an unvisited region can be fully part of the world even if the game has not implemented it yet.
8. **No premature canon:** proper nouns and proposals in these documents remain PROVISIONAL until reviewed.

## How to develop the setting

Work in loops, not a rigid waterfall:

1. Add or revise one geographic, social, historical, or character fact.
2. Trace its consequences across at least two other domains.
3. Check physical, economic, political, and character continuity.
4. Record unresolved choices explicitly.
5. Review with the project owner.
6. Promote only approved facts to CANON.

A useful setting unit should answer not only “what is this?” but also “why is it here?”, “who depends on it?”, “who benefits?”, “who disagrees?”, and “what changes because it exists?”

## Naming and status conventions

- Existing game names are preserved as existing content, but their wider relationships may remain unresolved.
- Newly proposed names are provisional.
- IDs are stable, lowercase, machine-friendly, and independent of display names.
- Never reuse a retired ID for a different entity.
- Character IDs and story IDs in the running game are not to be renamed as part of worldbuilding.

## Current implementation boundary

This PR adds design documentation only. It does not alter runtime behavior, character dialogue, save data, chapter progression, art assets, or the existing `index.html`. The documents are a foundation for later structured data and implementation after review.
