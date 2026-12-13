# ASTER Data Storage Inventory (2026-12-13)

## Purpose and status

This document records the storage surfaces visible in the current main-branch source. It is a source-level inventory for the account-scoped persistence design in Issue #95, not an implementation of authentication, cloud sync, or migration.

Do not infer that data is backed up or synchronized merely because it is persisted locally. The current product remains browser/device-local.

## Confirmed storage surfaces

| Surface | Identifier | Data / role | Current boundary | Backup status |
|---|---|---|---|---|
| Main application state | localStorage key `aster-data-v1` | Main app database: study records, reports, goals, tasks, reviews and review history, mistakes, curricula/units, mock exams and targets, progression/rewards, inventory/equipment, party/companion/story progress and other fields in the app state | Browser origin + browser profile; no account identity | Included in the app's JSON backup/restore path (confirm exact schema/version compatibility before relying on it) |
| Photo archive | IndexedDB database `aster-photo-archive`, object store `photos`, keyPath `name` | Imported photo Blobs and metadata (`name`, `blob`, `type`, `addedAt`) | Browser origin + browser profile; separate from main app state | README describes a separate photo archive; ordinary JSON backup is not a combined photo archive |
| Home goal labels | localStorage key `aster-home-goal-labels-v1` | User-customized names for the three home goals | Device/browser-local; separate from main app state | Not represented in the main app database; do not assume JSON backup includes it |
| Daily home goal checks | localStorage keys `aster-home-goals-YYYY-MM-DD` | Three daily home goal completion indices, keyed by local date | Device/browser-local; separate key per date | Not represented in the main app database; do not assume JSON backup includes it |
| Focus timer | localStorage key `aster-focus-timer-v1` | Timer status, elapsed milliseconds, start timestamp, optional subject/content | Device/browser-local transient state | Not a study record; timer completion only populates the record form for user confirmation |
| Tutorial state | localStorage keys `aster-tutorial-seen`, `aster-tutorial-complete` | Tutorial visibility/completion flags | Device/browser-local UI state | Not represented in the main app database |

## Key implementation observations

- The main state key is declared as `KEY='aster-data-v1'`.
- The current main-branch `load()` uses JSON.parse and a shallow merge with defaults. It does not, in that implementation, run the full backup-import schema validator on the normal load path.
- The current main-branch `save()` serializes the in-memory main database to localStorage and returns false on write failure. It does not, in that implementation, detect a newer value written by another tab before overwriting it.
- The photo archive is opened independently through IndexedDB and is loaded separately from the main database.
- Home goal labels and daily checks write directly to their own localStorage keys, outside the main database.
- The focus timer is separate from the main database and must remain distinct from earned study records. Finishing the timer pre-fills the study form; the user still confirms and saves a record.
- Tutorial flags are separate localStorage entries.

These observations describe main at the time of this inventory. Open PRs may improve some behavior but are not considered shipped until merged.

## Account-scoped data classification proposal

This is a proposal for design review, not a decision already implemented.

### Candidate account-owned data

- Main study and learning state: study records, daily reports, plans, review items/history, mistakes, curricula/units, mock results/targets.
- RPG progression derived from or associated with learning: EXP/level, rewards, achievements, currency, inventory/equipment, quests, party, bonds, story progress/read markers.
- User-authored preferences that should follow the user across devices, if the user opts in: home goal labels and selected appearance settings.

### Candidate device-local or ephemeral data

- In-progress focus timer state. Decide explicitly whether it should sync, remain device-local, or sync only as a resumable session with conflict rules.
- Tutorial seen/completed flags may be account-level for consistent onboarding, but should not silently migrate without being listed in the migration preview.
- Browser caches, object URLs, service-worker caches, notification permission and other browser capabilities are not user-owned cloud records.

### Separate decision required: photo archive

Do not silently include photo Blobs in account sync. Decide separately on:
- Whether photos are synced at all.
- Per-file and total storage limits.
- Upload/download bandwidth and offline behavior.
- Duplicate naming collisions (the current store uses filename as keyPath).
- Delete propagation, retention and restore semantics.
- Export/import format and whether photo archives are part of a full account export.

## Required account-boundary rules

1. Use an immutable authenticated user ID as the server-side owner key. Never trust a client-supplied owner ID for authorization.
2. Enforce ownership on the server/database for every account-owned row and object; client filtering alone is insufficient.
3. On sign-out or account switch, clear or namespace all in-memory state, localStorage keys, IndexedDB records, pending sync queues and caches that could reveal the previous account's data.
4. A local-only user must remain able to use ASTER without creating an account.
5. Cloud migration must be opt-in, preview exactly which records and media will move, and preserve the original local data until verified success.
6. Sync writes need stable record IDs, idempotency, schema versions and explicit conflict behavior.
7. Export and delete must cover all account-owned data, including separate media storage if media sync is later enabled.

## Migration and verification checklist

- [ ] Inventory every storage key, IndexedDB database/store, service-worker cache and future sync queue.
- [ ] Mark each field as account-owned, device-local, derived/cache, or media.
- [ ] Document current JSON backup coverage and exclusions in the UI.
- [ ] Add fixtures for legacy main-state and backup versions before changing schema.
- [ ] Test two accounts in one browser profile and verify no cross-account reads after switching.
- [ ] Test the same account on two devices and verify sync and conflict behavior.
- [ ] Test offline edits, retry, duplicate delivery and interrupted migration.
- [ ] Test sign-out while offline and ensure queued writes cannot be attributed to the next account.
- [ ] Test export, restore and deletion across main state and any synced media.
- [ ] Verify on iPhone Safari/PWA; desktop unit tests alone are not device acceptance.

## Source references

- README.md: local-only data statement, JSON backup/restore and separate local photo archive.
- index.html: main key declaration, load/save, photo IndexedDB open/store/import/export functions, home goal keys, focus timer key and tutorial flags.
- Issue #95: account-scoped persistence and cross-device sync design.

## Explicit limitations

This inventory is based on source inspection of main. It does not prove runtime behavior on every browser, enumerate every browser-managed cache implementation detail, or establish that a complete account export/delete feature exists. Re-run the inventory whenever storage code changes.
