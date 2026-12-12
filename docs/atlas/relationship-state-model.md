# Character Relationship State Model

Status: PROVISIONAL system design. Existing profile links are preserved; no new canon relationships or numerical bond values are introduced.

## 1. Why one affection score is insufficient
A relationship is a set of independent dimensions. Respect can coexist with disagreement. Familiarity does not guarantee trust. Care does not erase boundaries. Professional reliance does not imply friendship.

## 2. Dimensions
Use only dimensions supported by the authored relationship:
- familiarity: how much shared experience the pair has;
- trust: confidence in the other's reliability or honesty;
- respect: recognition of judgment, skill, or values;
- professional_reliance: ability to coordinate a defined responsibility;
- care: willingness to consider the other's wellbeing;
- disagreement: unresolved difference in interpretation or priorities;
- obligation: a specific responsibility accepted by one or both;
- shared_history: recorded events both plausibly remember;
- unresolved_tension: a known issue not yet settled.

Do not use romance, family, debt, rivalry, hostility, or reconciliation as inferred defaults. Add such labels only when a source explicitly supports them.

## 3. State record
A future runtime event may append a relationship observation:
- stable relationship ID;
- source event ID;
- participants;
- dimension affected;
- direction (A-to-B, B-to-A, or mutual);
- small authored change or qualitative note;
- evidence/provenance;
- certainty;
- visibility (private, shared, public);
- timestamp in fictional world state, if a reliable world clock exists.

Do not overwrite prior history. A later event may revise the current interpretation while preserving the earlier observation.

## 4. Determinism and boundaries
- Same saved world state produces the same relationship summary.
- Refreshing a screen never rerolls relationship state.
- Ambient scenes do not silently increment a bond.
- Missed scenes never decrease trust, care, or access.
- A character only knows interactions they witnessed or were told about.
- Private conversations do not become public gossip without an authored transmission event.
- The player cannot inspect hidden private relationship variables as if they were omniscient facts.

## 5. Relationship scene contract
Each scene specifies:
1. supported existing relationship link;
2. current context and what each person knows;
3. a small situation that exists independently of the player;
4. at least two plausible interpretations or responses;
5. optional player verbs (observe, ask, compare, help, leave);
6. a safe off-screen fallback;
7. explicit dimensions that may change, defaulting to none;
8. what remains unresolved.

Avoid forced reconciliation, one correct dialogue choice, and emotional manipulation.

## 6. Existing link handling
The current twelve profile links are registered in data/characters/life-dossiers.provisional.json as ESTABLISHED_PROFILE_LINK. This registry is not exhaustive. It must not be used to infer that unlisted characters have no relationship, nor may it create additional ties.

## 7. Test requirements
- Respect and disagreement can coexist.
- A one-way observation does not become mutual knowledge.
- Private information is not exposed to unrelated characters.
- Replaying a scene does not duplicate state changes.
- Existing saves without relationship observations load with neutral/unknown state, not fabricated history.
- Import rejects unknown participant IDs or malformed relationship IDs.
- No numerical bond change occurs unless an authored event explicitly requests one and is approved.
