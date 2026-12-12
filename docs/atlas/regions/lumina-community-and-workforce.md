# Lumina Community & Workforce Blueprint

Status: PROVISIONAL design blueprint. No named NPCs, new canon, runtime data, trade volume, route, or exact schedule is established.

Source boundary: existing Lumina regional blueprint and Haru/world-bible notes. Established context includes a working port, cargo handling, sailors, repair activity, fish-market context, public music, festivals, and performances associated with ship departures. All role structures below are hypotheses.

## 1. Community identity
Lumina consists of overlapping circles: vessel and cargo workers; equipment maintainers; food producers, preservers, and vendors; households not defined by port work; performers and organizers; and visitors with partial knowledge. The port is shared social and economic space, but not every resident is a sailor, merchant, or musician.

## 2. Proposed role clusters
These are functional roles, not approved jobs or named people.

| Role ID | Working label | Responsibilities | Knowledge boundary |
|---|---|---|---|
| lumina.role.cargo.coordinator | Cargo coordination | Track loading tasks and handoffs | Assigned work and reported condition only |
| lumina.role.harbor.recordkeeper | Harbor recordkeeping | Preserve arrival/departure notes and discrepancies | Records claims and sources; cannot certify unseen facts |
| lumina.role.vessel.crew | Vessel crews | Operate vessels and communicate practical needs | Own vessel and recent journeys |
| lumina.role.repair.craft | Repair craft | Assess and repair within local capability | Can explain limits, not every craft or material |
| lumina.role.fish.supply | Fish supply | Bring, sort, preserve, or exchange fish | Local supply condition |
| lumina.role.food.vendor | Food exchange | Make food available to residents and visitors | Own stock and suppliers |
| lumina.role.household.network | Household support | Share care, preparation, and mutual aid | Personal and socially situated |
| lumina.role.music.organizer | Music coordination | Arrange performers and shared-space use | Participating performers and witnessed customs |
| lumina.role.performer | Performers | Practice, adapt, and perform music | Own versions and teachers |
| lumina.role.public.space.keeper | Shared-space upkeep | Keep public gathering areas usable | Condition of the maintained space |

Do not assume a role is full-time, paid, a guild, or a permanent post. Some duties may rotate or be informal.

## 3. Functional dependency network
This is conceptual, not geographic:
- Vessel crews communicate loading, repair, and provisioning needs.
- Cargo coordination turns requests into shared tasks; recordkeeping preserves what was reported and what remains disputed.
- Repair craft depends on suitable materials and time; some work may exceed local capability.
- Food exchange connects fish supply, incoming provisions, local preparation, and household needs.
- Public music depends on performers and community coordination; shared-space upkeep makes gatherings possible.
- Festivals and departure performances can connect these circles without making music a mandatory port service.

Candidate friction points: cargo handoffs delayed by record discrepancies; repairs waiting for unavailable materials; vendors and crews having different views of supply; performers disagreeing about a familiar song; public space needed for work and gathering at once. These are not established incidents.

## 4. Candidate recurring cycles

### Cargo note reconciliation
ID: lumina.event.cargo-note-review
- Trigger: a design-sample record contains a mismatch between two reported details.
- Roles: cargo coordination, recordkeeping, vessel crew.
- Player verbs: read, compare, ask, optionally organize accounts.
- Outcome: distinguish observed facts from unverified statements.
- Persistence: one journal note; no currency or cargo reward.
- Fallback: workers use the best-supported record and leave the discrepancy open.
- Status: design sample; any actual artifact must be approved through the lore artifact registry.

### Repair assessment
ID: lumina.event.repair-assessment
- Trigger: ordinary equipment is reported as needing attention.
- Roles: repair craft, equipment owner, optional materials supplier.
- Player verbs: observe, ask what can be repaired locally, read a repair note.
- Outcome: “awaiting assessment” becomes “assessed”; completion is separate and not guaranteed.
- Fallback: work remains queued or is referred elsewhere; no timed penalty.
- Status: provisional design.

### A melody changes hands
ID: lumina.event.departure-melody-variation
- Trigger: a public performance uses a variation of a familiar departure melody.
- Roles: performers, organizer, listeners; Haru only where continuity supports it.
- Player verbs: listen, compare versions, ask who taught the variation.
- Outcome: journal records performer/source; no version is declared universally correct.
- Persistence: discovered variation ID; no bond change by default.
- Fallback: scene remains available later.
- Status: design sample requiring Haru episode audit.

### Shared-space handoff
ID: lumina.event.shared-space-handoff
- Trigger: a public area is needed for both work and a gathering.
- Roles: space keeper, workers, performers/organizer.
- Player verbs: observe or help communicate a practical handoff.
- Outcome: record how the community negotiated shared use.
- Fallback: residents resolve it without the player.
- Status: provisional design.

## 5. Haru integration
Established: Haru grew up in a small musical ensemble and performed at festivals and ship departures. His emotional expression through performance is a personal arc.

He may recognize a phrase or recall a performance context. Other performers must have their own teachers, interpretations, and motives. Haru is not automatically a harbor worker, organizer, authority, or representative of all residents. His presence requires source review and an evidence-backed place relationship; no daily timetable is established.

## 6. Local story seeds (not canon)
1. Two cargo accounts differ; the story is careful recordkeeping, not an assumed theft.
2. A craftsperson explains why rushing a repair is irresponsible.
3. Two performers remember a refrain differently.
4. A sailor describes one place while a resident questions the generalization.
5. A small performance matters to its listeners without a large crowd.

## 7. Semantic facility links — deliberately unplaced
- cargo coordination/recordkeeping ↔ lumina.harbor.workfront
- fish supply/food exchange ↔ lumina.fish.market
- repair craft ↔ lumina.repair.yard
- performers/organizer ↔ lumina.public.music.space, lumina.departure.gathering, or lumina.festival.ground

These are provisional semantic links, not spatial adjacency, ownership, or opening hours. Candidate place IDs remain provisional until source review.

## 8. Questions before canon approval
- Is recordkeeping formal or informal?
- Which repairs can be done locally?
- What food is locally produced, preserved, or imported?
- Who organizes festivals?
- Is departure music a custom, occasional performance, or both?
- Which roles are paid, household, seasonal, or voluntary?
- Which residents are not connected to the harbor?
- What source details constrain Haru's childhood and return visits?

## 9. First implementation
Start with a read-only “How Lumina works” panel: role cards, text-described dependencies (no map lines), one optional melody scene after continuity review, and a journal preserving speaker/source/certainty. No economy simulation, inventory changes, exact schedules, or NPC roster. Require visible PROVISIONAL labels, mobile list fallback, and no unsupported geography.
