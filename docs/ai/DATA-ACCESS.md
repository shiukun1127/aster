# ASTER Read-Only Data Access Layer

Status: deterministic read-model foundation. It is not yet connected to the browser UI, gateway, or an external AI provider.

## Source of truth

The current PWA stores its application database in browser \`localStorage\` under \`aster-data-v1\`. The in-memory application object is \`db\`, loaded by the existing \`load()\` function in \`index.html\`.

The read model is implemented in \`src/ai/aster-read-model.cjs\`:

\`buildReadOnlySnapshot(database, { today })\`

It is a pure transformation. It does not access browser storage, perform network requests, mutate the supplied database, or call an AI provider.

## Included data

The output contains only bounded, derived information:

- Lifetime and rolling seven-day study minutes and record counts.
- Subject-level study minutes for the current seven-day period.
- Per-day study totals, previous-week comparison, and study streaks.
- Experience and level derived using the existing ASTER formulas.
- Daily quest completion derived from current study records.
- Upcoming task/review counts and curriculum completion counts.
- The latest mock exam's date, score, percentage, and subject scores.

## Explicitly excluded data

The read model never copies:

- Study record content, memo text, or record identifiers.
- Daily report text or sleep/focus/motivation/condition fields.
- Task, review, mistake, curriculum, or mock-exam names and free-text notes.
- User identity, device identifiers, local storage keys, photo archive content, or authentication secrets.

The output includes a \`privacy\` descriptor documenting the minimization choices.

## Validation and limits

The builder rejects malformed dates, unknown subjects, invalid durations, duplicate record IDs, dangerous object keys, malformed optional rows, and oversized collections. It returns a recursively frozen snapshot.

The source database is never modified. The snapshot is a separate object containing only selected aggregates.

## Integration rules

1. Do not pass the complete \`db\` object to an AI model or provider.
2. Do not add a direct \`localStorage\` reader to the server gateway. Browser \`localStorage\` is not server-side storage.
3. Before browser integration, provide a browser-compatible build of the same deterministic read-model logic and test it against the Node implementation, or move the user's data to an authenticated server-side store with explicit consent.
4. The browser must refuse AI export when the existing \`dataLoadError\` recovery state is active.
5. Explain external processing and obtain explicit opt-in before sending any snapshot outside the device.
6. Send only the snapshot required by the selected agent/task, not every available section by default.
7. Keep the gateway token and provider API keys out of \`index.html\`, service-worker assets, and local storage.
8. Do not connect any write handler as part of this read-only integration. All mutations remain behind the existing proposal approval boundary.

## Tests

\`tests/ai-read-model.test.cjs\` covers aggregation, privacy exclusions, immutability, date handling, invalid input rejection, collection bounds, and empty-account behavior.

The read-model module is a foundation for a later integration; it is not evidence that AI model calls or browser-to-server data transfer are enabled.

## Per-agent least-privilege projections

`src/ai/agent-context.cjs` exports `selectAgentContext(snapshot, agent)`. It accepts only a validated read-only snapshot and one of the five registered agent names, then returns a recursively frozen, allowlisted projection:

| Agent | Permitted projection |
|---|---|
| ANALYST | Lifetime/current/previous study aggregates, streak, latest mock score aggregates |
| PLANNER | Current study distribution and upcoming task/review/mistake counts plus curriculum progress |
| TUTOR | Subject-level study aggregates and curriculum completion counts |
| GAME_MASTER | Current study aggregates and game/quest/event progress |
| ARCHIVIST | Coarse current-period subject aggregates, active days, and streak |

The projection deliberately excludes fields belonging to other agents. In particular, TUTOR and ARCHIVIST do not receive task details, game rewards, or mock-exam results. No projection includes raw record text, identifiers, or private notes.

This is a deterministic data-minimization boundary, not an authorization substitute. The caller must still authenticate the user, obtain explicit external-processing consent where applicable, validate the task, and enforce the existing approval boundary for all mutations. The projections are not yet wired into the live browser-to-gateway path.

## Additional tests

`tests/ai-agent-context.test.cjs` verifies the per-agent allowlists, absence of cross-agent sections and raw private text, immutability, and rejection of unknown agents or malformed snapshots.
## Browser-side local request bridge

`src/ai/browser-bridge.js` is loaded after the browser-compatible read model in `index.html` and precached by the service worker. It exposes `ASTERLocalAiBridge.createLocalAgentRequest(options)` for a future explicit user action.

The bridge requires the caller to pass the in-memory database, current local date, recovery-state flag, registered agent/task, request ID, and timestamp. It:

- Refuses to build a request when `dataLoadError` is true.
- Builds the read-only snapshot and the selected agent projection without changing the database.
- Enforces the registered agent/task pair and bounded JSON contract.
- Returns a deeply frozen request object.
- Performs no `localStorage` access, network request, provider call, or data write.

The bridge is available in the browser but is not yet wired to a visible AI control or the server gateway. This is intentional: no data is transmitted merely by loading the page. A later UI integration must be initiated by an explicit user action and must explain any external processing before sending data.

`src/ai/browser-bridge.cjs` is a Node wrapper around the same browser source. `tests/ai-browser-bridge.test.cjs` checks the Node/browser parity, recovery guard, task allowlist, privacy exclusions, immutability, and request validation.