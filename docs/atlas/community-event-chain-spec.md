# Community Event Chain Specification

Status: PROVISIONAL system design. No runtime implementation or canon events are added.

## Goal
Turn regional daily-life concepts into small, persistent story chains that can be entered at different points, revisited without contradiction, and resolved without requiring the player.

## 1. Event chain is not a quest checklist
A chain models a local situation with multiple perspectives and a continuing life:
- the initial condition exists independently of the player;
- different residents hold different pieces of information;
- the player can observe or participate, but is not the sole solver;
- outcomes may be partial, delayed, or unresolved;
- the community continues after the interaction.

## 2. State model
Recommended states:
- unseen: no player-facing record yet;
- available: situation can be observed or discussed;
- observed: player has seen one source or scene;
- compared: player has encountered at least two distinct perspectives;
- resolved_locally: residents have reached a documented local outcome;
- left_open: uncertainty or disagreement remains;
- archived: no further authored changes are planned, but journal evidence remains.

State transitions must be explicit and monotonic unless a deliberate later-return state is authored. Do not use random rerolls to move between contradictory states.

## 3. Evidence records
Each clue or report stores:
- stable evidence ID;
- speaker/source role;
- evidence type (direct observation, record, recollection, inference, rumor);
- subject and scope;
- in-world observation time or unknown;
- confidence label and reason;
- related evidence IDs;
- whether it is public, personal, or private;
- provenance and canon status.

A character's dialogue must not upgrade hearsay to fact. The journal should preserve who said what, not flatten all accounts into a single omniscient summary.

## 4. Branch design
Branches should change interpretation, access to an optional conversation, or the wording of the journal—not create a single morally correct route.
- Observe only: the local situation still progresses.
- Ask one person: record one perspective, not the whole truth.
- Compare accounts: unlock a more nuanced summary.
- Help with a bounded task: alter a small visible state.
- Leave: the event uses its safe off-screen fallback.

No branch should require perfect timing, a daily login, or a hidden missable item.

## 5. Off-screen resolution
When the player leaves:
- use deterministic authored fallback;
- record the source of the update;
- preserve unresolved disagreement;
- never grant or remove rare items, currency, bonds, or story-critical access;
- avoid implying that the player caused a resident's success or failure.

A later visit may show the result through a notice, repaired object, updated ledger, changed conversation, or a new point of view.

## 6. Return-state design
A return scene should answer at least one: what changed; who did the work; what remains unresolved; who disagrees; what the community learned; or what changed in a relationship without forcing a bond increase.

Avoid repeating the same exposition. If nothing materially changed, use a brief ambient line rather than a full event.

## 7. Accessibility and mobile UX
- Present event state in a compact card with one clear next action.
- Provide transcript and journal access independent of audio or animation.
- Keep touch targets comfortable and avoid precision-only map interactions.
- Support list and bottom-sheet navigation when the map is too dense.
- Never encode crucial meaning solely by color, sound, or animation.

## 8. Test matrix
1. Reload after every state transition; state remains consistent.
2. Leave at each branch; fallback is safe and deterministic.
3. Encounter sources in different orders; journal does not assert unsupported certainty.
4. Replay an ambient scene; no duplicate one-time rewards or bond changes.
5. Import a save with unknown event/evidence IDs; reject or quarantine safely.
6. Character sees only evidence within their knowledge boundary.
7. A player who never participates still sees a plausible community outcome.
8. A mobile user can complete all required actions without hover or drag precision.

## 9. Canon and implementation gate
Keep authored examples as design_sample or provisional. Runtime eligibility requires source review, stable IDs, approved state transitions, save compatibility tests, content review, and explicit project-owner approval.
