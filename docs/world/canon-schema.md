# Canon Status, IDs, and Continuity Schema

> Status: implementation specification proposal. No runtime migration is performed by this document.

## 1. Lore status

Every setting fact must have exactly one current status:

| Status | Meaning | May AI character use it? |
|---|---|---|
| `CANON` | explicitly reviewed and approved | yes, only if the character could know it |
| `PROVISIONAL` | proposed but not approved | no, unless explicitly presented as an in-world rumor or draft |
| `MYSTERY` | deliberately unknown in the world or unresolved by the author | only the character's established uncertainty, never hidden author truth |
| `BRANCH` | true only in a player-choice branch | only in the matching branch and after its condition is met |
| `RETIRED` | discarded; retained for history and migration safety | no |

A character's knowledge is a separate dimension from world truth. CANON does not mean every character knows it.

## 2. Stable ID rules

- IDs are lowercase ASCII snake_case.
- IDs are permanent once referenced by saved data or story history.
- Display names may change after review; IDs do not.
- Retired IDs remain reserved.
- Every cross-reference must resolve to an existing ID or be explicitly marked as an unresolved external reference.
- Existing runtime identifiers must be preserved.

Suggested namespaces:
- `loc_*`: locations;
- `macro_*`: macro-regions;
- `polity_*`: states, leagues, autonomous communities;
- `culture_*`: cultural or language communities;
- `org_*`: institutions and organizations;
- `char_*` or existing runtime character IDs: characters;
- `event_*`: historical or current events;
- `story_*` or existing story IDs: narrative units;
- `route_*`: travel routes;
- `artifact_*`: relics and significant objects.

## 3. Setting-entry schema

A future JSON/YAML entry should support:

```yaml
id: loc_example
name: Example Place
entry_type: location
status: PROVISIONAL
first_appearance: null
summary: A short, neutral description.
parent_id: null
related_ids: []
geography:
  terrain: []
  climate: null
  water_system_ids: []
  resource_ids: []
  seasonal_constraints: []
politics:
  authority_ids: []
  jurisdiction_notes: null
culture:
  culture_ids: []
  language_ids: []
history:
  event_ids: []
  disputed_claims: []
travel:
  connections: []
  typical_duration: null
  uncertainty: null
knowledge:
  public_facts: []
  restricted_facts: []
  rumors: []
  unknowns: []
continuity:
  source_refs: []
  conflicts: []
  open_questions: []
revision:
  created: null
  updated: null
  notes: []
```

This is a template, not a validated runtime schema. Keep prose source documents until the fields stabilize.

## 4. Character knowledge model

A future character knowledge record should separate:
- personal experience;
- learned knowledge;
- professional expertise;
- hearsay and rumor;
- mistaken belief;
- secret known to the character;
- facts the character cannot know;
- knowledge unlocked by story flags.

Never provide a character AI with:
- author-only MYSTERY truth;
- future branch outcomes;
- unrevealed character secrets;
- another character's private knowledge without a plausible disclosure path;
- internal notes or unresolved draft alternatives.

The AI should answer from the character's perspective and may say “I don't know.” It must not invent authoritative lore to fill gaps.

## 5. Continuity validation rules

A validator should eventually check:

### Referential integrity
- all referenced location, character, organization, event, route, and story IDs exist;
- no duplicate IDs;
- retired IDs are not reused;
- required parent-child links are valid.

### Geography
- a route's endpoints exist;
- river segments connect source-to-mouth without impossible jumps;
- a settlement has a valid region and water/access rationale;
- travel routes respect seasonal restrictions;
- coast and sea routes connect to navigable bodies of water.

### Chronology
- a character cannot attend two distant events at once;
- ages and life stages are plausible for dated events;
- an institution must exist before a character can join it;
- historical events precede their consequences;
- branch-exclusive events do not leak into other branches.

### Character knowledge
- dialogue only uses facts the character could know;
- secrets remain private until a disclosure event;
- regional expertise is plausible given the character's background;
- character speech and values do not silently contradict established profile facts.

### Story progression
- prerequisites reference valid flags;
- existing seen-state and save identifiers remain stable;
- story migrations preserve old completion state;
- content can be missing without crashing the game;
- fallback dialogue exists when optional lore data is unavailable.

## 6. Change control

For any lore change:
1. Identify the source fact or open question.
2. List affected entries and stories.
3. Explain the intended change and why it improves continuity.
4. Record whether it is additive, clarifying, or contradictory.
5. If contradictory, provide a migration or retcon proposal; do not silently overwrite.
6. Keep old facts in revision history when they were previously canon.
7. Obtain project-owner approval before promoting to CANON.

## 7. Implementation stages

**Stage A — documentation (this PR):** human-readable design documents, provisional IDs, explicit open questions.

**Stage B — structured source data:** introduce machine-readable files only after IDs and field requirements stabilize. Add schema validation and reference checks.

**Stage C — runtime adapters:** read lore data without changing current save formats. Existing profile and story data remain fallback sources.

**Stage D — AI context filters:** build character-specific knowledge bundles from CANON plus personal knowledge and unlocked branch state. Never send author-only notes.

**Stage E — migration:** migrate incrementally with backups and compatibility tests. No destructive migration of saves, bonds, inventory, study records, or seen-story state.

## 8. Non-goals for this PR

- no runtime feature changes;
- no new AI generation calls;
- no save schema change;
- no character ID or story ID rename;
- no automatic promotion of provisional lore;
- no claim that the proposed world map is final.
