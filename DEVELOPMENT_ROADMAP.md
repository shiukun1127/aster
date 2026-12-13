# ASTER Development Roadmap

> Living development guide. Update this document when product decisions change.

## Product vision

ASTER is a study RPG that helps learners decide what to do next, makes effort visible, and turns consistent learning into a meaningful adventure.

The product is built around three connected pillars:

1. **STUDY** — study logs, planning, spaced review, materials, mistakes, and exam tracking.
2. **ADVENTURE** — companions, bonds, quests, progression, collectibles, and story.
3. **INTELLIGENCE** — evidence-based analysis that recommends the next useful learning action.

The pillars should reinforce one another. Game rewards must never undermine learning quality, encourage unhealthy study habits, or punish rest days.

## Product principles

- Mobile-first: core flows must remain comfortable on a phone.
- Reliable before expansive: protect user data before adding major systems.
- Useful over noisy: every dashboard element should help the learner understand or act.
- Evidence-based recommendations: distinguish measured facts from estimates and explain why a recommendation is made.
- Preserve user agency: recommendations are suggestions, not commands.
- No punitive streak mechanics: missed days and rest days must not erase progress.
- Accessible presentation: readable typography, clear states, and usable contrast.
- Incremental changes: avoid large rewrites unless tests and migration plans justify them.

## Roadmap

### Phase 1 — Stability (highest priority)
- [x] Correct exam countdown labels so remaining days are not described as consecutive study days.
- [x] Audit every important save path and handle failed persistence explicitly (core study, report, mock, tasks, reviews, curriculum, mistakes, inventory, rewards, story/party, settings, tutorial, home goals, and focus-timer state are covered; primary writes are read-back verified and rolled back when possible, auxiliary multi-key writes are atomic with verification, and stale-tab writes are blocked for explicit conflict review).
- [x] Prune inaccessible daily-goal completion keys older than 30 days (best-effort cleanup; preserve recent history).
- [x] Stop persisting the unused top-level `created` timestamp; discard it when loading or importing older backups.
- [x] Validate backup imports across every primary data collection and supported auxiliary local state (records, reports, mock results, study tasks, reviews, curricula, mistakes, rewards, companion/story state, focus timer, repair history, tutorial flags, and home goals). Versioned JSON backup v2 remains backward-compatible with legacy root-level JSON backups; the complete backup ZIP bundles the JSON envelope, auxiliary state, and IndexedDB photos, while a photo-only ZIP remains available.
- [x] Add recovery guidance and a visible last-saved / backup status (corrupt source bytes can be exported separately; normal export is blocked when primary data failed to load; primary save and auxiliary setting writes verify persisted bytes).
- [x] Add regression coverage for backup validation, EXP/level calculations, spaced-review date logic, persistence rollback, IndexedDB transaction completion, and complete-backup ZIP export/import round trips.
- [x] Keep optional artwork from blocking Service Worker installation while requiring the complete application shell to cache successfully (v100; regression-tested).
- [ ] Verify mobile layouts and PWA update behavior on real iPhone Safari (explicit update prompt/reload lifecycle and offline shell behavior are implemented and regression-tested in a harness; physical-device and browser-quota checks remain outstanding).

### Phase 2 — ASTER Intelligence
- [x] Capture spaced-review recall outcomes (independent recall / hint-assisted / not yet recalled) and adapt the next interval conservatively.
- [x] Surface recent self-reported recall outcomes in the weekly report and use repeated difficulty as a transparent recommendation signal. These are self-assessments, not proof of long-term retention.
- [x] Add ranked, evidence-labelled daily focus blocks with conservative 25-minute sessions, explicit break guidance, duplicate prevention, and budget-aware generation.
- [x] Add regression coverage for daily-plan ranking, budget limits, existing tasks, rest days, and inline script syntax.
- [x] Persist the evidence and score behind accepted AI-generated tasks, validate that provenance in backups, and report plan adoption/completion separately from learning outcomes.
- [x] Build a transparent learning-priority model using score gaps, error recurrence, review due dates, and recent activity (first pass uses existing data only and shows evidence).
- [x] Explain each recommendation with the underlying evidence.
- [x] Track learning quality using first-attempt accuracy, retry outcomes, and self-reported recall outcomes with minimum sample thresholds; distinguish self-assessment from objective retention.
- [x] Generate a practical daily plan that respects available time, existing unfinished tasks, priority ranking, duplicate prevention, and explicit rest days.

### Phase 3 — World Expansion
- [ ] Expand companion stories and context-sensitive dialogue.
- [ ] Tie unlocks to meaningful learning milestones, not just raw time.
- [x] Move treasure-chest unlocks from raw study-time thresholds to the same learning milestones as the world map.
- [ ] Expand the map and world narrative while keeping progression non-punitive.
- [x] Replace random cosmetic summons with fixed-order guaranteed exchanges; duplicates and post-completion spending are impossible.
- [ ] Review currency earning rates and the remaining time-based rewards for balance and clarity.

### Phase 4 — UX and Architecture
- [ ] Split the monolithic page into maintainable modules in small, reversible steps.
- [ ] Establish shared UI patterns and design tokens.
- [ ] Improve touch targets, loading/empty/error states, and accessibility.
- [ ] Add automated checks for PWA assets and release versioning.

### Phase 5 — Cloud and Community
- [ ] Evaluate optional account-based sync only after a privacy and threat-model review.
- [ ] Keep local-first use available.
- [ ] Define export, deletion, recovery, and conflict-resolution behavior before implementation.

## Storage audit notes

- The `reports` collection is active and must be retained; it powers daily-report history and analysis.
- Study records, plans, reviews, curricula, mistakes, mock results, rewards, inventory, equipment, companion state, and story-read state all have active references in the current implementation.
- The top-level `created` timestamp had no active reader and was removed from new persisted state. Older saves and backups are normalized by dropping it.
- Daily home-goal completion keys are only read for the matching date. The app now keeps a rolling 30-day window and prunes older or malformed keys on startup. This is a conservative retention policy, not a general cleanup of user study records.
- Photo archive data lives separately in IndexedDB (`aster-photo-archive`) and is intentionally excluded from the normal JSON backup.
- Photo archive requests now wait for IndexedDB transaction completion (not only individual request success); database version changes close the cached connection safely.
- Settings now provide a dedicated ZIP export for the photo archive and explicitly explain that it must be backed up separately. Import, load, and clear operations report failures without updating the visible archive state before a transaction commits.

## Recent Phase 1 hardening

- Backup import validation now checks report fields and unique dates, mock-result fields and subject scores, study-task fields and IDs, claimed reward values, companion references and counters, episode indexes, bond-scene levels, and known story chapter IDs.
- Backup restoration now uses a small normalization helper that merges defaults and removes legacy metadata without mutating the imported object.
- Core study-record, daily-report, mock-result, shop purchase, summon, treasure, quest, event-reward, deletion, goal, and home-background changes now restore their in-memory state if `localStorage` persistence fails.
- Settings now show a live, accessible persistence status. Successful saves and exports show timestamps scoped explicitly to the current app session; failures display a clear warning.
- Data deletion now rolls back in-memory state if persistence fails. The shared persistence helper is tested for both successful writes and simulated quota/storage exceptions.
- GitHub Actions runs regression tests on pushes, pull requests, manual dispatch, and nightly at 03:00 JST.
- The current 27-test suite covers backup validation (including companion/story state), restore normalization, save rollback smoke checks, EXP multipliers, level thresholds, spaced-review intervals/date boundaries, simulated storage failures, and IndexedDB transaction-completion behavior. Browser, real-device storage quota, and mobile-device tests have not yet been run.

### Initial ASTER Intelligence implementation

- The home dashboard now ranks up to three subject recommendations from due reviews, due unfinished mistakes (including repeated themes), latest usable mock-score gaps against saved targets, and recent study-time balance.
- Each suggestion shows its evidence and can be added to today's plan as a 25-minute task. No existing records are overwritten and no new persisted fields are introduced.
- The engine skips empty newest mock entries and rejects scores/targets outside 0–100. Accuracy, retry outcomes, and retention are not inferred; they remain future instrumentation work. The activity-balance signal is low-weight and only appears when at least two subjects have recent records.
- Six regression tests cover review priority, mock target gaps, recurring mistakes, ignoring completed/future items, skipping an empty newest mock, and rejecting out-of-range mock values.

### Multi-context data merge readiness

- The local repository detects stale writes by comparing the raw snapshot captured at read time with the current stored value.
- Three-way merge can combine independent edits to records, study tasks, daily reports, mock results, mistakes, reviews, curricula, and curriculum units using stable IDs (daily reports use their date).
- Same-field edits and delete-versus-edit cases remain explicit conflicts; malformed or duplicate-key collections fall back to a whole-collection conflict rather than being guessed.
- This is conflict-resolution groundwork only. It does not provide cloud sync, cross-device transport, authentication, or background synchronization.
- Before any remote sync is introduced, define account ownership, encryption, retention, deletion, conflict UX, offline queues, and recovery behavior.

## Current technical risks to investigate

1. **Persistence:** localStorage save failures now have visible UX and rollback safeguards. Real-browser quota testing and a durable recovery-snapshot strategy remain open.
2. **Data validation:** backup import validation should continue to cover the complete schema and reject malformed nested values. The photo archive now has its own ZIP export/import path; test large archives and interrupted transfers in real browsers.
3. **Monolithic source:** the large single-page implementation increases regression risk; modularize only with a test safety net.
4. **PWA lifecycle:** users need clear version/update behavior and a safe way to reload after a new release.
5. **Derived state:** XP, currency, streaks, and quest rewards should have tested invariants to prevent duplicate or inconsistent rewards.

## Change workflow

For each meaningful change:

1. Read the current implementation and identify all callers and data dependencies.
2. State the intended behavior and edge cases before editing.
3. Make the smallest coherent change on a feature branch.
4. Run focused tests or static checks; manually verify mobile behavior when possible.
5. Review the diff for unrelated changes and data compatibility.
6. Open a pull request with summary, risk, and test evidence.
7. Update this roadmap when priorities or decisions change.

## Decisions and notes

- Current storage is primarily browser localStorage; do not imply cloud backup or cross-device sync exists.
- The exam countdown currently targets the 2027 Common Test (2027-01-16) and Hokkaido University second-stage exam (2027-02-27). Keep these dates configurable if the app is intended for multiple exam cycles.
- The initial Phase 1 code change fixes the countdown suffix from “日連続” to “日”.


### Learning outcomes instrumentation (local-first)

- Study records now optionally capture practice question count, first-attempt correct answers, retry attempts, and retry correct answers. Leaving all fields blank preserves the existing lightweight logging flow.
- Weekly reporting keeps first-attempt accuracy and retry accuracy separate; it does not label either as long-term retention or mastery.
- The optional nested field is validated during backup import. Existing records without practice data remain valid and unchanged.
- Next intelligence step: use sufficiently sized, recent outcome samples as one cautious signal alongside due reviews, mistakes, mock targets, and study balance. Avoid strong conclusions from tiny samples or one session.


### Outcome-aware ASTER Intelligence

- The local recommendation engine now considers recent practice outcomes in addition to due reviews, mistakes, mock targets, and study-time balance.
- First-attempt accuracy contributes only after at least 10 recorded questions in the previous 14 days. Retry accuracy is a separate, lower-weight signal and requires at least 5 retry attempts.
- The engine reports the recorded sample size and observed rate; it does not claim that a small sample proves mastery, long-term retention, or a fixed ability.
- Added tests for minimum sample thresholds, separate retry signals, and the 14-day recency window.


### Growth visualization (local-first)

- Added a six-week study-time trend to the profile's growth panel.
- Weekly first-attempt accuracy is displayed only when at least 10 questions were recorded in that week.
- Added subject-level comparison of the previous 14 days against the latest 14 days; both periods must contain at least 10 questions for that subject.
- Growth charts are derived from existing local study records and do not add persistent data fields. Small samples are intentionally left unscored.
- Added tests for weekly buckets, future-record exclusion, minimum sample sizes, and subject comparisons.


### Curriculum-linked learning analysis (local-first)

- Study records can optionally link to an existing curriculum and one of its units. The selector is filtered by the record subject, and legacy records remain valid without either reference.
- Backup validation checks that both IDs exist, belong together, and match the record subject.
- The profile growth panel can surface up to five lowest-accuracy curriculum units from the last 30 days, but only when each unit has at least 10 recorded questions. This is a recent observed result, not a mastery label.
- Unit analysis is derived locally from study records; no cloud service or new persisted collection is introduced.


### Unit-aware recommendations and trend reporting

- ASTER INTELLIGENCE now adds curriculum-unit evidence to today's ranked recommendations when a unit has at least 10 recorded questions in the latest 30 days and first-attempt accuracy is below 75%.
- Unit trends compare the latest 14 days with the preceding 14 days, require at least 10 questions in each window, and exclude future-dated records. A decline of at least 8 percentage points adds a priority signal.
- The weekly report displays up to three unit-level changes when sample thresholds are met. These are observed short-term results, not claims of mastery or durable improvement.


### Learning-based companion bonds

- Companion bond keeps the existing study-minute contribution, preserving all existing levels and progress.
- Each linked study record with a valid practice result and at least 10 questions adds a transparent +20 bond-point practice milestone. The score does not depend on accuracy, so difficult practice is not punished.
- The party UI and companion profile show the breakdown (study minutes + qualifying practice sessions). This is derived from existing records; no new persisted fields or online service are required.


### Learning-linked daily quests

- Daily quest progress now includes four learning actions derived from existing local data: recording a valid practice session with at least 10 questions, practicing a curriculum-linked unit with at least 10 questions, advancing a spaced-review item, and resolving a mistake note.
- Practice quests reward participation and recording, not accuracy, so difficult work is not penalized.
- Existing daily claim keys and reward persistence are reused; no new persisted quest state or online dependency is introduced.
- Regression tests cover successful progress, invalid practice outcomes, and cross-day activity isolation.


### Expanded weekly learning challenges

- Weekly quest progress now includes recorded practice-question volume, spaced-review actions, and resolved mistake notes, alongside the existing time/subject goals.
- The rotating weekly event pool now includes learning-focused challenges for practice questions, review actions, and mistake-note resolution.
- Weekly calculations are bounded from Monday through the current local date, so future-dated records cannot prematurely complete a challenge.
- All metrics are derived from local records and existing history; no new persisted state or network service is introduced.
- Added regression tests for weekly boundaries, future-date exclusion, and the new learning metrics.


### Weekly report: learning actions

- The seven-day report now includes the number of spaced-review actions and resolved mistake notes, in addition to study time, planning, and practice outcomes.
- The action summary uses the actual completion history dates rather than counting items merely due during the period.
- Added date-window regression coverage; all reporting remains local and derived.


### Daily discovery: learning actions

- The rotating daily discovery pool now includes optional practice-recording, spaced-review, and mistake-resolution goals alongside study-time and subject goals.
- Daily progress uses only activity dated today; practice is counted from valid recorded outcomes and is not scored by accuracy.
- Existing daily event claim keys and rewards are reused; no new persistent state is added.
- Added regression coverage for daily event rotation and learning-based progress.

### Complete local-data inventory and backup prerequisites

A source-level inventory of the current persistence boundaries was completed on 2026-12-13:

- Primary application state: localStorage key `aster-data-v1`. The regular JSON export serializes only the in-memory `db` object; the restore path validates the JSON, applies defaults, and replaces the primary state. Import currently rejects files larger than 10 MiB.
- Photo archive: IndexedDB database `aster-photo-archive`, version 2. The active store is `photosById` (key path `id`); the legacy `photos` store remains in the database for migration compatibility. Photo blobs can be exported/imported through a standalone ZIP or packaged with app data in the full-backup ZIP.
- Auxiliary localStorage state: `aster-focus-timer-v1` (including a pending unsaved study record), `aster-data-repair-history-v1`, `aster-home-goal-labels-v1`, `aster-tutorial-seen`, `aster-tutorial-complete`, and date-keyed `aster-home-goals-YYYY-MM-DD`.
- Recovery material: raw recovery snapshots use the `aster-data-v1-recovery-<timestamp>` prefix; pre-repair snapshots use `aster-data-v1-pre-repair-<timestamp>` (with collision suffixes). These are separate localStorage entries and must not be mistaken for ordinary application records.
- Browser-managed notification permission and browser storage metadata are not ordinary application JSON. Any future export must clearly distinguish portable app data from browser/device permissions that cannot be restored by importing a file.

The regular JSON backup is not a complete device backup: it contains primary app data and validated auxiliary localStorage state, but excludes the photo database. The full-backup ZIP packages both storage domains with a versioned manifest, bounded payloads, validation before restore, transactional photo replacement, and compensating rollback across storage boundaries. Preserve compatibility with existing JSON backups and standalone photo ZIP archives. Do not delete recovery or pre-repair snapshots as part of export.

A separate audit also found and fixed an over-escaped ISO-date regular expression in daily-goal history pruning. The previous expression rejected valid `YYYY-MM-DD` suffixes, causing valid history keys to be treated as malformed during cleanup. A regression test now asserts that valid ISO dates pass and malformed dates fail.


### Recovery snapshot collision safety

- Recovery snapshots now choose a collision-free key when multiple preservation attempts occur within the same timestamp tick.
- The helper verifies that the exact raw payload can be read back before reporting success; missing storage APIs, blocked reads, and silent write failures return false.
- Added regression coverage proving existing snapshots are never overwritten and failed verification is reported.


### Service-worker cache failure regression coverage

- Added tests for Cache Storage open failures and runtime image-cache write failures.
- The expected invariant is that a successful network response is still returned when optional runtime caching is unavailable; caching must not become a page-load dependency.
- These are automated harness tests; browser lifecycle, iOS Safari, and real-device offline checks remain outstanding.


### Focus timer recovery and CI trigger coverage

- Added dedicated focus-timer regression tests for reload recovery (running becomes paused with elapsed time retained), malformed/negative stored state, storage write failures, and rollback when pausing cannot persist.
- Restored push-triggered quality-gate runs for `improve/**` and `foundation/**` branches so incremental PR branch commits receive direct regression feedback, not only pull-request event coverage.
- CI results for this commit are pending; test definitions are not treated as passing until Actions reports success.
### Phase 1 final hardening — 2026-12-13

- Every inline auxiliary localStorage write now routes through a verified batch helper. Tutorial completion writes its two flags atomically; home-goal labels and daily completion changes update the UI only after the stored value is verified.
- Primary repository writes now restore the exact previous raw snapshot when the write cannot be verified. If rollback cannot be verified, the repository reports a distinct rollback failure instead of claiming success.
- Normal JSON backup export now uses a versioned ASTER_BACKUP v2 envelope containing the primary app data and validated auxiliary local state (focus timer, repair history, tutorial flags, and home goals). Legacy root-level JSON backup imports remain supported.
- Backup restore snapshots current auxiliary keys first, replaces them as a batch, and rolls them back if primary restore fails. Normal backup export is blocked when the primary database could not be loaded, preventing a misleading empty backup from being produced.
- Photo archive data remains in IndexedDB, but a new full-backup ZIP packages the versioned app-data envelope, auxiliary settings, and photo blobs in one portable file. The legacy JSON backup and standalone photo ZIP remain supported.
- PWA updates now wait for explicit user approval. A waiting worker is activated only by the settings action; the page reloads after the new worker takes control. Offline navigation and cache-write isolation remain covered by Service Worker regression tests.
- Automated coverage was expanded for auxiliary write rollback, silent write detection, primary write rollback, backup envelope compatibility/validation, corrupted-state export protection, and explicit Service Worker update activation.
- Remaining release gates are real iPhone Safari validation, browser quota behavior under large real datasets/photo archives, and end-to-end offline update/restore checks on an actual device. Do not mark Phase 1 fully released until these pass.

### Backup restore ordering and focus-timer payload validation

- Backup restore now validates the selected file and obtains explicit confirmation before writing any auxiliary settings. Cancelling the confirmation leaves both application data and auxiliary localStorage state untouched.
- Auxiliary settings are snapshotted before mutation and rolled back when the primary-data save fails; rollback failure is surfaced in the persistence status rather than silently ignored.
- Versioned backup validation now checks the focus-timer state schema, allowed fields, elapsed-time bounds, running timestamps, and pending-record invariants instead of accepting any arbitrary object.
- Added regression coverage for confirmation-before-write ordering, restore rollback handling, and valid/invalid focus-timer payloads.


### Unified full-backup ZIP — 2026-12-13

- Added a single full-backup ZIP export containing ASTER_BACKUP v2 app data, validated auxiliary settings, a versioned photo manifest, and the photo blobs from IndexedDB.
- Added manifest validation for format/version, photo count, unique IDs and paths, basename-only names, supported image MIME types, per-photo limits, total archive limits, required files, and unexpected/missing payloads.
- Generated archive paths are numeric and independent of user filenames. Restore rejects traversal paths, duplicate identifiers, unsupported media, size mismatches, missing files, and oversized payloads before applying them.
- Full ZIP restore validates the complete payload and asks for confirmation before replacing photos. Primary data and auxiliary settings are written first; photo replacement is the final persistence step in one IndexedDB readwrite transaction. If that transaction fails, the prior photo set remains intact and primary/auxiliary writes are compensated. This avoids loading the old photo archive into memory just for rollback.
- Existing JSON backup import/export and the standalone photo ZIP workflow remain available for compatibility. JSON restore does not modify photos.
- Cross-store restore is not a truly atomic transaction: IndexedDB and localStorage cannot share one commit boundary. The implementation uses ordered writes and compensating rollback, and surfaces a warning if rollback cannot be verified.
- Automated tests cover manifest validation and restore/export ordering. Real iPhone Safari, quota pressure, large ZIP behavior, and end-to-end rollback still require device-level verification.

- Full-backup photo replacement now validates IDs and media types, normalizes legacy records with missing MIME metadata, and verifies the final key set inside the same IndexedDB readwrite transaction before commit. The app marks the restore committed immediately after that transaction completes, before any UI rendering can throw.


### Phase 3 first implementation — learning-based world discovery

- Added a pure, local-first world progression module. Forest discovery requires two distinct study subjects; the plains require three subjects plus 20 recorded practice questions; the mountain requires five spaced-review actions plus one resolved mistake note.
- World discovery is derived from existing study records, review history, and mistake records. It adds no persisted progression counters, network dependency, streak requirement, or new currency.
- Rest days do not remove previously earned milestones. Study minutes alone cannot unlock these three areas.
- Updated the adventure map, progress bar, and main Chronicle chapter gates to use the same three learning milestones. Companion episode unlocks retain their existing rules for now and remain part of the next Phase 3 audit.
- Replaced random cosmetic summons with a fixed-order, guaranteed exchange. The next unowned item is previewed on the shop button; the button disables when gems are insufficient or the collection is complete. Duplicate rewards and post-completion spending are prevented, with save-failure rollback.
- Added tests for milestone thresholds, time-only non-unlocks, persistence-free derivation, malformed records, Chronicle unlocks, date-scoped companion dialogue context, deterministic exchange, and currency rollback. Browser presentation checks remain part of verification.

### Phase 4 — UX and Architecture
- [ ] Split the monolithic page into maintainable modules in small, reversible steps.
- [ ] Establish shared UI patterns and design tokens.
- [ ] Improve touch targets, loading/empty/error states, and accessibility.
- [ ] Add automated checks for PWA assets and release versioning.

### Phase 5 — Cloud and Community
- [ ] Evaluate optional account-based sync only after a privacy and threat-model review.
- [ ] Keep local-first use available.
- [ ] Define export, deletion, recovery, and conflict-resolution behavior before implementation.

## Storage audit notes

- The `reports` collection is active and must be retained; it powers daily-report history and analysis.
- Study records, plans, reviews, curricula, mistakes, mock results, rewards, inventory, equipment, companion state, and story-read state all have active references in the current implementation.
- The top-level `created` timestamp had no active reader and was removed from new persisted state. Older saves and backups are normalized by dropping it.
- Daily home-goal completion keys are only read for the matching date. The app now keeps a rolling 30-day window and prunes older or malformed keys on startup. This is a conservative retention policy, not a general cleanup of user study records.
- Photo archive data lives separately in IndexedDB (`aster-photo-archive`) and is intentionally excluded from the normal JSON backup.
- Photo archive requests now wait for IndexedDB transaction completion (not only individual request success); database version changes close the cached connection safely.
- Settings now provide a dedicated ZIP export for the photo archive and explicitly explain that it must be backed up separately. Import, load, and clear operations report failures without updating the visible archive state before a transaction commits.

## Recent Phase 1 hardening

- Backup import validation now checks report fields and unique dates, mock-result fields and subject scores, study-task fields and IDs, claimed reward values, companion references and counters, episode indexes, bond-scene levels, and known story chapter IDs.
- Backup restoration now uses a small normalization helper that merges defaults and removes legacy metadata without mutating the imported object.
- Core study-record, daily-report, mock-result, shop purchase, summon, treasure, quest, event-reward, deletion, goal, and home-background changes now restore their in-memory state if `localStorage` persistence fails.
- Settings now show a live, accessible persistence status. Successful saves and exports show timestamps scoped explicitly to the current app session; failures display a clear warning.
- Data deletion now rolls back in-memory state if persistence fails. The shared persistence helper is tested for both successful writes and simulated quota/storage exceptions.
- GitHub Actions runs regression tests on pushes, pull requests, manual dispatch, and nightly at 03:00 JST.
- The current 27-test suite covers backup validation (including companion/story state), restore normalization, save rollback smoke checks, EXP multipliers, level thresholds, spaced-review intervals/date boundaries, simulated storage failures, and IndexedDB transaction-completion behavior. Browser, real-device storage quota, and mobile-device tests have not yet been run.

### Initial ASTER Intelligence implementation

- The home dashboard now ranks up to three subject recommendations from due reviews, due unfinished mistakes (including repeated themes), latest usable mock-score gaps against saved targets, and recent study-time balance.
- Each suggestion shows its evidence and can be added to today's plan as a 25-minute task. No existing records are overwritten and no new persisted fields are introduced.
- The engine skips empty newest mock entries and rejects scores/targets outside 0–100. Accuracy, retry outcomes, and retention are not inferred; they remain future instrumentation work. The activity-balance signal is low-weight and only appears when at least two subjects have recent records.
- Six regression tests cover review priority, mock target gaps, recurring mistakes, ignoring completed/future items, skipping an empty newest mock, and rejecting out-of-range mock values.

### Multi-context data merge readiness

- The local repository detects stale writes by comparing the raw snapshot captured at read time with the current stored value.
- Three-way merge can combine independent edits to records, study tasks, daily reports, mock results, mistakes, reviews, curricula, and curriculum units using stable IDs (daily reports use their date).
- Same-field edits and delete-versus-edit cases remain explicit conflicts; malformed or duplicate-key collections fall back to a whole-collection conflict rather than being guessed.
- This is conflict-resolution groundwork only. It does not provide cloud sync, cross-device transport, authentication, or background synchronization.
- Before any remote sync is introduced, define account ownership, encryption, retention, deletion, conflict UX, offline queues, and recovery behavior.

## Current technical risks to investigate

1. **Persistence:** localStorage save failures now have visible UX and rollback safeguards. Real-browser quota testing and a durable recovery-snapshot strategy remain open.
2. **Data validation:** backup import validation should continue to cover the complete schema and reject malformed nested values. The photo archive now has its own ZIP export/import path; test large archives and interrupted transfers in real browsers.
3. **Monolithic source:** the large single-page implementation increases regression risk; modularize only with a test safety net.
4. **PWA lifecycle:** users need clear version/update behavior and a safe way to reload after a new release.
5. **Derived state:** XP, currency, streaks, and quest rewards should have tested invariants to prevent duplicate or inconsistent rewards.

## Change workflow

For each meaningful change:

1. Read the current implementation and identify all callers and data dependencies.
2. State the intended behavior and edge cases before editing.
3. Make the smallest coherent change on a feature branch.
4. Run focused tests or static checks; manually verify mobile behavior when possible.
5. Review the diff for unrelated changes and data compatibility.
6. Open a pull request with summary, risk, and test evidence.
7. Update this roadmap when priorities or decisions change.

## Decisions and notes

- Current storage is primarily browser localStorage; do not imply cloud backup or cross-device sync exists.
- The exam countdown currently targets the 2027 Common Test (2027-01-16) and Hokkaido University second-stage exam (2027-02-27). Keep these dates configurable if the app is intended for multiple exam cycles.
- The initial Phase 1 code change fixes the countdown suffix from “日連続” to “日”.


### Learning outcomes instrumentation (local-first)

- Study records now optionally capture practice question count, first-attempt correct answers, retry attempts, and retry correct answers. Leaving all fields blank preserves the existing lightweight logging flow.
- Weekly reporting keeps first-attempt accuracy and retry accuracy separate; it does not label either as long-term retention or mastery.
- The optional nested field is validated during backup import. Existing records without practice data remain valid and unchanged.
- Next intelligence step: use sufficiently sized, recent outcome samples as one cautious signal alongside due reviews, mistakes, mock targets, and study balance. Avoid strong conclusions from tiny samples or one session.


### Outcome-aware ASTER Intelligence

- The local recommendation engine now considers recent practice outcomes in addition to due reviews, mistakes, mock targets, and study-time balance.
- First-attempt accuracy contributes only after at least 10 recorded questions in the previous 14 days. Retry accuracy is a separate, lower-weight signal and requires at least 5 retry attempts.
- The engine reports the recorded sample size and observed rate; it does not claim that a small sample proves mastery, long-term retention, or a fixed ability.
- Added tests for minimum sample thresholds, separate retry signals, and the 14-day recency window.


### Growth visualization (local-first)

- Added a six-week study-time trend to the profile's growth panel.
- Weekly first-attempt accuracy is displayed only when at least 10 questions were recorded in that week.
- Added subject-level comparison of the previous 14 days against the latest 14 days; both periods must contain at least 10 questions for that subject.
- Growth charts are derived from existing local study records and do not add persistent data fields. Small samples are intentionally left unscored.
- Added tests for weekly buckets, future-record exclusion, minimum sample sizes, and subject comparisons.


### Curriculum-linked learning analysis (local-first)

- Study records can optionally link to an existing curriculum and one of its units. The selector is filtered by the record subject, and legacy records remain valid without either reference.
- Backup validation checks that both IDs exist, belong together, and match the record subject.
- The profile growth panel can surface up to five lowest-accuracy curriculum units from the last 30 days, but only when each unit has at least 10 recorded questions. This is a recent observed result, not a mastery label.
- Unit analysis is derived locally from study records; no cloud service or new persisted collection is introduced.


### Unit-aware recommendations and trend reporting

- ASTER INTELLIGENCE now adds curriculum-unit evidence to today's ranked recommendations when a unit has at least 10 recorded questions in the latest 30 days and first-attempt accuracy is below 75%.
- Unit trends compare the latest 14 days with the preceding 14 days, require at least 10 questions in each window, and exclude future-dated records. A decline of at least 8 percentage points adds a priority signal.
- The weekly report displays up to three unit-level changes when sample thresholds are met. These are observed short-term results, not claims of mastery or durable improvement.


### Learning-based companion bonds

- Companion bond keeps the existing study-minute contribution, preserving all existing levels and progress.
- Each linked study record with a valid practice result and at least 10 questions adds a transparent +20 bond-point practice milestone. The score does not depend on accuracy, so difficult practice is not punished.
- The party UI and companion profile show the breakdown (study minutes + qualifying practice sessions). This is derived from existing records; no new persisted fields or online service are required.


### Learning-linked daily quests

- Daily quest progress now includes four learning actions derived from existing local data: recording a valid practice session with at least 10 questions, practicing a curriculum-linked unit with at least 10 questions, advancing a spaced-review item, and resolving a mistake note.
- Practice quests reward participation and recording, not accuracy, so difficult work is not penalized.
- Existing daily claim keys and reward persistence are reused; no new persisted quest state or online dependency is introduced.
- Regression tests cover successful progress, invalid practice outcomes, and cross-day activity isolation.


### Expanded weekly learning challenges

- Weekly quest progress now includes recorded practice-question volume, spaced-review actions, and resolved mistake notes, alongside the existing time/subject goals.
- The rotating weekly event pool now includes learning-focused challenges for practice questions, review actions, and mistake-note resolution.
- Weekly calculations are bounded from Monday through the current local date, so future-dated records cannot prematurely complete a challenge.
- All metrics are derived from local records and existing history; no new persisted state or network service is introduced.
- Added regression tests for weekly boundaries, future-date exclusion, and the new learning metrics.


### Weekly report: learning actions

- The seven-day report now includes the number of spaced-review actions and resolved mistake notes, in addition to study time, planning, and practice outcomes.
- The action summary uses the actual completion history dates rather than counting items merely due during the period.
- Added date-window regression coverage; all reporting remains local and derived.


### Daily discovery: learning actions

- The rotating daily discovery pool now includes optional practice-recording, spaced-review, and mistake-resolution goals alongside study-time and subject goals.
- Daily progress uses only activity dated today; practice is counted from valid recorded outcomes and is not scored by accuracy.
- Existing daily event claim keys and rewards are reused; no new persistent state is added.
- Added regression coverage for daily event rotation and learning-based progress.

### Complete local-data inventory and backup prerequisites

A source-level inventory of the current persistence boundaries was completed on 2026-12-13:

- Primary application state: localStorage key `aster-data-v1`. The regular JSON export serializes only the in-memory `db` object; the restore path validates the JSON, applies defaults, and replaces the primary state. Import currently rejects files larger than 10 MiB.
- Photo archive: IndexedDB database `aster-photo-archive`, version 2. The active store is `photosById` (key path `id`); the legacy `photos` store remains in the database for migration compatibility. Photo blobs can be exported/imported through a standalone ZIP or packaged with app data in the full-backup ZIP.
- Auxiliary localStorage state: `aster-focus-timer-v1` (including a pending unsaved study record), `aster-data-repair-history-v1`, `aster-home-goal-labels-v1`, `aster-tutorial-seen`, `aster-tutorial-complete`, and date-keyed `aster-home-goals-YYYY-MM-DD`.
- Recovery material: raw recovery snapshots use the `aster-data-v1-recovery-<timestamp>` prefix; pre-repair snapshots use `aster-data-v1-pre-repair-<timestamp>` (with collision suffixes). These are separate localStorage entries and must not be mistaken for ordinary application records.
- Browser-managed notification permission and browser storage metadata are not ordinary application JSON. Any future export must clearly distinguish portable app data from browser/device permissions that cannot be restored by importing a file.

The regular JSON backup is not a complete device backup: it contains primary app data and validated auxiliary localStorage state, but excludes the photo database. The full-backup ZIP packages both storage domains with a versioned manifest, bounded payloads, validation before restore, transactional photo replacement, and compensating rollback across storage boundaries. Preserve compatibility with existing JSON backups and standalone photo ZIP archives. Do not delete recovery or pre-repair snapshots as part of export.

A separate audit also found and fixed an over-escaped ISO-date regular expression in daily-goal history pruning. The previous expression rejected valid `YYYY-MM-DD` suffixes, causing valid history keys to be treated as malformed during cleanup. A regression test now asserts that valid ISO dates pass and malformed dates fail.


### Recovery snapshot collision safety

- Recovery snapshots now choose a collision-free key when multiple preservation attempts occur within the same timestamp tick.
- The helper verifies that the exact raw payload can be read back before reporting success; missing storage APIs, blocked reads, and silent write failures return false.
- Added regression coverage proving existing snapshots are never overwritten and failed verification is reported.


### Service-worker cache failure regression coverage

- Added tests for Cache Storage open failures and runtime image-cache write failures.
- The expected invariant is that a successful network response is still returned when optional runtime caching is unavailable; caching must not become a page-load dependency.
- These are automated harness tests; browser lifecycle, iOS Safari, and real-device offline checks remain outstanding.


### Focus timer recovery and CI trigger coverage

- Added dedicated focus-timer regression tests for reload recovery (running becomes paused with elapsed time retained), malformed/negative stored state, storage write failures, and rollback when pausing cannot persist.
- Restored push-triggered quality-gate runs for `improve/**` and `foundation/**` branches so incremental PR branch commits receive direct regression feedback, not only pull-request event coverage.
- CI results for this commit are pending; test definitions are not treated as passing until Actions reports success.
### Phase 1 final hardening — 2026-12-13

- Every inline auxiliary localStorage write now routes through a verified batch helper. Tutorial completion writes its two flags atomically; home-goal labels and daily completion changes update the UI only after the stored value is verified.
- Primary repository writes now restore the exact previous raw snapshot when the write cannot be verified. If rollback cannot be verified, the repository reports a distinct rollback failure instead of claiming success.
- Normal JSON backup export now uses a versioned ASTER_BACKUP v2 envelope containing the primary app data and validated auxiliary local state (focus timer, repair history, tutorial flags, and home goals). Legacy root-level JSON backup imports remain supported.
- Backup restore snapshots current auxiliary keys first, replaces them as a batch, and rolls them back if primary restore fails. Normal backup export is blocked when the primary database could not be loaded, preventing a misleading empty backup from being produced.
- Photo archive data remains in IndexedDB, but a new full-backup ZIP packages the versioned app-data envelope, auxiliary settings, and photo blobs in one portable file. The legacy JSON backup and standalone photo ZIP remain supported.
- PWA updates now wait for explicit user approval. A waiting worker is activated only by the settings action; the page reloads after the new worker takes control. Offline navigation and cache-write isolation remain covered by Service Worker regression tests.
- Automated coverage was expanded for auxiliary write rollback, silent write detection, primary write rollback, backup envelope compatibility/validation, corrupted-state export protection, and explicit Service Worker update activation.
- Remaining release gates are real iPhone Safari validation, browser quota behavior under large real datasets/photo archives, and end-to-end offline update/restore checks on an actual device. Do not mark Phase 1 fully released until these pass.

### Backup restore ordering and focus-timer payload validation

- Backup restore now validates the selected file and obtains explicit confirmation before writing any auxiliary settings. Cancelling the confirmation leaves both application data and auxiliary localStorage state untouched.
- Auxiliary settings are snapshotted before mutation and rolled back when the primary-data save fails; rollback failure is surfaced in the persistence status rather than silently ignored.
- Versioned backup validation now checks the focus-timer state schema, allowed fields, elapsed-time bounds, running timestamps, and pending-record invariants instead of accepting any arbitrary object.
- Added regression coverage for confirmation-before-write ordering, restore rollback handling, and valid/invalid focus-timer payloads.


### Unified full-backup ZIP — 2026-12-13

- Added a single full-backup ZIP export containing ASTER_BACKUP v2 app data, validated auxiliary settings, a versioned photo manifest, and the photo blobs from IndexedDB.
- Added manifest validation for format/version, photo count, unique IDs and paths, basename-only names, supported image MIME types, per-photo limits, total archive limits, required files, and unexpected/missing payloads.
- Generated archive paths are numeric and independent of user filenames. Restore rejects traversal paths, duplicate identifiers, unsupported media, size mismatches, missing files, and oversized payloads before applying them.
- Full ZIP restore validates the complete payload and asks for confirmation before replacing photos. Primary data and auxiliary settings are written first; photo replacement is the final persistence step in one IndexedDB readwrite transaction. If that transaction fails, the prior photo set remains intact and primary/auxiliary writes are compensated. This avoids loading the old photo archive into memory just for rollback.
- Existing JSON backup import/export and the standalone photo ZIP workflow remain available for compatibility. JSON restore does not modify photos.
- Cross-store restore is not a truly atomic transaction: IndexedDB and localStorage cannot share one commit boundary. The implementation uses ordered writes and compensating rollback, and surfaces a warning if rollback cannot be verified.
- Automated tests cover manifest validation and restore/export ordering. Real iPhone Safari, quota pressure, large ZIP behavior, and end-to-end rollback still require device-level verification.

- Full-backup photo replacement now validates IDs and media types, normalizes legacy records with missing MIME metadata, and verifies the final key set inside the same IndexedDB readwrite transaction before commit. The app marks the restore committed immediately after that transaction completes, before any UI rendering can throw.
