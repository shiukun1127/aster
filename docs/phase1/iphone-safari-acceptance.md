# Phase 1 — iPhone Safari acceptance checklist

This checklist is the remaining physical-device gate for ASTER Phase 1. Automated tests cannot replace these checks. Record the iPhone model, iOS version, test date, and each result before marking the gate complete.

## Test setup
- Deploy the exact candidate commit to the normal HTTPS test URL.
- Use Safari (not an in-app browser).
- Record iPhone model, iOS version, and candidate commit SHA.
- Keep one known-good JSON backup and one complete-backup ZIP outside the device before destructive restore tests.

## 1. Install and launch
- [ ] Open the HTTPS app in Safari.
- [ ] Add ASTER to the Home Screen and launch the installed web app.
- [ ] Confirm the app shell, styles, navigation, and primary screens render without horizontal overflow.
- [ ] Navigate between HOME, STUDY, party/companion, and settings; confirm no blank or stuck screen.

## 2. Persistence and recovery
- [ ] Create a study record, daily report, mock result, task, review item, and mistake note.
- [ ] Close and relaunch ASTER; confirm each item remains.
- [ ] Export the JSON backup and confirm the downloaded file exists and is non-empty.
- [ ] Export the complete-backup ZIP and confirm it contains the app backup and photo manifest.
- [ ] If photos are available, confirm photo entries are present in the ZIP.
- [ ] Restore the complete ZIP after confirming a separate copy exists; confirm records, settings, and photos return.
- [ ] Select an invalid or damaged ZIP; confirm restore is rejected and existing records/photos remain unchanged.
- [ ] Confirm the photo-only ZIP import/export still works independently.

## 3. PWA update lifecycle
- [ ] Launch a previously installed version while online.
- [ ] Deploy/open a newer candidate while keeping the installed app available.
- [ ] Wait for the update-ready prompt; confirm it appears only when a waiting worker is available.
- [ ] Apply the update; confirm the app reloads once and opens the new version.
- [ ] Reopen ASTER; confirm the update prompt does not loop or reappear for the same version.

## 4. Offline shell
- [ ] While online, open every primary screen once so the application shell is cached.
- [ ] Enable Airplane Mode and relaunch ASTER from the Home Screen.
- [ ] Confirm the app shell, styles, scripts, navigation, and locally stored study data remain usable.
- [ ] Confirm a missing optional image does not prevent the app from starting.
- [ ] Restore connectivity and confirm the app recovers without duplicate records or lost edits.

## 5. Storage and multi-tab resilience
- [ ] Where practical, test with low available device storage; confirm a failed save/export/import reports the failure clearly and does not claim success.
- [ ] Open ASTER in two Safari tabs, change separate records, and confirm conflict handling does not silently overwrite either side.
- [ ] Confirm a failed photo transaction does not clear the previous photo archive.

## Acceptance record

| Check | Result | Notes |
|---|---|---|
| Install and launch | Pending | |
| Mobile layout | Pending | |
| Persistence and JSON backup | Pending | |
| Complete ZIP backup and restore | Pending | |
| PWA update prompt/reload | Pending | |
| Offline application shell | Pending | |
| Storage failure handling | Pending | |
| Multi-tab conflict handling | Pending | |

Do not mark Phase 1 fully complete until the device checks above have been run on a real iPhone Safari installation.