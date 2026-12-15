# Opening Journey and Chapter Continuity Audit

> Status: source-grounded audit + PROVISIONAL design recommendations.  
> Runtime source inspected: `index.html` on `main` (2026-12-12).  
> Canon boundary: this document does not establish new world facts. Existing chapter text is treated as current published content; proposed links between places remain provisional.

## 1. Why this audit exists

The world bible already separates the study-progression map from a physical atlas. This document applies that rule to the opening journey itself.

The opening chapters are the player's first mental model of ASTER's world. If their language is read as literal geography, later worldbuilding can accidentally inherit a route, a settlement location, or a political connection that the current game never established. The audit therefore separates:

- **explicit story facts**: directly stated in current chapter text or map copy;
- **reasonable interpretation**: a reading that fits the text but is not confirmed;
- **design proposal**: a possible future way to connect the story to the wider world;
- **unknown**: a question that must remain open until the project owner decides.

## 2. Source-grounded current content

### 2.1 Opening story chapters

The current `STORY_CHAPTERS` array in `index.html` contains four entries:

| ID | Display title | Unlock condition | Current narrative anchor |
|---|---|---:|---|
| `prologue` | 第一章 はじまりの村 | 0 minutes | A small village absent from the map; an old village library; a legend of a bright northern star; the owl gives the traveler a blank adventure map. |
| `forest` | 第二章 知識の森 | 600 minutes / 10 hours | A forest where leaves become letters; seven paths; history tree, mathematics spring, language path; the paths seem to connect somewhere. |
| `plains` | 第三章 星明かりの平原 | 1,800 minutes / 30 hours | A broad plain under a sky of stars; stars reflect the hours accumulated by the player; a large gate is visible in the distance. |
| `summit` | 第四章 北天の山脈 | 3,600 minutes / 60 hours | A difficult mountain route; several possible paths; reading the map and listening to companions matter; a view beyond the summit is still unnamed. |

These are the current texts, not a complete account of the world's geography. The chapter IDs and unlock values are implementation identifiers and progression thresholds; they are not historical dates, travel durations, or proof of physical adjacency.

### 2.2 Current map page

The page titled 「冒険の地図」 currently contains a six-node progression track:

1. はじまりの村 — habit-building / first study record.
2. 知識の森 — seven subjects / 10 cumulative hours.
3. 星明かりの平原 — preparation for the Common Test / 30 cumulative hours.
4. 共通テストの門 — milestone tied to 2027-01-16.
5. 試練の山脈 — preparation for the Hokkaido University second-stage exam.
6. 北の星、北海道大学 — final destination tied to 2027-02-27.

The map renderer calculates these states from cumulative study hours and the two exam dates. The story chapter list is a separate four-entry structure with its own hour thresholds. The visual sequence therefore mixes:
- fictional place names;
- study milestones;
- real-world exam dates;
- a real-world university goal.

This is intentional motivational progression, but it is not a consistent geographic route.

### 2.3 Current tutorial framing

The tutorial explicitly describes ASTER as a study RPG in which accumulated study unlocks new areas and stories. It also says the owl gives the player a blank adventure map. This reinforces the map's role as a progression metaphor and discovery interface, rather than a surveyed, scale-accurate atlas.

## 3. Continuity findings

### Finding A — the opening village is not geographically located yet

**Explicit:** it is a small village not shown on the map, with an old library.

**Not established:** its country, river basin, distance from the forest, relation to the Royal Capital, road network, climate, or whether it is the player's birthplace.

**Recommendation:** keep `place_starting_village` as a stable place ID with an unresolved macro-region. The phrase “地図にも載らない” can mean omitted from the traveler's map, locally known but not surveyed, or simply a literary description. Do not automatically turn it into a globally unknown settlement.

### Finding B — the Forest's seven paths are thematic, not seven confirmed roads

**Explicit:** seven paths represent different subjects and include named metaphorical features: a history tree, mathematics spring, and language path.

**Not established:** whether the forest is one physical woodland, a magical learning space, a collection of connected groves, or a symbolic layer over ordinary geography.

**Recommendation:** preserve two compatible readings until a story scene requires a choice:
1. a real forest with unusual but bounded phenomena;
2. a story-space that makes learning visible without requiring every feature to exist as literal terrain.

If the first reading is chosen, define local ecology, caretakers, access rules, and how travelers navigate it. Do not treat the seven subject paths as seven roads connecting to seven nations.

### Finding C — the Starlit Plain's stars are tied to player progress

**Explicit:** the stars represent the player's accumulated effort, including difficult and indirect days.

**Not established:** that the plain is literally covered in luminous mineral, that the sky has a permanent supernatural phenomenon, or that the plain is visible from the forest.

**Recommendation:** treat the stars as a narrative visualization first. If a physical phenomenon is later added, it must have its own bounded explanation and must not erase the chapter's emotional meaning.

### Finding D — the distant gate has no identity

**Explicit:** a large gate is visible from the plain.

**Not established:** its name, owner, function, location, whether it is a city gate, border gate, mountain pass, ceremonial structure, or metaphor.

**Recommendation:** do not equate it with the Common Test gate in the study map. The shared word “gate” is not evidence of shared identity. Keep it as `landmark_unidentified_gate` until a later chapter or approved design decision identifies it.

### Finding E — the Northern Mountain range is a real-sounding anchor but not a surveyed route

**Explicit:** the mountain has difficult paths, more than one route, and a view beyond the summit.

**Not established:** exact height, pass names, settlements, weather windows, border status, or the route from the Starlit Plain.

**Recommendation:** connect it to the broader northern mountain arc only as a proposal. Its relation to Windwait Village and Noel's northern routes needs a dedicated scene or owner approval; the similar northern imagery is not enough by itself.

### Finding F — the four chapter unlock thresholds are game pacing

The thresholds are 0, 10, 30, and 60 accumulated study hours. They are not days elapsed, travel times, chapter dates, or in-world distances.

**Recommendation:** future story data should name this field `unlock_study_minutes` (or equivalent), never `travel_minutes` or `chronology`. A separate route system must own distance, travel mode, weather, and journey duration.

## 4. Relationship to existing character stories

The opening journey should become a gateway into the existing world, not a replacement for it.

| Opening anchor | Potential character connection | Current evidence | Safe next step |
|---|---|---|---|
| Village library | Mira / Itsuki | Mira's Royal Library and Itsuki's Royal Record Institute are distinct established institutions. | Do not make the village library a branch of either institution without evidence. It may hold local copies, oral records, or unrelated material. |
| Northern star legend | Lilia | Lilia's Starseer Tower, old chart, and missing/altered area are established in her episodes. | A shared star tradition is possible, but the village legend is not yet the same chart or the same missing region. |
| Seven paths / forest | Nagi | Nagi's forest community, hill, three river branches, and old signpost are established. | The forest could be in the same broad watershed, but this needs a route or landscape scene. |
| Mountain routes | Noel | Noel's Windwait Village and northern route knowledge are established. | The Northern Mountain may be part of her wider region, but do not assume her village is on the player's route. |
| Unidentified gate | Kael | Kael's Royal Capital gate and White Eagle Guard are established. | Similarity of the word “gate” is not identity. Require visual/textual confirmation. |

No character should be forced into the opening party simply to make the map feel connected. A place can be part of the same world without its residents appearing in the player's first chapters.

## 5. Recommended world structure for the opening

The following is a **design proposal**, not canon:

### Layer 1 — the player's learning route

This is the current progression interface:
- chapter unlocks from study minutes;
- exam milestone nodes;
- collection and reward thresholds;
- short narrative reflections on persistence.

It may use evocative place names and symbolic imagery. It should not be used as the source of truth for world coordinates or travel routes.

### Layer 2 — the physical atlas

This is the world that exists independently of study progress:
- settlements and wilderness have stable place IDs;
- rivers, ridges, coasts, passes, and roads determine physical connections;
- institutions and communities occupy places;
- travel has route-specific duration, seasonal constraints, and costs;
- undiscovered places still exist and can affect events elsewhere.

The atlas should not automatically unlock or disappear when study time changes. Discovery state belongs to the player's save; existence belongs to world data.

### Layer 3 — the story-space / symbolic layer

Some scenes may make learning, memory, or uncertainty visible through unusual imagery. These scenes can be:
- literal places with bounded extraordinary properties;
- subjective experiences;
- narrative devices.

Each scene should declare which interpretation applies before implementation. Ambiguity can remain in dialogue, but the data model must not accidentally treat a metaphor as a coordinate.

## 6. Proposed stable identifiers

These IDs are proposals only. They do not change existing runtime IDs.

| Proposed ID | Display name | Status | Notes |
|---|---|---|---|
| `place_starting_village` | はじまりの村 | PROVISIONAL | Physical location unresolved; current story says it is absent from the traveler's map. |
| `place_knowledge_forest` | 知識の森 | PROVISIONAL | Physical vs symbolic interpretation unresolved. |
| `place_starlit_plain` | 星明かりの平原 | PROVISIONAL | Player-progress symbolism is explicit; physical phenomenon unresolved. |
| `place_northern_mountains` | 北天の山脈 | PROVISIONAL | Broad northern mountain anchor; precise range and route unresolved. |
| `landmark_unidentified_gate` | 名称未定の大きな門 | PROVISIONAL | Must not be equated with the exam gate or Royal Capital gate without evidence. |

If these IDs are adopted, they should be added to the place register and canon schema before runtime use. Do not create IDs for the Common Test gate or Hokkaido University as fantasy-world locations; those are player-facing study milestones.

## 7. Narrative improvements to consider before writing new chapters

The existing chapter texts are short and emotionally clear. The next pass should add concrete lived details without turning them into exposition dumps.

For each chapter, add one scene that answers:
- Who lives or works here when the player is absent?
- What ordinary task is happening during the scene?
- What does the player notice that a local would take for granted?
- What small choice or interaction reveals the place's culture?
- What physical detail helps distinguish this place from the others?
- What remains unknown after the scene?

### Chapter-specific scene opportunities

**はじまりの村**
- Give the library a caretaker, opening hours, maintenance needs, and a reason the star legend survived.
- Show ordinary village life beyond the protagonist: a repair, delivery, market day, or local disagreement.
- Let the owl offer the map without making it an all-knowing quest-giver.

**知識の森**
- Make the seven paths legible through signs, caretakers, landmarks, or recurring visitors.
- Show that knowledge is practiced socially: teaching, debate, craft, observation, and correction.
- Establish a safe, bounded rule for the leaves becoming letters.

**星明かりの平原**
- Give the plain a real sensory identity: wind, grass, soil, sound, visibility, and weather.
- Preserve the star imagery as a reflection of the player's effort.
- Introduce the gate as a question, not an answer.

**北天の山脈**
- Show route choice as a real tradeoff: easier but longer, shorter but exposed, or locally known but seasonally closed.
- Let companions contribute different kinds of knowledge without making any one character an omniscient guide.
- End with a view that reveals scale and distance, not an immediate explanation of every mystery.

## 8. Implementation contract for a future atlas

When the physical atlas is implemented, keep these concerns separate:

1. `placeId`: stable world entity identity.
2. `routeId`: directed or bidirectional travel connection.
3. `discoveryState`: player-specific knowledge; never used to decide whether a place exists.
4. `unlockStudyMinutes`: optional progression gate for a story presentation; never used as travel time.
5. `storyChapterId`: stable narrative content identity.
6. `canonStatus`: PROVISIONAL / REVIEWED / CANON / RETIRED, with an explicit review trail.

Required invariants:
- existing `STORY_CHAPTERS` IDs remain unchanged during any future migration;
- existing `db.storyRead` entries remain readable;
- the six current progression map nodes remain available to existing saves;
- physical atlas data is additive and does not rewrite study records, XP, inventory, bonds, or character ownership;
- a missing atlas entry must not block the current study progression UI;
- the map must remain usable on a narrow mobile viewport and with reduced motion;
- all new content must have a fallback when optional art assets are absent.

## 9. Open decisions

1. Is the opening village a literal place in the same physical region as the Royal Capital, or is its location intentionally withheld?
2. Is the Knowledge Forest literal geography, a bounded magical environment, or symbolic story-space?
3. Is the Starlit Plain a physical landscape with a visual phenomenon, or an explicitly symbolic scene?
4. What is the unidentified gate, and should its identity be revealed in the next chapter or much later?
5. Is the Northern Mountain range connected to Noel's frontier routes, or merely part of the same broad northern climate zone?
6. Does the owl live in the village, travel with the protagonist, or appear as a narrative guide whose location is not fixed?
7. What is the actual purpose of the blank map: recording visited places, recording personal memories, or gradually revealing reliable routes?

## 10. Audit conclusion

The opening content already has a strong emotional progression: beginning, connecting knowledge, recognizing accumulated effort, and choosing a path through difficulty. Its main weakness is not a lack of proper nouns; it is that the current study map, chapter imagery, and physical geography can be mistaken for one another.

The safest next step is to preserve the existing progression as a player-facing learning journey, define the opening locations as provisional world entities only where the story supports them, and add concrete scenes before assigning exact geography. This lets ASTER become a coherent inhabited world without sacrificing the simplicity and encouragement of its current study loop.
