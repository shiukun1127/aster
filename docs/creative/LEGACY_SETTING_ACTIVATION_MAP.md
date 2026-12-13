# ASTER Legacy Setting Activation Map

> Status: audit and implementation proposal only. This document does not change runtime behavior or canon.
> Sources audited: `index.html` on `main` (2026-12-13), `docs/characters/README.md`, `docs/characters/episode-inventory.md`, Issues #30, #32, #33, #47, #52, #53, #77, #88, #90.
> Rule: reuse existing authored character data and all 36 existing episodes before inventing new lore. Any new place, event, relationship state, or scene remains PROPOSAL until approved against #53 and the relevant character source.

## 1. Executive finding: the material is not missing; it is disconnected

The current `main/index.html` already contains:
- 12 `PARTY` records and 12 detailed `COMPANION_PROFILES`.
- 36 authored `COMPANION_EPISODES` (three per character).
- Existing relationship descriptions inside each profile.
- Character bond calculations derived from study records.
- Bond-level dialogue data, companion talk counters, home dialogue, and three-person party presentation.
- A story archive UI and a separate `storyRead` list for the main chapter system.

The current implementation also has important limitations:
- `openCompanionStory()` advances `companionEpisodeIndex[id]` cyclically. It does not record a durable per-episode read/completion state, branch choice, or story effect.
- `storyRead` tracks main `STORY_CHAPTERS`; it is not proof that companion episodes have been read.
- `homeDialogueLines()` has a small number of hard-coded party-pair combinations, then falls back to generic study encouragement. It is not a schedule-aware daily-life simulation.
- The profile `relationships` values are prose, not a structured bidirectional relation graph.
- There is no `COMPANION_SCHEDULES` registry in the audited main source.
- The current `COMPANION_EPISODES` are linear scenes with text; they are not yet connected to location discovery, map state, home changes, or an event-effect system.
- Main's current character-art renderer uses the local Lilia asset and generic portrait SVG fallback for other companions. Issue attachments and stacked asset PRs are not equivalent to runtime-integrated assets.

Therefore the highest-value work is to activate existing content, not create a parallel replacement canon.

## 2. Existing source-of-truth boundaries

| Existing material | Current source | Reuse rule |
|---|---|---|
| Character IDs, role, job, short lines, palette tokens | `PARTY` in `index.html` | Keep the existing IDs; do not rename IDs to match display names. |
| Personality, origin, belief, appearance, voice, likes, habits, relationships, growth | `COMPANION_PROFILES` | Preserve the authored prose; add source/approval metadata before normalizing it. |
| Three personal episodes per character | `COMPANION_EPISODES` | Treat all 36 as the existing authored arc. Do not rewrite their meaning based only on titles. |
| Bond minutes and level | `companionBond()` over study records | Preserve as a derived metric; do not create a second conflicting bond counter. |
| Favorite companion and party roster | `favoriteCompanion`, `partyMembers` | Keep distinct: leader/favorite is not the same as membership. |
| Bond scenes and ordinary talk rotation | `BOND_SCENES`, `companionBondScenes`, `companionTalks` | Reuse for relationship-flavored dialogue, but do not treat a displayed line as a canon-changing event. |
| Home conversation | `homeDialogueLines()`, `homeDialogueIndex` | Evolve into data-driven contextual dialogue without losing current fallbacks. |
| Main chapter read state | `storyRead` | Keep separate from companion episode progress. |
| Companion episode cursor | `companionEpisodeIndex` | Migrate carefully; cursor is not a completion ledger. |
| Home background | `homeBackground` | Keep cosmetic selection separate from actual home layout and location. |

## 3. The 36 existing episodes as the narrative backbone

The following is a compact thematic index based on the actual episode text in `COMPANION_EPISODES`. It is not a replacement for the full source text.

| Character / IDs | Existing three-part arc | Existing motifs to reuse |
|---|---|---|
| リリア `lilia-1..3` | 星図の空白 → 失敗した星読み → 帰る場所の星座 | Missing star chart, imperfect observation notes, places shared with companions, a map that includes home. |
| カイル `kael-1..3` | 白鷲の誓約 → 命令と、選ぶこと → 鎧を脱ぐ夜 | White-eagle emblem, duty versus judgement, helping travelers, rotating watch, accepting support. |
| ナギ `nagi-1..3` | 風が選んだ寄り道 → 帰らない風の便り → 帰り道を描く | Unmapped hill and old signpost, sister's wooden marker, chosen freedom, connecting forest settlement to camp. |
| テオ `theo-1..3` | 焦げたフラスコと青い光 → 工房に残した記録 → 発明に必要なもの | Blue reaction, scorched notebook, mentor's note, workshop records, useful everyday inventions. |
| セレナ `serena-1..3` | 月の聖堂の小さな灯 → 休むことを忘れた神官 → 自分の願いを祈る夜 | Small sanctuary light, herbal tea, learning to accept care, a quiet rest place with no pressure to speak. |
| レン `ren-1..3` | 雨宿りの剣士 → 言えなかった一言 → 背中を預けるということ | Rainy road clues, an old partner's name, conversation not avoided, shared night watch. |
| ミラ `mira-1..3` | 余白に残された星 → 完璧な答えのない夜 → 図書館の扉を開く | Marginal star marks, multiple hypotheses, research notebook, a shared book with blank pages for future voices. |
| ハル `haru-1..3` | 港に吹いた最初の音 → 止まってしまった旋律 → ぼく自身の歌 | Port work song, imperfect performance, personal song, a shared travel score. |
| ユナ `yuna-1..3` | 水晶の家に生まれて → ひび割れた誇り → 隣に立つということ | Crystal sword, repair rather than concealment, collaborative practice, exchanging skills rather than ranking winners. |
| ノエル `noel-1..3` | 雪原に残る足あと → 地図にない海 → 帰り道の、その先へ | Tracks in snow, compass and blank sea, map for beauty as well as safety, a chosen destination. |
| イツキ `itsuki-1..3` | 石板に残された余白 → 正しい答えの、その先 → 名もなき人々の記録 | Everyday names in old records, conflicting accounts, provenance and perspective, preserving ordinary people's voices. |
| アカリ `akari-1..3` | 星竜が降ってきた夜 → 飛べない日の約束 → 空を分け合う仲間たち | Lux's voluntary approach and pace, rest without pressure, dragon sanctuary, shared care and protection. |

### Continuity rule

The next piece of content for a character should begin from the end-state and motifs of their third episode. It must not reset the character to their first-episode emotional state. Example: post-`kael-3` content should show a knight who has learned to rotate watch and accept support, not one who still insists on carrying every burden alone.

## 4. Turn existing episodes into persistent experiences

Use the same lightweight event lifecycle across features:

1. **Trigger** — episode completed, approved location visited, time window, or explicit user action.
2. **Scene** — existing scene renderer (#30) displays the authored content.
3. **Optional choice** — only where the writer has a meaningful choice; do not add choices mechanically.
4. **Effects** — explicit, validated, idempotent state changes.
5. **Aftermath** — contextual dialogue, schedule, home decoration, map annotation, or archive unlock.
6. **Memory** — an entry that can be revisited without replaying or reapplying effects.

Recommended first integrations (all proposals pending approval):

| Existing episode evidence | Small persistent result | Systems connected |
|---|---|---|
| `lilia-3`: places shared with companions are marked on her chart | A personal "shared places" page in the archive; later approved map pins can link to it | #30, #32, #53, #88 |
| `kael-3`: watch is rotated | A one-time camp dialogue variant and an optional schedule activity showing shared watch | #30, #47, #52 |
| `nagi-1` / `nagi-3`: unmapped view and route home | A discovered-location record only after a location is approved; link it to the hand-drawn route memory | #30, #47, #88 |
| `theo-2` / `theo-3`: workshop record and useful inventions | A workshop archive card; later a home prop can reference the documented invention | #30, #33, #88 |
| `serena-3`: quiet rest place | A location concept with quiet / no-dialogue visit option; never pressure the player to interact | #30, #47, #53, #88 |
| `ren-2` / `ren-3`: conversation and shared watch | Unlock a pair scene with Kael only after validating the chronology and relation source | #30, #47, #52 |
| `mira-2` / `mira-3`: multiple interpretations and shared book | Archive entries retain competing interpretations and citations instead of forcing one answer | #30, #53, #88 |
| `haru-2` / `haru-3`: imperfect performance and personal song | A music-memory entry with a scene replay; no copyrighted song playback or invented existing track | #30, #88 |
| `yuna-2` / `yuna-3`: repaired crystal and collaborative practice | A training-ground scene with skill-sharing dialogue, not a win/loss score reward | #30, #47, #52, #88 |
| `noel-2` / `noel-3`: desired sea destination | A map note marked "wish to visit" until geography is canon-approved and the player actually discovers it | #53, #88 |
| `itsuki-1..3`: ordinary people's records and conflicting accounts | Archive supports source, author, date, perspective, and confidence; never silently overwrite one account with another | #30, #53, #88 |
| `akari-1..3`: Lux chooses when to approach, rest, and fly | Sanctuary visit and care scene that respects creature agency; no forced daily task or penalty | #30, #47, #52, #53, #88 |

## 5. Existing relationship prose should seed—not replace—the relation graph

Current profile prose already names many connections: Lilia's links to Kael / Theo / Mira; Kael's links to Lilia / Ren / Serena; Nagi's links to Lilia / Kael / Noel; Mira's link to Itsuki; Serena's links to Lilia / Kael / Theo; Haru's links to Nagi / Noel / Lilia; Akari's links to Lux / Nagi / Kael / Serena. Other links also appear in the remaining profiles. These are examples from the authored prose, not a complete or symmetric graph.

Build a relation record only after checking both characters' profile prose and the 36 episode texts. Preserve exact direction, strength, context, and chronology. If only A's profile describes A's view of B, do not infer B's reciprocal view. Episode events may show a changing relationship, but do not turn one scene into a permanent state without an explicit approved rule.

## 6. Home and schedule: turn existing dialogue into contextual life

Current home presentation already uses `partyMembers`, `favoriteCompanion`, `homeDialogueLines()`, and a small set of hard-coded pair interactions. Build on that instead of adding another party or favorite field.

Recommended contextual inputs:
- active companion roster and leader;
- current approved location / home room;
- time segment and weekday, where reliably available;
- last viewed episode and explicitly completed story flags;
- companion schedule activity, only after #47 defines schedule ownership and persistence.

Fallback behavior:
- If there is no matching pair line, use the existing safe generic line.
- If schedule data is missing, do not fabricate a schedule.
- If the current time is unavailable or inconsistent, show neutral home dialogue.
- Do not make a character appear in two places at once.
- Do not make study duration, missed days, or streak loss create guilt dialogue.

## 7. Data contract guardrails before implementation

A future event record may refer to existing IDs, but the following are design requirements, not current schema:

- stable `eventId`, `sceneId`, `locationId`, `archiveEntryId`;
- explicit canon state: CANON / BRANCH / PROPOSAL / NEEDS_REVIEW;
- source episode IDs and source profile references;
- trigger requirements separated from effects;
- effects idempotent by event/claim key;
- no effect is applied merely by opening or replaying a scene;
- archive and story replay do not mutate progress;
- unknown or missing fields are not guessed;
- existing saves remain readable; any migration requires backup, fixtures, rollback plan, and tests.

## 8. Implementation sequence

### Phase A — Reuse and correctness (no new canon)
- [ ] Add durable per-episode progress without changing the existing authored episode text.
- [ ] Separate "opened", "completed", and "replayable" states.
- [ ] Make the story archive accurately reflect all 36 episodes.
- [ ] Keep `storyRead` for main chapters and companion episode progress separate.
- [ ] Test save/load and legacy records with missing companion progress.

### Phase B — Relationship and home context
- [ ] Audit both directions of every profile relationship against episodes.
- [ ] Convert only verified relations into structured data.
- [ ] Replace the small pair-line map with data-driven dialogue records, preserving fallbacks.
- [ ] Connect #47 schedules only after the schedule schema is approved.
- [ ] Ensure home layout is separate from party roster and favorite leader.

### Phase C — World and memory
- [ ] Map episode motifs to approved locations; do not invent geography.
- [ ] Add discovery/archive records with source and confidence.
- [ ] Link map discoveries, home aftermath, and replayable scenes through stable IDs.
- [ ] Add one complete end-to-end journey test before scaling to all characters.

### Phase D — Art and presentation
- [ ] Attach existing approved art through a verified asset manifest.
- [ ] Keep issue attachments, proposed mappings, and assets present in main distinct.
- [ ] Add expression/background assets only when the renderer can consume them.
- [ ] Verify mobile layout and image fallbacks on iPhone Safari/PWA.

## 9. Acceptance journey

A vertical-slice test should prove the entire loop without introducing a new character or new canon:
1. Player opens an existing character episode.
2. The app records completion exactly once.
3. A related archive memory becomes available.
4. An approved location or home interaction can reference that memory.
5. A companion dialogue variant appears only when its prerequisites are true.
6. Replaying the episode does not re-award, reset, or duplicate anything.
7. Export, reload, and restore preserve the same state.

The first candidate can use an episode with an explicit existing setting-to-gameplay link, such as Kael's shared watch (`kael-3`) or Lilia's shared-place star chart (`lilia-3`). Choose after checking #30's current scene branch and #90's implementation dependencies.

## 10. Non-goals

- Do not rewrite all 36 stories as a new canon.
- Do not invent missing family histories, regions, or relationship states.
- Do not build a second companion progression system alongside `companionBond()`.
- Do not treat the episode cursor as a completion ledger.
- Do not make every story unlock a collectible, stat increase, or daily chore.
- Do not turn study duration or streaks into emotional pressure from characters.
- Do not claim schedule simulation, world exploration, or persistent story effects exist until implemented and tested.
