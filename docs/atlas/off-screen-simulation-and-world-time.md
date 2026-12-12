# Off-Screen Simulation & World-Time Contract

Status: PROVISIONAL architecture. This is a future implementation contract, not a runtime clock.

## Goals
- Characters and communities continue to have lives when the player is elsewhere.
- The world remains coherent without minute-by-minute simulation.
- Returning after a long absence never causes punishment, missed essential content, or relationship decay.
- Reopening a screen never advances the world.
- The same saved state and same player action produce the same world result.

## Time model
Use fictional world-time only after an approved calendar exists. Until then, use ordered narrative beats rather than dates or hours. Broad periods (morning/day/evening/night) may be added only with a stable clock. Calendar dates require explicit design and save migration.
Do not use device wall-clock time as a hidden simulation driver. Do not run timers while the app is closed. Do not create offline catch-up penalties.

## Deterministic update contract
An approved player action may append one world event. A pure reducer derives next state from previous state and event. Rendering is read-only.
1. Validate event ID and preconditions.
2. Confirm source, actor knowledge, and affected entities.
3. Apply one deterministic state transition.
4. Append an immutable event record.
5. Recompute derived views from event history.
6. Render without further mutation.
Duplicate event IDs are ignored or rejected; they never apply twice.

## Off-screen life
Represent off-screen progress as bounded narrative outcomes, not simulated travel coordinates or exact schedules. A character may continue practicing, reviewing a record, sharing a duty, or postponing a task. State what is known and what remains uncertain.
Use deterministic selection based on saved state and authored conditions. Never reroll on each visit or refresh.

## Availability and absence
- An unavailable character may be working, resting, travelling, or occupied only when context is authored or safely generic.
- Provide a fallback: a note, another resident, an empty location, or a later opportunity.
- No bond loss, resource loss, quest failure, or essential reward is caused by absence.
- Never imply harm or neglect solely because a scene was missed.
- Do not duplicate one character in incompatible places in the same state.

## Scope, privacy, and saves
Every event declares personal, relationship, community, institutional, or regional scope. A regional event cannot be inferred from one person's private observation. A private relationship event cannot silently become public.
Persist stable IDs, schema version, source, scope, participants, and resulting state references. Derived summaries may be rebuilt. Old saves initialize with empty event history and neutral/unknown state, not invented past activity.

## Mobile performance
Keep the first version event-driven and small. No continuous background process, large world tick, pathfinding simulation, or per-NPC timer. Load only the current region and relevant event summaries; retain full provenance in a journal view.

## Acceptance tests
- Screen refresh is pure and does not advance world state.
- Duplicate event delivery does not duplicate effects.
- Same state plus same event yields same result.
- Missing several days or weeks creates no penalty.
- Character location conflicts are rejected.
- Private events stay private unless a disclosure event is authored.
- Off-screen actions cannot exceed established knowledge or capability.
- Old saves load without fabricated history; export/import preserves event IDs and schema version.