# ASTER Functional Gap Audit — 2026-12-13

Baseline: `main` at `b4e37b8d372153134023b1061025912a380dd586`.
Scope: product behavior and user-facing reliability, not a speculative redesign.
Method: inspect the main-branch source tree, README, package scripts, test inventory, current open issues and PR stack. Findings below distinguish confirmed source observations from product recommendations.

## Executive summary

ASTER already has a substantial study loop: records, focus timer, daily tasks, reviews, curricula, mistakes, mock results/targets, weekly reporting, achievements, party/bonds, stories, quests, map, photo archive, JSON backup, and PWA shell.

The biggest current risk is not a shortage of feature ideas. It is that the visible product has grown faster than the verified mainline engineering baseline. Main still has a single large `index.html` (296,084 characters in this audit), 160 declared functions, and 137 inline event-handler attributes. The main-branch test inventory contains only `tests/service-worker.test.cjs`, while `npm test` runs Node's test discovery. Many feature-rich PRs are open or stacked and are not yet part of main.

Do not add another large feature before verifying the current core study journey and safely integrating the existing PR stack.

## Confirmed current functionality

- Study records with subject, content, date, minutes, difficulty and optional memo.
- Focus timer with start, pause, resume, persisted elapsed time, and manual transfer into the record form.
- Daily study tasks with completion, deletion, and transfer into a record form.
- Spaced review schedule with due dates and completion history.
- Curriculum/unit progress and subject learning-time summaries.
- Mistake notebook and mock score/target tracking.
- Weekly report, calendar, streak, achievements and progression.
- Party selection, companion bonds, fixed dialogue, stories, quests, map and collections.
- Local JSON backup/restore; photo archive uses a separate IndexedDB store/export flow.
- Browser notification permission and test-notification controls.

## Verified gaps and risks

### P0 — Persistence and recovery are not consistently verified at the application boundary

Source observations:
- `load()` parses the localStorage payload and shallow-merges it with defaults. Parse failure falls back to a blank state, but the normal load path does not visibly run the same full schema validation used by backup import.
- `save()` returns a boolean and shows a toast on failure. The source contains many feature-level mutation paths; each must be checked to ensure it rolls back in-memory state and does not announce success after a failed write.
- The current main test inventory has no direct tests for the study record, timer, task, review, curriculum, mock, reward, or restore journeys.
- The target Core architecture document describes stronger storage abstractions and modules, but those modules are not present in the current main tree. Treat that document as a proposal or branch-specific work until the corresponding code is merged.

Required work:
1. Inventory every mutation and its save-result handling.
2. Validate local persisted state before rendering; malformed data must be quarantined/recoverable, never silently replaced with blank defaults.
3. Define a consistent commit/rollback contract and user-visible save state.
4. Add quota/write-failure and interrupted-restore tests.
5. Define multi-tab conflict behavior so one tab cannot silently overwrite newer data from another.
6. Preserve old payloads and backups with fixtures before changing storage format.

### P0 — Mainline/PR-stack drift creates feature-availability ambiguity

The open PR list includes work for companion profiles and artwork, home layout, encyclopedia search, story scene architecture, world atlas, intelligence/review outcomes, asset manifests, image pipeline and PWA dependencies. Several are intentionally stacked.

Required work:
- Maintain a merge/dependency graph with exact head/base SHAs.
- Identify which user-visible capabilities exist on main versus only on a PR branch.
- Run checks on the final cumulative stack, not only isolated PR heads.
- Do not describe a capability as shipped until its changes are in main and the main deployment has been verified.
- Resolve stale base branches and CI trigger gaps without force-merging unrelated work.

### P1 — Weekly report omits a metric already calculated

In `renderWeeklyReport()`, the report filters review records by their current `dueDate`, calculates `revDone` from the terminal `completed` flag, but renders neither value. This does not count review actions completed during the period: `completeReview()` appends each action to `history` and usually moves the current `dueDate` forward. The report therefore cannot infer completed review actions from the current due date or terminal completion flag.

Expected behavior:
- Show reviews completed / reviews due or registered in the period, with clear labels.
- Define whether the denominator means due during the period or created during the period; do not mix the two.
- Add fixtures for zero reviews, all completed, none completed, overdue items, and date-boundary behavior.

This is a small, concrete UX defect and a good first user-facing fix after a test harness exists.

### P1 — Reminder capability is permission-only, not a study reminder workflow

The current source exposes notification permission status and a test notification. No user-configurable reminder schedule, quiet hours, timezone behavior, or reliable delivery contract is evident in the current main implementation.

A safe local-first design should:
- Be opt-in and disabled by default.
- Let users choose reminder time and days, plus quiet hours.
- Explain browser/PWA limitations and that a closed browser may not deliver local reminders.
- Never send study content or personal data to a server.
- Avoid guilt-based or excessive reminders; allow pause/disable.
- Handle timezone and daylight-saving changes.
- Be tested for denied permission, unsupported browsers, app not open, and schedule edits.

Do not promise reliable background delivery until the platform mechanism is implemented and verified on target iPhones.

### P1 — Focus timer needs a complete lifecycle regression matrix

The timer stores elapsed state and resumes in a paused state after reload. The user-facing flow still needs automated checks for:
- Refresh while running or paused.
- System clock changes and long suspension.
- App background/foreground transitions on iOS.
- Finish at sub-minute duration and boundary rounding.
- Form edits after timer finish.
- Duplicate submission prevention.
- Save failure after timer completion.
- Multiple tabs and stale timer state.

The timer must never silently turn elapsed time into a study record or reward; the current manual confirmation flow should be preserved.

### P1 — Backup coverage needs an explicit product contract

The README and source separate photo archive data from ordinary JSON backup. The backup UI should clearly show what is and is not included, with counts and timestamp before export/restore. A combined archive may be considered later, but only with a versioned format and recovery tests.

### P2 — Mobile accessibility and interaction consistency need measurable acceptance

The parent roadmap already tracks this area. Convert the broad requirement into testable checks:
- VoiceOver labels and logical focus order for dialogs, navigation, timer, forms, charts and custom controls.
- Keyboard access and visible focus for non-touch users.
- Text zoom without clipped controls.
- Contrast checks for muted text, status colors and small metadata.
- Reduced-motion preference honored across transitions and reward effects.
- Safe-area, narrow-screen and landscape layout checks.
- Touch target minimums and no hover-only information.

Do not create another duplicate backlog item; attach these criteria to the existing parent roadmap or its implementation PR.

## Product recommendations (not yet confirmed defects)

- Add a "today at a glance" view that separates planned, completed, due reviews, and actual recorded study.
- Let users distinguish a task planned, attempted, completed, and actually recorded. These are different states.
- Make study insights explain their inputs and date range; never infer mastery from time alone.
- Provide a calm recovery state for missed plans instead of a streak-loss or shame loop.
- Keep rewards transparent and decoupled from excessive daily study duration.
- Make companion dialogue context-sensitive without allowing it to invent study facts or alter saved state.
- Keep all external AI processing off until explicit, understandable consent is granted.

## Recommended execution order

1. Stabilize and merge the existing quality/data foundation only after CI and regression evidence.
2. Audit save-result handling and local-state validation; add failure-path tests.
3. Add a focused core journey test harness (record → plan → review → report → backup/restore).
4. Fix weekly report review-completion visibility.
5. Define and test timer lifecycle behavior on mobile.
6. Design opt-in local reminders with honest platform limitations.
7. Apply measurable accessibility checks across the main navigation and high-frequency flows.
8. Resume larger game feature development once the existing PR stack is coherent.

## Explicit limitations of this audit

- No iPhone device or Safari runtime was available; no real-device claim is made.
- This audit did not run the application interactively.
- Findings are based on the inspected main-branch source and visible PR/issue metadata. Open PR code is not treated as shipped.
- No production data, user backup, or personal study record was accessed.


## Follow-up source-level mutation audit

A second pass enumerated functions containing `save()` in current main. Several paths call `save()` but do not branch on its boolean result before rendering success, awarding feedback, or clearing in-memory state. Confirmed examples include:

- `setHomeBackground()`
- `buyItem()`, `drawGacha()`, `claimTreasure()`
- `openStory()`, `openArchiveEpisode()`, `openCompanionStory()`
- `togglePartyMember()`, `chooseCompanion()`, `homePartyTalk()`
- `deleteRecord()` and the study-record form submit handler
- `questClaim()`, `claimWeeklyEvent()`, `claimDailyEvent()`
- `saveGoal()`
- `deleteReport()`, report edit form, boss-result form, `deleteBoss()`
- `clearData()`

This is a confirmed source-level risk, not a claim that every operation will fail in normal conditions. If storage fails, some paths still update UI or show success. In particular, `clearData()` can leave in-memory state blank even if the write fails. Several newer study-tool handlers explicitly restore prior state when `save()` returns false, showing a safer pattern already exists.

### Required audit method

For every mutation:
1. Capture the previous value or construct a candidate copy.
2. Attempt persistence.
3. On failure, restore previous in-memory state and stop.
4. Only after success, re-render, show success feedback, send notifications, or grant progression.
5. Add a focused failure-injection test for the operation.

Do not mass-edit all callers in one patch. Convert small groups with focused tests and keep reward/record/backup invariants explicit.
