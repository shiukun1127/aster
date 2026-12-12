# Windwait Village Community & Workforce Blueprint

Status: PROVISIONAL design blueprint. No named NPC roster, new canon, runtime data, exact route, distance, population, or timetable is established.

Source boundary: existing Windwait regional blueprint and Noel/world-bible notes. Established context includes Noel's northern frontier home, guidance for travelers and postal teams among frontier villages, snowy roads, shelters, maps, and map-reading taught by Noel's grandmother. The role structures below are hypotheses.

## 1. Community identity
Windwait is not a village made entirely of scouts. Its identity is shared work that makes travel possible and ordinary life sustainable: route observations, message handoffs, shelter maintenance, equipment repair, food/fuel provision, teaching, care, and community hosting. Noel is part of this network; the village must function when Noel is away, resting, or pursuing a personal goal.

## 2. Proposed role clusters
These are functional roles, not approved occupations or named people.

| Role ID | Working label | Responsibilities | Knowledge boundary |
|---|---|---|---|
| windwait.role.route.observer | Route observers | Record direct observations and dates | Knows observed portions only |
| windwait.role.guide | Local guides | Explain practical choices and uncertainty | Does not know every route or future conditions |
| windwait.role.postal.carrier | Postal carriers | Carry messages and report handoffs | Knows messages handled and travelled segments |
| windwait.role.relay.coordinator | Relay coordination | Track receipt, transfer, delay | Cannot know sealed/private message contents |
| windwait.role.shelter.keeper | Shelter stewards | Inspect condition and note supplies | Knows inspected shelters only |
| windwait.role.repair.craft | Repair craftspeople | Maintain ordinary equipment and tools | Knows repair scope and limits |
| windwait.role.food.fuel | Food and fuel provision | Prepare, store, exchange, distribute essentials | Knows local stocks and suppliers |
| windwait.role.household.support | Household support | Share care, cooking, mutual aid | Personal and local knowledge |
| windwait.role.learning.mentor | Practical learning | Pass on map-reading and local skills | Teaches methods, not omniscient geography |
| windwait.role.community.host | Community hosting | Welcome visitors and coordinate shared spaces | Knows local arrangements and direct visitors |

A role may be informal, rotating, seasonal, or shared. Do not infer a formal postal authority, guild, council, or permanent office.

## 3. Information network
Windwait's distinctive infrastructure is the quality of information passed between people.

Every route report should preserve:
- who observed or reported it;
- which subject or portion it concerns, without inventing a geographic segment;
- when it was observed, if known;
- whether it is first-hand, repeated, or hearsay;
- confidence and unresolved disagreement;
- whether it has independent confirmation.

A newer report is not automatically more reliable. A first-hand observation can still be incomplete. Conflicting reports remain visible until evidence resolves them.

### Message handoff
A message has a custody state, not an assumed continuous route: prepared; accepted by carrier; handed to relay; awaiting recipient; delivered; delayed or returned. A person who handled a pouch does not thereby know its private contents. A missed handoff is a coordination issue, not automatically an emergency.

## 4. Candidate recurring cycles

### Conflicting route observations
ID: windwait.event.route-report-comparison
- Trigger: two reports describe a condition differently.
- Roles: route observers, guide, optional traveler.
- Player verbs: read, compare source/date/confidence, ask what each person personally observed.
- Outcome: preserve both reports and unresolved uncertainty.
- Persistence: journal record with source metadata.
- Fallback: residents retain uncertainty and use established local judgment; the player does not declare a route safe.
- Status: design sample based on established route-guidance context.

### Postal handoff ledger
ID: windwait.event.message-handoff-ledger
- Trigger: a routine message awaits a documented handoff.
- Roles: carrier, relay coordinator, recipient-side contact.
- Player verbs: observe, read public status, optionally sort non-private labels.
- Outcome: public status becomes received, transferred, or delayed; contents remain private.
- Persistence: event state only.
- Fallback: network continues with a delay note or authored alternate handoff.
- Status: provisional design.

### Shared shelter inspection
ID: windwait.event.shared-shelter-inspection
- Trigger: inspection is due within fictional story state, not a real-world timer.
- Roles: shelter stewards, repair craft, supply role.
- Player verbs: inspect public checklist, ask what has been checked, help record an ordinary task.
- Outcome: maintenance note shows checked / follow-up needed / unknown.
- Persistence: stable inspection state; no survival penalty.
- Fallback: residents complete or defer according to capacity; player absence cannot cause shelter failure.
- Status: provisional design.

### Map-reading method
ID: windwait.event.map-reading-method
- Trigger: optional teaching conversation or discovered annotation.
- Roles: practical mentor; Noel only where continuity supports it.
- Player verbs: compare symbols, distinguish observation from inference, record a method.
- Outcome: learn how to read uncertainty; no new location is implied.
- Persistence: journal learning note.
- Fallback: remains available later and never expires.
- Status: design sample inspired by the established fact that Noel's grandmother taught map reading; does not invent her biography or a universal standard.

## 5. Noel integration
Established: Noel grew up in Windwait, learned map reading from a grandmother, guides travelers and postal teams, and wants to see the sea while feeling responsible for the village.

Use this to show care for accurate reports, practical knowledge with limits, tension between responsibility and aspiration, and trust in delegation. Noel is not the only guide, carrier, or shelter maintainer; not permanently stationed at an office; not responsible for every service; not an authority on places never visited; and not punished for wanting to leave. No exact time band or daily schedule is established.

## 6. Local story seeds (not canon)
1. A resident corrects an old route note and explains why the earlier report was reasonable then.
2. A routine letter is delayed; the scene explores responsibility and privacy, not crisis.
3. Two shelter stewards disagree about readiness, then document different standards.
4. A younger resident learns to mark uncertain information rather than erase it.
5. Noel delegates a familiar task and spends time on a personal interest.

## 7. Semantic facility links — deliberately unplaced
- route observers/guides ↔ windwait.route.office
- carriers/relay coordination ↔ windwait.message.relay
- shelter stewards ↔ windwait.shelter.store
- practical learning ↔ windwait.map.table
- repair craft ↔ windwait.repair.corner
- food/fuel provision ↔ windwait.food.and.fuel
- community hosting/household support ↔ windwait.community.gathering

These are provisional semantic links only. They do not prove a formal office/store or spatial adjacency. Candidate place IDs remain provisional until source review.

## 8. Questions before canon approval
- Is route guidance informal or a formal service?
- Who owns, pays for, or maintains shelters?
- What food and fuel are local, and what is imported?
- How are private, official, and ordinary messages distinguished?
- Which observations are public?
- Which skills are taught by households rather than institutions?
- How does the village cope when several guides/carriers are unavailable?
- Which parts of the grandmother's teaching are explicit in source stories?

## 9. First implementation
Build a read-only “How Windwait shares knowledge” panel: role cards, provenance examples, one optional route-report comparison, and a journal preserving source/age/confidence. No route graph, survival meter, inventory economy, exact schedules, or named NPC roster. Require visible PROVISIONAL labels, mobile list fallback, privacy boundaries, and safe fallback when an event is missed.
