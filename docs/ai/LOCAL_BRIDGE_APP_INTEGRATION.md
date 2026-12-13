# ASTER Local AI Bridge — App Shell Integration

Date: 2026-12-13

## Dependency and scope

This is a stacked integration change based on foundation PR #91
(`fix/persistence-safety-20261213`). It must be merged only after the persistence
loader/recovery contract in that PR is available.

The bridge is local-only. It creates a bounded request envelope from the current
in-memory ASTER database and a minimized per-agent read model. It does not call
`fetch`, a provider, a server, or browser storage. No API key or credential is
used or included.

## Browser integration

The app loads, in order, before its main inline script:

1. `src/ai/agents.js` — the single browser/CommonJS agent-task registry.
2. `src/ai/aster-read-model.js`
3. `src/ai/browser-bridge.js`

The app then exposes:

```js
window.ASTERLocalAi.createLocalAgentRequest(
  'ANALYST',
  'study.analyze',
  'req_20261213_0001',
  { locale: 'ja-JP' }
);
```

The request ID is supplied by the caller and must be a safe 1–100 character
identifier. The bridge uses the current app database and local date.

## Safety gates

- If the foundation loader marks `storageRecoveryRequired`, request creation is
  rejected. The bridge is never called with a hard-coded healthy-state flag.
- If a stale-tab storage conflict is detected, request creation is rejected until
  the user reloads the current data.
- Agent/task authorization is checked against the shared five-agent registry; browser and Node adapters consume the same canonical task definitions.
- The request includes only the selected agent's minimized context, bounded
  constraints, a schema version, request ID, and timestamp.
- Source database state is not mutated.
- This local bridge does not imply external AI consent. Any future provider call
  must separately implement explicit per-user opt-in and revocation, server-side
  identity authorization, and the security requirements tracked in Issue #80.

## PWA behavior

The service-worker shell cache is bumped to `aster-shell-v78` and precaches the
shared agent registry and both local AI modules. The existing activation rule still deletes only obsolete
`aster-shell-*` caches; unrelated app/user caches remain untouched.

## Verification

The added tests cover script load order, request construction, note minimization,
source immutability, recovery/conflict refusal, task authorization, and service
worker precaching. A successful Node CI run verifies these automated tests only;
it does not establish iPhone Safari runtime behavior or any external AI feature.
