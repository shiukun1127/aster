# Lumina Regional Blueprint

Status: PROVISIONAL design blueprint. This is not approved canon and is not runtime data.
Source boundary: existing Haru profile/episodes and the world-bible place register. Do not promote sample details without review against the source stories.

## 1. Identity

Lumina is established as Haru's southern port hometown: he grew up in a small musical ensemble and performed at festivals and ship departures. Existing story/world notes also describe it as a working port with cargo handling, sailors, repair activity, a fish-market context, and public music culture.

The design target is a **small, working port town with a visible public soundscape**, not a grand international capital. Its identity comes from the overlap of maritime labor, local households, visitors, and music in shared public space.

### What is established vs not

| Topic | Current status |
|---|---|
| Southern port town named Lumina | established |
| Haru grew up in a small musical ensemble | established |
| Music at festivals and ship departures | established |
| Cargo handling and sailors | established in current world notes |
| Repair activity and fish-market context | established in current world notes |
| Exact harbor shape, quays, streets, districts | unknown |
| Mainland vs island location | unresolved |
| Political status and governing authority | unresolved |
| Trade volume, population, ship classes, routes | unknown |
| A permanent route to the dragon island | not established |
| Haru's exact home, rehearsal venue, and daily timetable | unknown |

## 2. Map scope and hierarchy

Do not draw a measured coastline or place pins at invented coordinates. The first implementation should be a **schematic settlement board** with a list equivalent.

Suggested hierarchy:
- World Atlas: Lumina as one broad southern anchor.
- Lumina settlement view: a small set of functional areas, shown as named cards until spatial relationships are approved.
- Place detail: one card per supported facility or public activity.
- Interior maps: deferred until an actual building interior exists in source material.

The first view should communicate a working harbor through labels, activity descriptions, and a few illustrated landmarks. It must not imply exact distances or that all facilities are adjacent.

## 3. Candidate place registry

All entries below are design candidates. Stable IDs are proposed IDs, not canon approvals.

| Proposed ID | Display label | Category | Evidence / design rationale | Unknowns to resolve |
|---|---|---|---|---|
| `lumina.harbor.workfront` | Harbor workfront | work / travel | Port and cargo handling are established | Quay layout, ownership, loading rules, harbor limits |
| `lumina.fish.market` | Fish market | work / social | Fish-market context exists in world notes | Market days, vendors, supply area, exact location |
| `lumina.repair.yard` | Repair yard | work | Repair activity is established | What is repaired, who works there, tools/materials |
| `lumina.public.music.space` | Public music space | social | Public music culture and performances are established | Permanent venue vs temporary gathering space |
| `lumina.departure.gathering` | Departure gathering point | social / travel | Haru performed at ship departures | Whether this is a quay, square, or informal tradition |
| `lumina.festival.ground` | Festival gathering area | social | Festival performances are established | Festival calendar, organizers, physical site |
| `lumina.resident.services` | Everyday services | civic | Necessary future settlement layer, not yet source-backed | Which services exist and who provides them |

Do not render all candidate entries as canon pins. Until reviewed, show them in a clearly labelled planning layer or keep them out of runtime.

## 4. Functional ecology

A credible port needs relationships between work systems. The following is a design checklist, not a claim that Lumina already has these exact institutions.

### Arrival and cargo
- Who records incoming goods?
- Who assigns unloading work?
- How are damaged seals, delayed cargo, and disputes handled?
- Which goods are locally produced and which arrive from elsewhere?
- How do weather and harbor conditions alter work?

### Repair and maintenance
- What can be repaired locally?
- Which materials and specialist skills must be imported?
- Who decides whether a vessel is safe to depart?
- How are workers protected from rushed repairs?

### Food and households
- How do fish, grain, vegetables, preserved foods, and imported goods reach households?
- What work continues when vessels are delayed?
- What happens to market activity in bad weather?
- Avoid assuming every resident works at the harbor.

### Music and public life
- Who organizes public performances?
- Are departure songs practical signals, farewell customs, entertainment, or several things in different contexts?
- Which songs belong to work crews, families, festivals, or visiting performers?
- Let music be a living practice with disagreement and change, not one uniform town identity.

## 5. Character life: Haru

Established: Haru's childhood involved a small musical ensemble and performances at festivals and ship departures. His profile includes anxiety about performing his own feelings.

Do not infer that he:
- owns a venue;
- is a professional harbor worker;
- performs every day;
- knows every sailor or merchant;
- has a fixed home or family structure not described in source material.

### Candidate ambient scenes (design samples only)

1. **A familiar refrain:** Haru hears a departure melody performed with a changed rhythm. He recognizes the tradition but asks who taught the new version.
2. **Work before applause:** performers wait while a delayed loading task clears a shared public area. Haru helps coordinate, showing that music shares space with ordinary labor.
3. **A quiet rehearsal:** Haru practices a phrase without performing it publicly. The scene can deepen his personal arc without requiring a bond threshold.
4. **Different audiences:** a sailor, a vendor, and a visiting performer describe the same song differently. None is the single authoritative voice.

Each scene needs a provenance/status label and should be optional, non-expiring, and independent of exact real-world device time.

## 6. Exploration loop

A first regional loop should take only a few minutes and offer multiple ways to engage:

- **Observe:** notice cargo movement, weather, repairs, or public music.
- **Read:** inspect a public notice or a sample cargo record only after that artifact is authored and approved.
- **Talk:** ask a worker, performer, or sailor about their own task; NPC knowledge is bounded.
- **Help:** assist with a small, non-dangerous community task whose outcome is visible.
- **Listen:** compare versions of a local melody and record who performed each version.
- **Return:** after a story flag, see a changed performance, repaired public fixture, or updated notice.

Do not add arbitrary treasure chests to every corner. Discovery can be a new perspective, a relationship detail, a song variation, or a useful local record.

## 7. First implementation slice

Recommended minimum vertical slice:
1. A Lumina region landing panel with a clear PROVISIONAL label for unapproved layout.
2. Searchable list of the already-established Lumina anchor and any approved subplaces.
3. A harbor activity card grounded in existing story notes.
4. One optional Haru ambient scene, after source continuity review.
5. A journal entry distinguishing observed scene, Haru's recollection, and player hypothesis.
6. Mobile list/bottom-sheet layout and a non-map fallback.

Do not introduce coordinate navigation, ship routes, travel duration, weather simulation, inventory economy, or schedule simulation in this first slice.

## 8. Approval checklist

- [ ] Recheck Haru's profile and all episodes for exact wording.
- [ ] Confirm each proposed subplace is directly supported or keep it provisional.
- [ ] Decide whether Lumina is mainland or island only after the macro-map review.
- [ ] Define who governs the harbor and how civic decisions are made.
- [ ] Establish the hinterland and supply logic before drawing routes.
- [ ] Ensure public music has multiple participants and interpretations.
- [ ] Keep Haru's private emotional arc separate from town-wide custom.
- [ ] Confirm all UI status labels and knowledge boundaries.
- [ ] Project owner approval before canon promotion.

## 9. Design principle

Lumina should feel busy even when Haru is not on screen: work continues, ships are delayed, repairs take time, performances change, and residents have their own reasons for gathering. The player is a visitor to a functioning place, not the reason the place exists.
