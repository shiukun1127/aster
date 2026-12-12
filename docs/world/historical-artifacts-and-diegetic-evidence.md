# Historical Artifacts and Diegetic Evidence Design

> Status: PROVISIONAL prototype specification. All sample records are illustrative drafts, not canon or existing game assets.
> Purpose: make history discoverable through ordinary objects and records that players can inspect, compare, and question.

## 1. Design goal

History should not arrive only as exposition. Players should encounter traces created for ordinary purposes: repair accounts, cargo tallies, winter shelter registers, workshop inspection marks, letters, songs, and copied maps.

A useful artifact:
1. has a believable original purpose unrelated to the player's quest;
2. reveals a limited fact about people, work, places, or institutions;
3. leaves something unresolved that can be compared with another source.

Not every scrap is a prophecy, secret code, or clue to one central mystery. Most records should be mundane. Their accumulation makes the world feel inhabited.

## 2. Artifact record schema

A future structured entry should include:

| Field | Purpose |
|---|---|
| id | Stable identifier, such as artifact_bridge_repair_register_01 |
| status | PROVISIONAL, CANON, MYSTERY, BRANCH, or RETIRED |
| artifact_type | Ledger, inscription, letter, map, song sheet, regulation, tool mark, testimony |
| creator | Person, office, workshop, or community that produced it |
| audience | Who was expected to read or use it |
| purpose | Original practical reason for creation |
| origin | Known place of creation, or unknown |
| date_range | Exact date only if supported; otherwise relative or unknown |
| material | Paper, stone, wood, metal, cloth, and so on |
| condition | What survives; damage, copying, alteration, missing sections |
| content | Transcription or summary, distinguishing original from editorial additions |
| claims | Specific claims the artifact supports |
| limits | What it cannot establish |
| provenance | Incentives, audience, chain of custody, copy history |
| related_ids | Related artifacts, places, characters, events, institutions |
| discovery | Where and how the player encounters it |
| knowledge_rules | Who can interpret it and what expertise is needed |
| continuity_refs | Existing source facts it must preserve |

The artifact and the player's interpretation are separate data. A translation can be disputed without changing the original object. A character's interpretation can be mistaken and later revised.

## 3. Prototype A — bridge repair and winter provisions

**Proposed ID:** artifact_bridge_repair_register_01  
**Type:** administrative inscription or copied repair register  
**Status:** PROVISIONAL prototype  
**Design anchor:** Itsuki's existing episode about an inscription recording increased winter rations for bridge repair workers.

**Illustrative content fragment — newly drafted, not a quotation from the existing episode:**

> Repair crew: stonecutters, carriers, rope handlers, cooks.  
> Additional winter ration authorized for workers assigned beyond the ordinary market week.  
> Two loads of dressed stone received; one load delayed by high water.  
> Final inspection entered separately.

**May establish if approved**
- Bridge repair involved several kinds of labor, not only officials or soldiers.
- Winter provisions were a logistical requirement.
- Water conditions could delay materials.
- Inspection was distinct from the labor itself.

**Cannot establish**
- The bridge's exact location, date, ruler, or polity.
- That the bridge belonged to the Royal Capital.
- Whether workers were paid, conscripted, or otherwise engaged.
- That this is the same inscription Itsuki reads; that identity requires review.

**Possible interaction:** compare the original, a later transcription, and a local family account. Differences may reveal copying errors or different definitions of a work day, not an automatic conspiracy.

## 4. Prototype B — Lumina harbor cargo tally

**Proposed ID:** artifact_lumina_harbor_tally_01  
**Type:** dockside cargo tally  
**Status:** PROVISIONAL prototype  
**Design anchor:** Haru's existing episodes establish Lumina as a working port with cargo handlers and sailors.

**Illustrative content fragment — newly drafted:**

> Received before the second bell: dried fish, lamp oil, repair timber.  
> Grain sacks held pending inspection of torn seals.  
> Two crew members reassigned to unload the storm-delayed vessel.  
> Departure postponed; harbor pilot notified.

**May establish if approved**
- Port work depends on inspection, labor scheduling, and weather.
- Delays affect workers and departure plans.
- Harbor records may be created by different offices or crews.

**Cannot establish**
- Lumina's total trade volume, political independence, or rank among ports.
- A permanent trade route to the volcanic island.
- The origin of every listed good.
- That every resident shares one musical or cultural tradition.

**Possible interaction:** Haru recognizes a departure notation used in an old song sheet. He can explain the work context, but cannot magically know the ship's entire history.

## 5. Prototype C — northern winter route register

**Proposed ID:** artifact_winter_route_register_01  
**Type:** route and shelter maintenance register  
**Status:** PROVISIONAL prototype  
**Design anchor:** Noel's existing episodes establish a northern frontier, snowy roads, shelters, maps, guides, and postal teams.

**Illustrative content fragment — newly drafted:**

> Upper shelter: roof inspected; west wall requires patching.  
> Marker at the fork no longer visible after drift.  
> Message pouch transferred to the lower valley team.  
> Route status: passable with local guide; not recommended for loaded carts.

**May establish if approved**
- Route status is conditional, not simply open or closed.
- Shelter maintenance and message relay require shared labor.
- Local guidance may be more current than a general map.

**Cannot establish**
- The exact route Noel's grandmother used.
- A safe year-round path to the southern coast.
- That every village follows the same route rules.
- That missing entries imply a disappearance or attack.

**Possible interaction:** Noel compares the register with her grandmother's map. A discrepancy can come from seasonal conditions, changed markers, or local naming. Not every mismatch is a mystery.

## 6. Prototype D — Gearwheel Alley workshop inspection mark

**Proposed ID:** artifact_workshop_inspection_mark_01  
**Type:** tool or workshop safety standard  
**Status:** PROVISIONAL prototype  
**Design anchor:** Theo's episodes establish a master's workshop, experimental notebooks, and a device that recorded an unknown reaction.

**Illustrative content fragment — newly drafted:**

> Pressure vessel: seal checked.  
> Heat trial: witnessed by second craftsperson.  
> Result not accepted as repeatable.  
> Return to bench inspection before next use.

**May establish if approved**
- Some workshops distinguish an observed result from a repeatable result.
- Safety checks can be social procedures, not only personal caution.
- A master/apprentice workshop can have standards and records.

**Cannot establish**
- The unknown mineral's properties.
- That all workshops follow one guild standard.
- That Theo's device was dangerous or that the master concealed information.
- Any connection between the unknown mineral and Crystal Palace materials.

**Possible interaction:** Theo recognizes the inspection convention and explains what it checks. He cannot infer the device's unknown reaction from a generic mark.

## 7. Player discovery and interpretation loop

1. **Encounter:** find or receive the artifact in a believable place.
2. **Observe:** inspect material, handwriting, damage, seals, corrections, and copying marks.
3. **Transcribe:** preserve visible text separately from normalized text.
4. **Attribute:** record who likely created it, for whom, and why.
5. **Compare:** connect it to another source without assuming agreement.
6. **Interpret:** present bounded readings with confidence and limitations.
7. **Revise:** allow later evidence to change an interpretation while retaining the discovery history.

The journal should distinguish direct observation, translation, character commentary, hypothesis, confirmed fact, and unresolved contradiction.

## 8. UI and gameplay principles

- Keep artifacts readable on a phone; use a zoomable image or accessible text transcription.
- Never put essential story information only inside an image.
- Damaged or original-language text should add meaningful play, not become an accessibility barrier.
- Do not require obscure handwriting puzzles to continue the main story.
- Optional evidence can deepen understanding without blocking progression.
- Rewards should favor knowledge, relationships, local access, and story context rather than arbitrary stat inflation.
- Avoid a universal lore-completion percentage; some histories should remain disputed.
- If a character interprets an artifact, show why their background qualifies them and where their expertise ends.

## 9. Continuity checks

Before an artifact becomes canon:
- [ ] Its origin and creator fit the settlement and institution.
- [ ] Its material and preservation conditions make sense.
- [ ] It supports only claims its contents can reasonably support.
- [ ] It does not silently identify two previously distinct artifacts.
- [ ] It does not resolve a deliberate mystery without approval.
- [ ] It does not reveal facts to a character who could not know them.
- [ ] It includes uncertainty or provenance limits.
- [ ] Its discovery fits route, chronology, and character schedule.
- [ ] It remains optional unless clearly signposted as required.
- [ ] It does not alter existing save IDs or seen-story flags.

## 10. Production order

1. Approve the artifact schema and status conventions.
2. Choose one artifact already anchored by existing story text: Itsuki's bridge inscription is the safest first candidate.
3. Draft its transcription and provenance as a reconstruction, not a newly discovered canon fact.
4. Review against the exact existing episode wording.
5. Add one contrasting source from a different producer or institution.
6. Test the player journal on a phone-sized viewport.
7. Only then create runtime content entries and connect them to a story or location.

**Central rule:** an artifact is a witness with a point of view, not an omniscient explanation of the world.
