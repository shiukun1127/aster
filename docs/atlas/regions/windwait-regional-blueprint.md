# Windwait Village Regional Blueprint

Status: PROVISIONAL design blueprint. This is not approved canon and is not runtime data.
Source boundary: Noel's existing profile/episodes and the world-bible place register. Do not promote sample details without review against source stories.

## 1. Identity

Windwait Village is established as Noel's northern frontier home. Existing material connects Noel with guiding travelers and postal teams among frontier villages; snowy roads, shelters, route markers, maps, and practical local guidance are part of the setting.

The design target is **a connected frontier community whose most important infrastructure is reliability and shared knowledge**. It should not be a lonely snow outpost where every resident is a scout.

## 2. What is established vs unknown

| Topic | Current status |
|---|---|
| Windwait Village is in the northern frontier | established |
| Noel grew up here | established |
| Noel guides travelers and postal teams among frontier villages | established |
| Grandmother taught Noel map reading | established |
| Snowy roads, shelters, maps and guide/postal network | established in existing world notes |
| Exact neighboring villages and distances | unknown |
| Village plan, street names, population | unknown |
| Postal authority, funding, and relay rules | unknown |
| Food production, fuel, livestock, imports | unknown |
| Shelter ownership and maintenance system | unknown |
| Noel's precise home and daily schedule | unknown |
| Southern sea route or Noel's arrival at the coast | not established |

Noel's map having a blank southern edge is a statement about Noel's experience, not proof that the world south of the village is uncharted.

## 3. Map scope and hierarchy

Start with a **settlement service map**, not a wilderness expedition map. A village that supports route guidance and postal teams needs places where people prepare, exchange information, maintain equipment, and rest.

Use a schematic, non-scaled board and list. Do not show a measured mountain skyline, exact river, road geometry, or distances until the regional geography is approved.

Suggested layers:
- village services;
- route and shelter information;
- community work;
- seasonal notices (only after seasons and calendar rules are defined);
- story/character scenes.

## 4. Candidate place registry

All entries are proposed design candidates. Stable IDs are proposed IDs, not canon approvals.

| Proposed ID | Display label | Category | Evidence / design rationale | Unknowns to resolve |
|---|---|---|---|---|
| `windwait.route.office` | Route information point | civic / travel | Noel guides travelers and postal teams | Formal office or informal gathering? Who maintains records? |
| `windwait.message.relay` | Message relay point | travel / civic | Postal teams are established | Who receives, sorts, and transfers messages? |
| `windwait.shelter.store` | Shelter supplies | travel / work | Winter shelters and route maintenance are established | Is this a shared store, separate shelter stock, or both? |
| `windwait.map.table` | Map and route table | learning / travel | Noel's map knowledge and family teaching | Is there a public map, family map, or both? |
| `windwait.repair.corner` | Equipment repair | work | Route infrastructure implies maintenance needs; exact facility not established | Which tools, craftspeople, and materials are available? |
| `windwait.community.gathering` | Community gathering place | social | Needed to show ordinary life beyond guiding; not source-confirmed | What form does it take, who uses it, and when? |
| `windwait.food.and.fuel` | Food and fuel stores | work | Necessary settlement viability question, not established details | Local production, imports, storage and distribution? |

Do not render these as established pins until the source audit and canon review are complete.

## 5. Frontier support network

Windwait should be understood through the people who make routes usable, not only through a map.

### Route information
- Who updates route conditions?
- How do travelers distinguish recent reports from old advice?
- Can local guides disagree about the best route?
- How are uncertain reports marked rather than presented as fact?

### Postal relay
- Which messages are urgent, routine, private, or official?
- Who is responsible when a message is delayed?
- How do teams hand off a pouch without requiring one person to travel the entire distance?
- What happens when a relay point is unreachable?

### Shelter maintenance
- Who inspects shelters and records their condition?
- How are supplies counted and replenished?
- What local knowledge helps identify when a route is unsuitable?
- Which costs are shared by the village, travelers, or an outside authority?

### Everyday economy
- What do residents produce locally?
- Which goods must be brought from other settlements?
- How do craftspeople, cooks, carriers, teachers, and families contribute?
- What work continues during periods when travel is quiet?

These are authoring questions, not claims that a formal guild or central authority exists.

## 6. Character life: Noel

Established: Noel grew up in Windwait Village, was taught map reading by a grandmother, and guides travelers and postal teams. Noel longs to see the sea while feeling responsible for the village.

Do not infer that Noel:
- is the sole person capable of guiding travelers;
- personally maintains every shelter;
- is always at a route office;
- has never left the village;
- knows every southern route;
- has a fixed family household beyond what the source says.

### Candidate ambient scenes (design samples only)

1. **Two route reports:** two travelers give different reports about the same path. Noel records both with their dates and confidence rather than choosing one without evidence.
2. **A map lesson remembered:** a map annotation recalls a method taught by Noel's grandmother. The scene is about learning to read uncertainty, not revealing the grandmother's full biography.
3. **A delayed message:** a relay pouch arrives later than expected. The village responds through ordinary coordination, not a sudden crisis.
4. **A shared shelter task:** several residents check supplies and update a maintenance note. Noel contributes, but the village does not depend on Noel alone.
5. **The southern margin:** Noel studies the blank edge of a personal map and talks about wanting to see the sea. This remains a personal aspiration, not a claim that the southern coast is unknown.

Each scene should be optional, non-expiring, and not tied to a real-world minute or daily streak.

## 7. Exploration loop

A first village loop should teach the player how local knowledge works:

- **Observe:** see a route board, shelter note, or changing weather only if that scene is authored.
- **Compare:** read two reports with different dates or sources.
- **Talk:** ask a guide, postal worker, craftsperson, or resident about their own responsibilities.
- **Help:** assist with sorting messages, checking a public notice, or preparing ordinary supplies.
- **Learn:** examine a map annotation and identify what is known, inferred, or still uncertain.
- **Return:** revisit after a story flag to see an updated report or completed maintenance task.

No survival meter, cold damage loop, mandatory supply grind, or timed punishment should be introduced.

## 8. First implementation slice

Recommended minimum vertical slice:
1. A Windwait region landing panel with unapproved layout clearly marked PROVISIONAL.
2. Searchable list anchored by the established Windwait Village entry.
3. A route-guidance and postal-network overview grounded in Noel's existing material.
4. One optional ambient scene about conflicting route reports, after continuity review.
5. A journal entry preserving source, date, and confidence for each report.
6. Mobile list/bottom-sheet layout and a non-map fallback.

Do not add coordinate navigation, exact distances, weather simulation, survival mechanics, a route graph, or minute-level schedules in this first slice.

## 9. Approval checklist

- [ ] Recheck Noel's profile and all episodes for exact wording.
- [ ] Distinguish the grandmother's teaching from later village institutions.
- [ ] Decide whether route guidance is a formal office, shared duty, or informal network.
- [ ] Establish neighboring settlement links only with explicit evidence.
- [ ] Define local food, fuel, and supply systems before adding a market or store.
- [ ] Confirm that shelter maintenance is shared and sustainable.
- [ ] Keep Noel's desire to see the sea distinct from global cartographic knowledge.
- [ ] Confirm all UI status labels and knowledge boundaries.
- [ ] Project owner approval before canon promotion.

## 10. Design principle

Windwait should feel like a place where people maintain the conditions that let others travel: messages move, reports are compared, shelters are checked, equipment is repaired, and local expertise is shared. Noel is part of that network, not the entire network.
