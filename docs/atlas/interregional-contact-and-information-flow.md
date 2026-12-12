# Interregional Contact & Information Flow Model

Status: PROVISIONAL system design. It defines how regions may influence one another without asserting adjacency or confirmed routes.

## Core principle
A world feels connected when people, goods, techniques, songs, records, and misunderstandings move between communities. Model evidence of contact before geography. A letter arriving does not prove a direct road; a similar melody in two ports does not prove a particular carrier.

## Transmission channels
- Personal testimony: a traveler recounts what they directly saw; scope is limited by route, memory, and viewpoint.
- Carried message: a letter or verbal instruction moves through an explicitly authored relay. Record sender, recipient, custody, and privacy.
- Public record: a copied notice, ledger, inscription, or catalogue entry reaches a defined audience.
- Trade object: an item appears elsewhere; origin is not inferred without provenance.
- Shared practice: a song or craft appears in multiple places; similarity alone is not proof of origin.
- Institutional exchange: institutions exchange records or personnel only when a source or approved canon entry establishes the link.
- Rumor: a claim circulates with uncertain source and may mutate; it never silently becomes fact.

## Evidence packet
Every claim carries a stable ID, source or unknown origin, channel, custody chain (possibly incomplete), original claim and retellings, evidence scope, confidence, audience/privacy, chronology only if supported, canon status, and source reference.
Do not fabricate dates, distances, delivery durations, or relay routes to make a packet look complete.

## Contact states
Suggested event-driven states: created, in_transit, received, shared, questioned, superseded, lost_or_unconfirmed. Not every packet uses every state. State transitions must be deterministic.

## Geography boundary
- No route, adjacency, distance, travel time, coastline, pass, or shipping lane is implied by a contact packet.
- A message may travel through an unknown intermediary; label the gap rather than inventing a path.
- A regional map may show a contact annotation without drawing a physical route.
- Travel becomes a route only after geography and traversal constraints are approved separately.
- Existing unresolved spatial relationships remain unresolved.

## Privacy and character knowledge
- A sender knows what they wrote or entrusted; a carrier knows only what their role exposes.
- A recipient knows only what they received and read.
- Private messages cannot become public ambient dialogue without an authored disclosure event.
- AI dialogue uses character-specific knowledge, not global registry contents.
- Repeated rumor does not become direct observation.

## Consequences and presentation
Contact may lead to a repair technique being discussed, a song gaining a local variation, a market revising expectations, an institution questioning a copied record, or a traveler bringing a misunderstood custom. Different communities may receive, interpret, reject, or ignore the same information.
On mobile, show a compact source badge and a collapsible provenance timeline. Keep original wording separate from interpretation.

## Acceptance tests
- No named-place route appears from a message alone.
- Second-hand reports remain second-hand after retelling.
- Private content is hidden from unauthorized characters.
- Unconfirmed messages do not silently become received.
- Regions can hold different interpretations at once.
- Reopening a state does not duplicate packets or advance delivery.
- Save import/export preserves packet IDs and provenance; old saves gain no invented contact history.