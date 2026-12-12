# ASTER Development Guide

## Local verification

ASTER is a static HTML/CSS/JavaScript application. The regression suite uses the Node.js built-in test runner and does not require third-party packages.

```sh
npm test
```

Use Node.js 22 or newer.

## Change-safety rules

1. Preserve existing user data and backward compatibility unless a migration is explicitly designed and tested.
2. Never silently replace malformed or unreadable user data with defaults during a destructive write.
3. Validate imported data before applying it; preserve the current data until the replacement is fully validated.
4. Keep LocalStorage data and IndexedDB photo-archive data clearly distinguished in backup/export UX.
5. Treat IndexedDB transaction completion—not an individual request's success—as the commit boundary.
6. Keep Service Worker cache names under the `aster-shell-` prefix. Activation may delete obsolete caches with that prefix only.
7. Bump the shell cache version whenever a cached application asset changes.
8. A cache write failure must not turn a successful network response into a failed page load.
9. Add regression tests for every bug fix and every change to persistence, backup, restore, rewards, progression, or offline behavior.
10. Keep changes narrow. Avoid mixing major UI redesigns with persistence or architecture migrations.
11. Keep opportunistic external-image caching bounded and separate from the application shell.
12. Check browser storage estimates before bulk photo imports; keep per-file and per-batch limits and preserve the existing archive when quota is reached.
13. Keep runtime-critical third-party libraries version-pinned under `vendor/`, include their license notices, and precache them for offline use.

## Pull request checklist

- [ ] `npm test` passes.
- [ ] Existing home screen and navigation remain intact.
- [ ] Existing user data remains readable.
- [ ] Backup and restore behavior is checked when data formats change.
- [ ] Service Worker cache version is updated when shell assets change.
- [ ] Offline navigation and cache cleanup are checked when Service Worker behavior changes.
- [ ] The PR explains risk, compatibility, and manual device checks still required.

## Verification limits

Node-based tests are necessary but do not replace real-device checks. Before a release that changes navigation, storage, or PWA behavior, also verify on iOS Safari and an installed home-screen PWA, including offline startup and backup/restore.
