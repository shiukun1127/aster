# Companion Episodic Memory & Perspective Model

Status: PROVISIONAL AI architecture. This defines a future character-memory contract; it does not alter runtime saves or canon.

## Why memory must be personal
A companion should not retrieve the world as a perfect database. Memory belongs to a person: it has a source, perspective, scope, uncertainty, emotional significance, and limits. Two characters may remember the same shared event differently without either becoming an omniscient narrator.

## Memory record
Each memory record should include:
- stable memory ID and owner character ID;
- source event or approved profile anchor;
- what the character directly experienced, was told, or inferred;
- a concise first-person-neutral summary of the remembered point;
- confidence and source quality;
- perspective/interpretation, explicitly separated from event facts;
- emotional significance as a qualitative note, never a numeric mood score;
- privacy and disclosure permission;
- linked people and topics, without granting knowledge to those people;
- revision history when the character later reinterprets the memory.

## Memory classes
- episodic: a specific scene the character experienced;
- semantic: a fact learned from a reliable source;
- procedural: a skill or method practiced;
- social: what the character believes about another person, always attributed as their perspective;
- unresolved: a question or contradiction that remains open.

## Retrieval rules
1. Filter by owner, scene relevance, privacy, and disclosure permission before ranking relevance.
2. Prefer direct experience for autobiographical questions, but retain its limited scope.
3. Preserve second-hand and rumor labels; repetition never increases confidence.
4. Retrieve a small number of useful memories, not the whole archive.
5. Include the character's interpretation separately from the source event.
6. Allow uncertainty, imperfect recall, and 'I don't remember clearly.'
7. Do not make up a memory to fill a conversational gap.

## Reinterpretation without rewriting history
A later scene may change what a character thinks an earlier event meant. It must not silently alter the earlier event record. Append a new interpretation with its own source and timestamp/order marker. Preserve prior interpretations and explain what new evidence prompted revision.

## Emotional continuity without a mood meter
Do not store a global happiness, anger, or affection number to drive dialogue. Store only meaningful authored observations: what mattered, what boundary was respected or crossed, what the character chose, and what remains unresolved. A character's present mood is scene context, not a permanent personality state.

## Privacy and shared memories
A shared event may produce separate memories for each participant. One character's private interpretation is not visible to the other. A memory may be shared only through an explicit conversation, public record, or authorized event. Relationship links do not grant access.

## Save and performance
- Memory IDs are stable and append-only; corrections reference earlier records.
- No wall-clock expiry or offline memory generation.
- Summarize older memories only with provenance-preserving links to source records.
- Keep retrieval bounded and deterministic for a given save snapshot.
- Dialogue generation is read-only and cannot create, revise, or disclose memories.

## Acceptance tests
- Two witnesses can retain different interpretations of one event.
- A character does not know another character's private thoughts.
- A rumor remains rumor after repeated retelling.
- A character can admit uncertainty or imperfect recall.
- New interpretation does not overwrite the original event.
- Private memories are excluded before relevance ranking.
- Same save and context produce the same eligible memory set.

## Sample registry
`data/characters/memory-cards.provisional.json` contains six source-bounded examples. They are architecture fixtures, not new canon scenes or runtime memory.