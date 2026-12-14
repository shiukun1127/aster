# Character Life Dossiers v0.1

Status: PROVISIONAL authoring package. This is a structured development aid, not canon, runtime content, or a rewrite of existing character profiles.

## What this package does
It gives all twelve existing companions a life outside the player: responsibilities, independent priorities, recurring situations, knowledge limits, and flexible rhythms. It deliberately does not create new named NPCs, relatives, exact schedules, new places, or new relationship facts.

## Authoring rule
Each dossier separates:
- **Established anchor and motivation:** summarized from current profile/story continuity.
- **Independent life pillars:** design directions that preserve the character's existing identity.
- **Ongoing loops:** repeatable situations that can evolve modestly without requiring the player.
- **Knowledge boundaries:** facts the character cannot know or conclusions that must remain unresolved.
- **Rhythm model:** broad activity patterns, not exact timetables.
- **Open questions:** evidence needed before canon or runtime promotion.

Every newly proposed element is PROVISIONAL. The existing profile relationships are separately labeled ESTABLISHED_PROFILE_LINK and must not be expanded by implication.

## Twelve-character coverage

| Character | Existing anchor | Independent life focus |
|---|---|---|
| Lilia | Starseer Tower | apprenticeship, observation, chart provenance |
| Kael | Royal Capital / White Eagle Guard | duty, accountability, shared responsibility |
| Nagi | forest settlement | path knowledge, exploration, unresolved sister story |
| Theo | Gearwheel Alley workshop | repair work, safe experiments, practical invention |
| Serena | Moon Temple | shared hospitality, care limits, sustainable rest |
| Ren | Shadow City / Black Bell Street | ordinary local life, trust, unresolved former-partner history |
| Mira | Royal Library | cataloguing, access, collaborative research |
| Haru | Lumina | communal music, port culture, original composition |
| Yuna | Crystal Palace / White Ring Guard | institutional expectations, skill, accessible training |
| Noel | Windwait Village | route knowledge, postal support, personal travel wish |
| Itsuki | Royal Record Institute | provenance, transcription, correction |
| Akari | Windview Dragon Ranch | shared care, island community, dragon autonomy |

## Design rules for life simulation
1. **No minute-by-minute simulation.** Use broad fictional time bands only after a world clock is reliable.
2. **No forced availability.** An unavailable character may be working, resting, travelling, or occupied; show an authored fallback.
3. **No penalty for absence.** Missed scenes never reduce bonds, remove resources, or close essential content.
4. **No false omniscience.** Personal knowledge is sourced from experience, conversation, public information, or approved sharing.
5. **No duplicate presence.** A character cannot appear in incompatible places in the same world state.
6. **No player-centred social graph.** Characters retain ties and goals independent of the player.
7. **No automatic relationship changes.** Every meaningful change needs a recorded cause and dimension.
8. **No canon by repetition.** A provisional idea does not become canon because it appears in multiple documents.

## Relationship-state model
Relationships are multidimensional and directional. Do not compress them into one affection score.

Recommended dimensions:
- familiarity;
- trust;
- respect;
- professional reliance;
- care;
- disagreement;
- obligation;
- shared history;
- unresolved tension.

Not every pair needs every dimension. A relationship may have high respect and low trust, or care alongside disagreement. Store only authored changes, with an event/source reference and certainty. Do not infer romance, family, debt, hostility, or reconciliation from a single interaction.

The data registry includes only the twelve existing profile relationship links, with the label ESTABLISHED_PROFILE_LINK. It is not an exhaustive social graph and does not create new links.

## Ongoing-life loop contract
Every loop has:
- stable ID;
- situation that can exist without the player;
- possible modest change;
- optional player role;
- safe off-screen continuation;
- knowledge boundary;
- status and provenance.

A loop should not require daily login, real-world device time, exact location, or a missable item. It should be possible to encounter it late and still understand what happened.

## Character AI boundary
AI dialogue may use only approved character facts, current scene state, and information explicitly learned by that character. It must not read author notes, provisional dossiers, hidden future outcomes, or the global atlas as omniscient truth. A character can say “I don't know,” disagree, or decline to discuss a private matter.

## Runtime promotion gate
Before any dossier becomes runtime-eligible:
1. Reconcile each statement against profile and every existing episode.
2. Review unresolved distinctions and knowledge boundaries.
3. Obtain project-owner approval for canon changes.
4. Assign stable runtime IDs and schema migration behavior.
5. Test old saves, import/export, deterministic scene selection, and duplicate-presence prevention.
6. Test mobile UX and ensure missed content is harmless.

## Files
- `data/characters/life-dossiers.provisional.json`: structured twelve-character life design.
- `schemas/character-life.schema.json`: schema contract.
- `scripts/validate-character-life.mjs`: dependency-free integrity checks.
