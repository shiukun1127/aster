# Community Network & Local Life Model

Status: PROVISIONAL authoring specification. Not canon, not runtime data, and not permission to create named NPCs without approval.

## Purpose
Regional maps need relationships between people, work, services, information, and recurring needs—not just buildings. This model describes those relationships without inventing a complete economy or making every resident a quest-giver.

## Core rules
1. Define roles before names. A role may be shared, rotated, or informal.
2. No single indispensable resident. Important work has backup, delegation, or a documented limitation.
3. Show dependencies, not unsupported geography. A supply relationship does not prove a road, adjacency, or route.
4. Separate role, person, and place. One person may hold multiple roles; one role may be shared.
5. Bound local knowledge to personal experience, direct observation, and information explicitly shared.
6. Work has limits: materials, time, skill, trust, weather, and coordination matter.
7. Communities disagree. Conflicting accounts need not make one speaker dishonest.
8. The player is a participant, not the reason the community exists.
9. Missed ambient events never cause bond loss, resource loss, or irreversible failure.
10. Provisional content cannot silently become runtime canon.

## Network vocabulary
| Edge | Meaning |
|---|---|
| supplies | one role provides an input another needs |
| maintains | one role inspects or repairs an asset |
| informs | observations are passed to another role |
| coordinates | roles agree on shared work |
| teaches | practical knowledge is transferred |
| cares_for | people share responsibility for welfare |
| hosts | a role provides welcome or gathering space |
| disputes | interests or interpretations conflict |
| substitutes_for | a backup role covers an absence |

Every edge needs a stable ID, source and target roles, relationship type, context, status, provenance, and unknowns. Never infer physical travel from an information or supply edge.

## Role record
Suggested authoring fields: stable ID, region ID, label, bounded responsibilities, inputs, outputs, dependencies, backup arrangement, knowledge boundary, flexible presence, status, provenance, and unknowns. A role does not prove a named person, exact schedule, building, guild, or government office.

## Community cycle
1. A local need exists independently of the player.
2. People gather information, preserving source, age, and confidence.
3. Residents coordinate or disagree about priorities.
4. A small optional action is available: observe, ask, read, compare, or help.
5. An outcome is recorded in a visible note, object, or relationship context.
6. Community life continues; the region does not become a permanently completed quest state.

## Interaction contract
Every interaction proposal defines a stable ID, place/role context, status, entry condition, repeat policy, speaker knowledge boundary, player verb, outcome, persistence key, fallback if missed, bond impact (default none), provenance, and unresolved questions.

Avoid generic “help the town” tasks. Each interaction needs a specific local cause and proportionate outcome.

## Event classes
- ambient observation;
- work cycle;
- information conflict;
- community exchange;
- relationship context;
- return change.

Events are stateful situations, not calendar obligations. Use broad fictional time bands only if the game has a reliable world clock. Never depend on real-world device time for important content.

## Persistence and determinism
- Store stable IDs and explicit outcomes, not display strings.
- Completed one-time interactions must not retrigger after reload.
- Ambient scenes may recur but must not reroll contradictory facts.
- Background simulation must not silently alter inventory, currency, bonds, or story access.
- Player notes remain separate from shared lore.
- Missing data falls back to stable environmental text, not a fabricated NPC.
- Imports validate region, place, role, character, and event references.
- New fields are additive and preserve existing saves.

## Quality gates
Before runtime: complete source audit; review graph assumptions about geography, government, population, and trade; give every named NPC an independent motive and knowledge boundary; define backups for recurring tasks; include at least one non-player-driven cycle per region; ensure missed events are harmless; provide mobile list/bottom-sheet fallback; validate IDs and canon status; obtain explicit project-owner approval for canon promotion.

## Anti-patterns
- One NPC is mayor, merchant, doctor, historian, and quest dispatcher.
- Every building exists only to sell items or issue quests.
- All residents know the same history.
- Every local problem requires the player.
- The community loses resources because the player did not log in.
- Decorative map placement is treated as proof of adjacency.
- A role label is treated as evidence of a formal institution.

## Rollout
Author role networks for Lumina and Windwait; review every edge against source; approve design samples; prototype read-only community panels; test knowledge boundaries, persistence, and mobile use; only then consider optional interactions or named NPCs.
