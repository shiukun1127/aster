# ASTER Legacy Data Compatibility Audit

Date: 2026-12-13

## Scope and evidence

This audit traces the persisted data shape through historical `index.html` revisions in the repository. It does **not** use private user backups or production browser storage. The historical snapshots below are repository source snapshots; any test fixture derived from them must be labelled synthetic rather than presented as an actual user export.

The storage key observed in the inspected revisions is consistently `aster-data-v1`. The app therefore evolved primarily through additive changes to one persisted object, rather than through a sequence of explicitly versioned storage keys.

## Verified schema milestones

| Repository snapshot | Observed default data shape / change |
| --- | --- |
| `031c357cb48278a0e0f13fabedbf4116bbbe216c` (2026-12-11 10:12Z, initial app foundation) | `records`, `reports`, `bosses`, `claimed`, `goal`, `created`. |
| `067f6e00ed18aee13e4a7795547c5002684ce09a` (2026-12-11 11:16Z) | Same top-level defaults as the initial foundation; photo archive is introduced separately (IndexedDB), not as part of the main JSON data object. |
| `85ef6dc189a45fb30b6d4572f7dd7a01008db933` (2026-12-11 13:52Z) | Defaults now include `inventory` and `partyMembers` in addition to the original core collections. |
| `7bd4f811d883dab2350f9651f98058f6620408a1` (2026-12-11 23:23Z) | `homeBackground` appears in the default object. |
| `fb57b2d2835a44b6dcfb76667c35f4ef8ccf78c8` (2026-12-12 02:37Z) | `equipped` appears with the badge/cloak/title/head slots. |
| `66b6901062ff1cea8d31b29fd5e10b461f16f7fb` (2026-12-12 03:48Z) | Current-main-era snapshot has a substantially expanded object, including `studyTasks`, `equipped`, `partyMembers`, `homeBackground`, and other systems; the current implementation also handles story-read data and companion progression. |

## Compatibility implications

1. **Do not require every current field in a legacy import.** Earlier legitimate backups did not contain later-added fields such as `inventory`, `partyMembers`, `equipped`, `homeBackground`, or `studyTasks`.
2. **Preserve additive forward-compatible fields.** Unknown optional keys should remain intact when loading and re-saving, unless a deliberate migration explicitly transforms them.
3. **Keep storage key history explicit.** The inspected snapshots consistently use `aster-data-v1`; this is evidence of a stable key, not proof that every historical deployment used the same schema or that no uninspected branch differed.
4. **Treat the photo archive as a separate persistence domain.** The early app stored photo archive data outside the main JSON object, using IndexedDB. Main JSON backup compatibility must not imply that photos are included in that backup.
5. **Keep migration idempotent.** Reopening and re-saving an already migrated legacy object must not repeatedly alter it or lose user data.
6. **Never manufacture historical user backups.** A fixture assembled from a historical source snapshot is a synthetic compatibility fixture, not an authentic export. Authentic exports would be needed to validate real-world edge cases.

## Recommended compatibility test matrix

- Initial-core legacy object with only the original six default fields.
- Core object plus later additive progression fields.
- Object with absent optional fields (must receive safe defaults).
- Object with unknown optional fields (must preserve them).
- Legacy story-read representation and current story-read representation.
- Main JSON backup and photo IndexedDB archive tested as distinct persistence domains.
- Repeated load / migrate / save / reload cycle (must be idempotent).

## Limits

This repository history can establish the shapes represented by committed source defaults and import logic. It cannot establish the exact contents of any user's browser storage, the exact JSON exported by every deployed build, or whether a user has old backups from code not represented in the inspected history. Real backup samples, with personal data removed, would improve confidence before broad migration guarantees are made.

## Backup and restore hardening follow-up

The current app keeps the photo archive in IndexedDB, separate from the main JSON state in localStorage. The JSON backup therefore does not include photos. The settings UI now states this explicitly and provides a separate ZIP export for the photo archive. ZIP export skips invalid empty entries, sanitizes filenames, and de-duplicates case-insensitive filename collisions so a later import does not silently overwrite same-named photos.

Legacy `storyRead` migration is now shared by local-state loading and JSON backup import. If a legacy object-shaped `storyRead` is present alongside a malformed `archiveStoryRead` value, migration rejects the payload and preserves the original raw JSON for recovery instead of replacing the malformed archive value with an empty object.
