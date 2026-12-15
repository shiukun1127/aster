# Profile Screen — Existing Data Contract Audit

Date: 2026-12-16  
Scope: read-only audit of `main/index.html` and Issue #32. This document defines the integration boundary for the landscape profile UI. It does not change runtime behavior or save data.

## 1. Canonical sources — do not duplicate

| Concern | Existing source | Current behavior |
|---|---|---|
| Character identity, unlock threshold, role, job, card copy | `PARTY` | 12 stable IDs; unlock uses cumulative study minutes |
| Detailed biography | `COMPANION_PROFILES[id]` | Existing fields include title, origin, personality, belief, appearance, strength, flaw, likes/dislikes, age, birthday, race, home, habit, secret, dream, voice/voiceStyle, visual, palette, relationships, growth |
| Bond calculation | `companionBond(id)` | Sums `db.records[].minutes` where `record.companions` contains the ID; level = min(10, floor(minutes / 120) + 1) |
| Story episodes | `COMPANION_EPISODES[id]` | Existing episode text and unlock thresholds |
| Story read state | `db.storyRead[episodeId]` | Archive action writes boolean true and saves |
| Party membership | `db.partyMembers` | Up to 3 unique valid IDs; helper repairs invalid entries and enforces at least one member |
| Favorite / current home leader | `db.favoriteCompanion` | Currently coupled to party behavior by `chooseCompanion` and `togglePartyMember`; home rendering assumes favorite is a party member |
| Talk and bond scene progression | `db.companionBondScenes`, `db.companionTalks` | `talkCompanion(id)` advances bond milestones and fallback lines |
| Per-character study association | `db.records[].companions` | New records snapshot current party IDs; editing preserves an existing array, but legacy records without the field have no reliable character attribution |

Do not create a second character registry, biography object, story catalog, bond counter, or party store for the profile screen. Render directly from these existing sources.

## 2. Four-tab mapping

### 人物
Use `PARTY` for name / role / job / short description and `COMPANION_PROFILES[id]` for detailed biography. Show only fields actually present. Recommended hierarchy:
- Initial view: `title`, `personality`, `belief`, `strength`.
- Secondary/collapsible details: `origin`, `likes`, `dislikes`, `habit`, `relationships`, `growth`.
- Sensitive spoiler-like biography fields such as `secret` and long-term `dream` should be deliberately lower in the information hierarchy, not silently removed.
- Do not render internal art-direction fields (`visual`, `palette`) as ordinary biography unless a dedicated design-details disclosure is explicitly wanted.

### 絆
Call the existing `companionBond(id)`; do not reimplement its formula or infer extra metrics. Display minutes, level and progress exactly as returned. Level 1 at zero minutes is current behavior. The existing bond thresholds and `BOND_SCENES` / `talkCompanion` remain authoritative.

### 物語
Use `COMPANION_EPISODES[id]` and each episode's `unlock` value. An episode is available only when both the character and episode thresholds are met. Read state is `db.storyRead[episodeId] === true`. Route reading through one shared story-opening function so profile and archive entry points cannot diverge. Current `openArchiveEpisode` marks read; current `openCompanionStory` advances `companionEpisodeIndex` but does not set `storyRead`. This is a behavior inconsistency to resolve in the implementation plan, not by introducing a second read-state key.

### 記録
Filter only `db.records` where `Array.isArray(record.companions) && record.companions.includes(id)`. Show real dates, subjects, content and minutes. Do not attribute records without `companions` to any character. A genuine empty state is required. Record creation currently snapshots `partyMembers()`; editing preserves the prior association (and legacy records lacking it remain unattributed).

## 3. State-separation hazards — resolve before coding

### Favorite is not yet independent from party membership
Issue #32 requires favorite and party membership to be separate. Main currently violates that desired separation:
- `chooseCompanion(id)` sets `favoriteCompanion` and also adds the character to the party, evicting the first party member when full.
- `togglePartyMember(id)` removes the current favorite and automatically changes favorite to the first remaining party member.
- `renderHomeParty()` and `homePartyTalk()` choose the favorite as leader without first confirming that the favorite is in `partyMembers()`. Simply decoupling the write handlers would risk displaying a non-member as an extra party hero.
- `blank()` defaults `partyMembers: ['lilia']` but has no explicit `favoriteCompanion`; rendering currently falls back to Lilia.

Required implementation decision:
1. Preserve `favoriteCompanion` as the single favorite ID (no new favorite array).
2. Preserve `partyMembers` as the party array, with the existing maximum 3 and minimum 1.
3. Make favorite toggle independent from add/remove party actions.
4. If the favorite is not in the party, home party composition must choose a valid party member as its visual leader (e.g. first valid member); it must not append the favorite as a fourth member.
5. Removing a party member must not silently change the favorite. If the user wants a new favorite, they choose it explicitly.
6. Do not auto-evict a party member when setting a favorite.

This changes interaction semantics but does not require a new persisted field. Test existing backups where `favoriteCompanion` is absent, present but not in `partyMembers`, or references a now-locked/unknown ID.

## 4. Story read-state inconsistency

- Archive route: `openArchiveEpisode(id,index)` sets `db.storyRead[ep.id] = true`, saves and rerenders the archive.
- Profile route: `openCompanionStory(id)` cycles through unlocked episodes via `db.companionEpisodeIndex[id]`, saves the index, but does not mark the episode as read.
- The profile story button currently opens a rotating episode rather than a predictable episode list.

Required implementation: make both entry points call the same episode-opening function that marks the selected episode read using the existing `storyRead` map. Keep replay available. Do not change unlock thresholds or episode IDs.

## 5. Save / backup compatibility boundary

- Primary save is the existing `db` object in localStorage via `load()` / `save()`.
- The inspected main `validateBackup()` validates `partyMembers` as an array of strings and validates each record's optional `companions` as known character IDs. It does not itself enforce party uniqueness/size or validate the favorite/story/talk progression maps; `partyMembers()` later filters unknown IDs, de-duplicates, truncates to 3 and enforces at least one member.
- `db.storyRead` is shape-overloaded in current main: chapter story code uses an array with `.includes(chapterId)`, while companion archive code reads/writes it as an object keyed by episode ID. Do not casually migrate this field. Preserve both existing consumer behaviors or design an explicit backward-compatible split only after tests.
- Existing records may omit `companions`; do not backfill these to the current party, because that would fabricate historical attribution.
- No schema version bump, key rename, destructive migration, or new duplicated state is justified for the profile UI.

Regression fixtures must cover:
1. Legacy backup with no `favoriteCompanion` and no `companions` on old records.
2. Favorite ID different from every current party member.
3. Party arrays with duplicates, invalid IDs, zero entries and more than three entries.
4. Existing story read flags and bond/talk progression.
5. Records with mixed companion associations and unattributed legacy records.
6. Export -> import -> render preserves all above.

## 6. Safe implementation sequence

1. Build a pure view-model layer from existing canonical data; do not mutate `db` during rendering.
2. Wire roster selection and the four tab panels using `PARTY`, `COMPANION_PROFILES`, `companionBond`, `COMPANION_EPISODES`, `db.storyRead`, and filtered records.
3. Uncouple favorite and party actions, then update all home/party consumers found by the audit.
4. Unify story episode opening/read-state behavior.
5. Add focused backup compatibility tests and one integrated UI regression batch.
6. Only then port the preview drawer and layout into the actual profile experience on the dedicated branch.

## 7. Explicit non-goals

- No runtime code change in this audit.
- No new bond formula, new currency, inferred learning statistics, fabricated history, or new favorite/party registry.
- No bulk hero-art production before the Kael pilot is approved in the actual hero container.
- No changes to main, asset manifest, or Service Worker from this documentation-only step.

## 8. Main-source references inspected

- `index.html`: `blank/load/save` around line 935.
- `PARTY` and `COMPANION_PROFILES` around lines 1014–1082.
- `renderStoryArchive/openArchiveEpisode/openCompanionProfile/openCompanionStory` around lines 1083–1087.
- `partyMembers/companionBond/togglePartyMember/renderParty/chooseCompanion` around lines 1088–1092.
- `renderHomeParty/homeDialogueLines/homePartyTalk` around lines 1110–1112.
- Record creation/edit association around line 1140.
- `validateBackup` around line 1178.
- Product requirements: Issue #32, revised landscape-first profile UX section.

## 9. Character-art registry dependency — do not create a parallel manifest

A separate audit of the currently open asset work found:
- PR #156 (`creative/character-asset-manifest-v1`) is open, Draft, and targets main. It adds `docs/character-assets/asset-manifest.json`, `usage-matrix.md`, and the documentation index.
- PR #182 (`docs/character-asset-audit-corrections-20261213`) is open, Draft, and stacked on PR #156. It corrects the same canonical manifest and usage matrix.
- Both are unmerged. Their manifest status is inventory-only: source attachment references and planned paths are not local runtime files, approved hero assets, or proof of offline readiness.

Profile integration must consume the eventual canonical `asset-manifest.json` identity/key and ownership contract after PR #156/#182 are reconciled. Do not add another asset manifest or treat `plannedPath` as an existing file. In particular, current main only returns `assets/lilia.webp` as character-specific art from `characterArt()`; the other 11 currently fall back to generated `portraitSvg()`. The profile hero cannot claim full official art coverage until the actual local binary, alpha/opaque handling, correct character binding, renderer use, and offline path are verified.

Ownership boundaries remain:
- Character data: `PARTY` / `COMPANION_PROFILES`.
- Artwork identity/provenance: canonical manifest in PR #156, corrected by PR #182.
- Profile layout and behavior: Issue #32 / PR #240 design branch.
- Local asset resolution and offline caching: Issue #34 and the Service Worker owner.

## 10. Existing CI baseline — regression gate currently blocked

A read-only check of the existing Actions run for main commit `fa52f5c6b1f1af2af0300d6a7ae53b36cc1d99e6` found the `ASTER quality gates` workflow failed. The `npm test` job reports 6 passing and 2 failing test files because both `tests/backup-restore-safety.test.cjs` and `tests/persistence-schema.test.cjs` immediately fail to import missing `../src/learning/practice-evidence.js`.

The persistence test source also expects `validateStoredCollections`, `PERSISTED_STATE_FIELDS`, and `archiveStoryRead` behavior that are not present in the inspected main `index.html` blob (SHA `ff5b05a63aa61c4be1aabe73c36c4fbf65d7cb3a`). Treat this as a separate existing test/source synchronization issue; do not claim profile regression tests pass while this baseline is red. The profile implementation should add narrowly scoped tests once the foundation/test baseline is repaired or isolated. No CI rerun was triggered by this audit.


## 11. Integration state-transition matrix — implementation acceptance criteria

The following matrix makes the favorite/party separation testable. It describes the required future behavior, not behavior already implemented on main.

| User action / stored state | Favorite after action | Party after action | Home rendering requirement |
|---|---|---|---|
| Set favorite to a valid unlocked character already in party | Selected character | Unchanged | Use that character as preferred leader |
| Set favorite to a valid unlocked character outside party | Selected character | Unchanged | Render only party members; choose a valid party member as leader |
| Set favorite while party already has 3 members | Selected character | All 3 remain unchanged | Never evict a party member |
| Add a non-member while party has fewer than 3 | Unchanged | Add selected character | Render the updated party |
| Add a non-member while party already has 3 | Unchanged | Unchanged; show existing capacity feedback | No silent replacement |
| Remove a non-favorite party member while at least 2 members remain | Unchanged | Remove only selected member | Render remaining members |
| Remove the favorite while at least 2 members remain | Favorite remains selected, even though now outside party | Remove only selected member | Choose a valid party member for visual leader; do not rewrite favorite |
| Attempt to remove the final party member | Unchanged | Keep at least one member; reject/no-op with feedback | Home always has a valid party member |
| Load backup with favorite missing | Preserve legacy fallback behavior (Lilia fallback unless a deliberate migration is approved) | Normalize through existing party helper | No new persisted field or destructive rewrite |
| Load backup with favorite not in party | Preserve favorite ID if valid under current canonical character rules | Normalize party independently | Favorite is not appended to party |
| Load backup with unknown/locked favorite ID | Do not render an invalid character; use safe display fallback without silently persisting a new favorite unless the save flow explicitly requires it | Normalize party independently | Leader must come from valid party members |

Implementation notes:
- The favorite picker must not call party add/remove handlers as a side effect.
- Party controls must not call favorite setters as a side effect.
- The home leader is a *presentation choice*, not a mutation of `db.favoriteCompanion`. Compute it from the normalized party first, then prefer the favorite only when it is a member.
- `homePartyTalk()` and dialogue candidate selection must use the same valid home-party snapshot as rendering; do not let the portrait and talk target diverge.
- Keep the current maximum-three / minimum-one / unique-valid-member invariants and unlock rules from the existing party helper. Do not invent a fourth slot or silently evict members.
- If capacity feedback already exists, reuse it; do not introduce a new toast vocabulary without checking current UX conventions.

## 12. Story-opening contract — one episode, one read-state transition

The profile and archive must converge on one shared operation with an episode ID as the stable identity. The operation should:

1. Resolve the requested episode from the canonical `COMPANION_EPISODES[characterId]` list; reject an unknown ID.
2. Re-check the existing character and episode unlock conditions at click time. A disabled UI state alone is not authorization.
3. Open the existing story reader with that exact episode object and preserve the current reader's text/close/replay behavior.
4. Set the existing companion-episode read flag `db.storyRead[episode.id] = true` and persist it through the established save path. Do not introduce a second per-profile read map.
5. Update the visible archive/profile read indicator from the same canonical flag after successful persistence; on save failure, preserve the existing error handling and do not falsely show a durable read state.
6. Keep chapter-story array consumers of `db.storyRead` intact. This contract applies only to companion episode IDs and does not authorize changing the overloaded field's type.

Required entry-point behavior:
- Archive episode click -> shared opener(characterId, episodeId).
- Profile episode click -> shared opener(characterId, episodeId).
- Replay of a read episode -> shared opener again; reading again must not create duplicate progress.
- A locked episode -> no reader open, no read flag, no episode-index advance.
- The profile must display a deterministic episode list; the existing rotating `companionEpisodeIndex` behavior must not decide which story a user accidentally opens.

Avoid making the shared opener depend on a list index: indexes can change if content is reordered, whereas the episode ID is already the persisted read-state key.

## 13. Smallest safe vertical-slice boundary

The first runtime implementation should be deliberately narrow:
- One character profile with the complete four-tab shell and real canonical data.
- Favorite picker and party editor exercised together with home rendering/talk.
- One companion episode opened from both archive and profile, with identical read-state behavior.
- No new schema, no broad refactor of chapter-story state, no asset-manifest duplication, no bulk character-art rollout.
- Before coding, confirm the foundation owner has reconciled the existing red CI baseline or provide an isolated test path that does not misrepresent the full suite as green.
- After coding, run the smallest deterministic tests first, then one integrated regression batch; do not repeatedly trigger full Actions runs while the known missing-module baseline remains unresolved.
