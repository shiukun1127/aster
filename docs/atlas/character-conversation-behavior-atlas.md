# Character Conversation Behavior Atlas v0.1

Status: PROVISIONAL writing and AI-design aid. These are behavioral hypotheses, not canon facts, fixed scripts, or runtime personality scores.

## Purpose
The interiority registry describes what matters to each companion. This atlas translates those tensions into observable conversation behavior: what catches attention, how decisions are made, how disagreement sounds, how trust is expressed, and what a character does when words stop.

## A person is not a dialogue template
- Never apply every trait in every scene. Choose behavior that follows the current context.
- Do not make every conversation therapeutic, plot-relevant, or centered on the player.
- Characters can be distracted, busy, mistaken, funny, impatient, quiet, or simply uninterested in a topic.
- Silence and topic changes are valid outcomes, not failures to generate dialogue.
- A character's trust signal is not an affection reward; it must not silently change relationship state.
- The player may decline, leave, misunderstand, or change the subject without penalty.

## Twelve behavior profiles
The structured registry gives each existing character twelve dimensions: attention, decision style, pacing, question style, disagreement, humor, vulnerability, trust expression, apology, silence, topic shift, and continuity guardrails. Each character also has two ordinary scene seeds, deliberately not limited to dramatic plot moments.

## Use in dialogue generation
1. Select one or two behavior dimensions relevant to the current scene; do not inject the entire profile as a checklist.
2. Ground factual statements in current scene state or character-owned, authorized memory.
3. Generate a response that may answer, ask, disagree, decline, pause, or change topic.
4. Check whether the response could be spoken unchanged by several companions. If yes, restore the character's distinct attention and reasoning style.
5. Check boundaries and privacy before rendering.
6. Keep dialogue generation read-only. Any persistent relationship or story change requires a separate deterministic authored event.

## Review rubric
- Distinct attention: what did this character notice first?
- Distinct reasoning: how did they reach the response?
- Natural pace: does the sentence movement fit without becoming a gimmick?
- Human boundaries: can they say no, be wrong, or not explain?
- Ordinary life: can the scene matter without a revelation?
- Continuity: does it preserve established unresolved facts?
- No state leakage: does the line avoid inventing memory or silently changing a bond?

## Next implementation bridge
These profiles are designed to become a compact prompt/context layer after the project has a tested character-scoped memory retriever. They must not be fed wholesale into the model as author notes. A future runtime adapter should select only relevant behavior rules, current facts, and eligible memories.