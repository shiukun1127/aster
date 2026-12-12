# Resident Dialogue & Knowledge-Boundary Contract

Status: PROVISIONAL AI/dialogue architecture. No runtime character model or live AI integration is introduced by this document.

## 1. Core rule
A resident may speak only from their own accessible knowledge, experience, beliefs, and authorized disclosures. The global lore registry is not a character's memory. Dialogue generation must never make a resident omniscient.

## 2. Knowledge record
Each candidate knowledge item records: stable ID, subject, source, evidence class, when/how it was acquired (only if known), confidence, scope, privacy, expiry/review condition, and whether the resident may disclose it.
Evidence classes: direct observation, personal experience, authorized message, public record, second-hand report, inference, rumor, unknown.

## 3. Retrieval contract
Before dialogue generation:
1. Resolve the speaking resident and current scene context.
2. Retrieve only knowledge items whose owner, audience, and disclosure permissions include that resident and scene.
3. Filter out private messages, protected household matters, sealed correspondence, and unrelated companion memories.
4. Preserve evidence class and uncertainty in the prompt/context.
5. Provide only the minimum relevant facts, not the full world database.
6. If no eligible knowledge exists, allow the resident to say they do not know, ask, or change the subject.

## 4. Expression contract
- A resident may be mistaken, uncertain, biased, forgetful, or uninterested.
- A resident must not state a rumor as verified fact.
- A second-hand report remains attributed as second-hand.
- A character's interpretation is distinct from the source record.
- Do not invent dates, names, routes, family ties, motives, or private events.
- Dialogue tone may reflect approved personality traits, but personality does not grant new factual knowledge.

## 5. State mutation
Dialogue generation is read-only. It cannot silently create a friendship, reveal a secret, deliver a message, change a goal, complete a task, or advance world time. A separate authored player action or deterministic event must perform any state change.

## 6. Privacy and consent
Private content is available only to authorized participants. A resident can decline to answer or disclose. The system must not pressure disclosure through rewards, relationship scores, or repeated prompts. Public ambient dialogue cannot reveal private message content.

## 7. Fallback and mobile UX
Use short, context-aware lines. If the model or retrieval service is unavailable, show authored fallback dialogue or a neutral response. Do not fabricate a response to conceal missing data. Avoid long exposition walls on mobile; allow optional follow-up for provenance.

## 8. Acceptance tests
- A carrier cannot reveal sealed letter contents.
- A resident cannot know a private household event without a disclosure path.
- Repeated rumor remains rumor.
- A public notice is available only to its declared audience.
- A resident may explicitly say they do not know.
- Dialogue generation alone changes no save data, relationship, inventory, quest, or world beat.
- Missing retrieval data produces a safe fallback, not invented facts.
- The same knowledge snapshot and prompt context produce no hidden world mutation.