# ASTER Platform Integration Contract

> Status: draft integration contract for review.
> Baseline: `main` at `206652d9a065a2b75e343990f37b8a721b0ae19b` (2026-12-13).
> Tracking: Issue #125. This document coordinates existing work; it does not declare branch-only features shipped.

## 1. Purpose and operating rules

ASTER is one product with multiple workstreams. Each workstream may implement its own feature, but shared contracts must remain stable.

1. Main is the only baseline for claims about shipped behavior.
2. An open PR is proposed work, not shipped functionality. A successful check on an earlier commit does not verify the current PR head.
3. Preserve local-first operation and existing user data. No team may silently change another team's persisted fields or IDs.
4. Prefer additive, versioned contracts and compatibility adapters over broad rewrites.
5. A feature is complete only when its implementation, automated tests, integration tests, and required device checks are recorded.
6. Never claim iOS/PWA, offline, accessibility, account isolation, or cross-device behavior without the corresponding verification.

## 2. Ownership boundaries

| Layer | Owns | Must not own |
| --- | --- | --- |
| App shell | App startup, global navigation, page lifecycle, shared layout frame, global error surface | Feature-specific business rules or authoritative user data |
| Platform/Core | Persistence boundary, schema validation, migrations, backup/restore coordination, diagnostics, shared IDs and contracts | Feature presentation or automatic product decisions |
| PWA runtime | Manifest, Service Worker, shell cache, offline fallback, install/update behavior | User-data deletion or feature-specific state |
| Feature modules | Study, curriculum, review, RPG, story, companion, search and calendar behavior within declared data ownership | Directly changing unrelated collections or global navigation contracts |
| AI task layer | Explainable suggestions and task assistance through approved context contracts | Silent writes, provider secrets in the client, unconsented external processing |
| Companion persona layer | Character-specific voice, reactions and story context | Acting as task agents or gaining unrestricted access to study records |
| Quality gate | Contract tests, regression suite, CI status and release evidence | Treating static inspection as browser/device verification |

### 2.1 Single ownership for shared concerns

- Navigation labels, destinations and active-state behavior have one app-shell owner.
- Persisted collection ownership and validation rules are declared in the Core/data inventory.
- Global preferences have one settings contract; feature screens consume preferences instead of inventing parallel toggles.
- Cache version and precache entries are changed through the PWA owner and tested with the Service Worker suite.
- Character IDs, story IDs and approved asset IDs are stable identifiers; display names and filenames are not identifiers.

## 3. Cross-team contracts

### 3.1 Navigation and page lifecycle

- Every top-level destination is registered in one navigation map with a stable route/page ID, visible label, accessible name and owner.
- Feature modules request navigation through the shared navigation interface; they do not create competing global navigation bars.
- Page entry/exit must be idempotent. Re-entering a page must not duplicate listeners, timers, observers or background work.
- Deep links and restored navigation must fall back to a valid page when a destination is unavailable.
- Back, close and cancel actions must preserve unsaved form state or clearly ask before discarding it.
- Any embedded shortcut rail (including the home-scene navigation) is a presentation alias, not a second route registry. Its destination IDs and labels must map to the same shared navigation definitions as the global bar.
- When two navigation surfaces are intentionally visible together, the current destination, selected/pressed state, accessible names and route availability must remain synchronized. Otherwise, hide the redundant surface at the relevant viewport/page state.
- Navigation landmarks must have distinguishable accessible labels when more than one is present; repeated icon artwork must not create duplicate or misleading screen-reader announcements.
- The main HTML currently contains both the home-scene `.aster-v4-bottom` and the fixed `.nav.aster-image-nav`. The shared `go(id)` updates active state only for `.nav button`; the home-scene buttons have no `data-page` state. This is a concrete integration check for the existing navigation work (#14/#37), not a request to create a parallel navigation implementation.

### 3.2 UI and accessibility

- Mobile-first layout; respect `env(safe-area-inset-*)` and the on-screen keyboard.
- Shared design tokens define color, typography, spacing, radius, elevation, focus and motion. Feature-specific accents may extend tokens but must not redefine global semantics.
- Interactive controls require an accessible name, visible focus, keyboard operation where applicable, and a practical touch target.
- Do not communicate state by color alone.
- Honor `prefers-reduced-motion`; user preference must be able to reduce nonessential motion without hiding information.
- Text enlargement and narrow viewports must not cause clipped controls or horizontal overflow in core journeys.
- Decorative images use empty alternative text; meaningful images need purpose-based alternative text. Buttons must retain accessible text even when image-based.

### 3.3 Persistence and data ownership

- Feature code uses the current shared persistence boundary; new code must not introduce ad-hoc storage keys for data already owned by the Core.
- Each persisted collection declares: owner, stable ID rule, schema/validator, migration policy, backup inclusion, and deletion behavior.
- A save operation has an explicit success/failure result. UI success, notifications, rewards and navigation that depend on a write occur only after commit.
- On failure, in-memory state and visible UI return to the last committed state; preserve the user's attempted input when safe.
- localStorage and IndexedDB are separate stores and are not one atomic transaction. Cross-store workflows require an explicit recovery/compensation strategy.
- Unknown fields are preserved unless a reviewed migration explicitly transforms them.
- No account or cloud sync is implied by local persistence. Account isolation and synchronization remain governed by Issue #95.

### 3.4 AI and external processing

- The five task agents and twelve companion personas are separate product layers with separate prompts, permissions, tests and user-facing identities.
- AI context is read-only and minimized. Each context field must have an owner and a reason it is needed.
- Local-only behavior is the default. External processing requires clear, explicit, revocable user consent before any user data is sent.
- Provider credentials remain server-side; never embed secrets in HTML, JavaScript, source maps, logs or client configuration.
- AI output is a proposal. Study records, schedules, goals, rewards, progression, story flags and backups change only after a user-confirmed action through normal validated application flows.
- Every AI operation needs bounded input/output, timeout, quota/rate limit, safe failure behavior and a non-AI fallback.
- Persona output must be grounded in approved character data; task-agent instructions must never be treated as character canon.

### 3.5 PWA and offline behavior

- Service Worker cache names use the `aster-shell-` prefix. Activation may delete obsolete ASTER shell caches only.
- Any change to a cached shell asset increments the shell cache version and updates its regression fixture.
- Precache only required, locally hosted, versioned assets. Optional images may be runtime-cached with bounded failure behavior; cache failure must not discard a successful network response.
- The offline shell must remain usable without remote fonts, CDN libraries, AI providers or GitHub attachment availability.
- A missing optional asset must render a deliberate fallback and must not block navigation or study-record access.
- Updates must not strand users on a mixed shell. New modules and their cache version must be deployed together.
- Do not claim that all imagery is offline-ready until every required runtime image has a local source and an offline test.

### 3.6 Errors, loading and feedback

- Use consistent loading, empty, success, warning and recoverable-error states.
- Errors explain what was not saved or loaded and provide a safe next action without exposing raw personal data.
- Avoid duplicate toasts/dialogs for one operation. A retry must be safe or explicitly guarded against duplicate effects.
- Diagnostics are privacy-safe by default; study text, scores, private messages and character conversations are not uploaded automatically.

## 4. Integration workflow

1. Identify the owning workstream and existing Issue/PR before changing files.
2. Base new branches on the latest relevant parent branch; record stacked-PR dependencies explicitly.
3. Keep PRs narrow and declare changed files, data/schema impact, cache impact and compatibility impact.
4. Run the focused tests and the full `npm test` suite on the exact PR head.
5. For stacked PRs, verify the complete dependency chain and ensure CI actually runs against the intended base.
6. Review the diff for duplicate handlers, duplicate navigation, conflicting IDs, duplicated settings, stale cache fixtures and direct storage access.
7. Record manual checks separately: iOS Safari, installed iOS PWA, Android/browser where supported, offline startup, keyboard/focus and restore flows.
8. Keep PRs Draft until automated and required manual checks are complete. Never infer merge readiness from a green check on a parent branch.

## 5. Release gate

A cross-cutting change is not release-ready until all applicable items are true:

- [ ] Ownership and dependencies are documented.
- [ ] Existing IDs, data formats and backup compatibility are preserved or migrated with tests.
- [ ] Focused tests and full `npm test` pass on the exact final commit.
- [ ] Service Worker cache version and precache fixture are synchronized when needed.
- [ ] Offline behavior is verified for any changed shell or asset path.
- [ ] Mobile layout, safe areas, touch controls and keyboard behavior are verified when UI changes.
- [ ] Accessibility and reduced-motion behavior are verified when shared UI changes.
- [ ] Consent, data minimization and server-side secret handling are verified when AI/network behavior changes.
- [ ] Unverified items are explicitly listed; no completion claim exceeds the evidence.

## 6. Existing work map (avoid duplicate implementation)

| Concern | Existing tracking | Integration rule |
| --- | --- | --- |
| Core persistence and recovery | #83, #95, PR #91 and related rollback PRs | Core owns commit semantics; feature PRs must preserve them |
| AI foundation | #80, PR #81 | Port from current main in stages; do not merge the divergent AI branch wholesale |
| PWA/offline assets | #13, #34, PR #45, #66–#68 | PWA owner controls cache version, local asset readiness and stacked CI |
| Modularization | #35, architecture proposal | Extract modules incrementally; no broad rewrite mixed with feature work |
| Accessibility/preferences | #119 | One shared preference contract; feature modules consume it |
| Global search | #116 | Local-only initial search; use stable IDs and current navigation destinations |
| Creative integration | #90, #82, PR #87 | Keep canon, proposals, asset availability and runtime eligibility distinct |
| Story data/playback | #28, #29–#31, #94 | Preserve legacy IDs/read-state and honor branch dependencies |
| Quality and browser journeys | #114, #68 | Exact-head CI plus real-browser/device verification |

## 7. Verified baseline and open limitations (2026-12-13)

Verified from `main`:
- Static HTML/CSS/JavaScript app; no build step is declared in `package.json`.
- Node.js 22+ and `npm test` are the documented regression path.
- `sw.js` uses shell cache `aster-shell-v77` and precaches the app shell plus two local image assets.
- `manifest.json` declares standalone display and portrait orientation.
- README states that primary study data is localStorage-based and does not automatically sync across devices.

Not verified from this audit:
- iOS Safari or installed-PWA behavior on physical devices.
- Complete offline availability of all images and optional libraries.
- Cross-device/account sync, server AI execution, or external provider connectivity.
- Runtime completeness of features existing only on open branches/PRs.
- The current failed story playback CI run; its owning story workstream must diagnose and rerun it on the latest head.

This document is a coordination contract, not proof that the listed platform capabilities are already implemented.


## 8. Cross-PR reconciliation notes (2026-12-13)

These observations are based on the live PR metadata and the current `main` tree. They are coordination findings, not merge approvals.

### AI foundation
- PR #81 currently adds only `docs/AI_FOUNDATION_INTEGRATION_PLAN.md`; it does not port or enable AI runtime code.
- Its audit document records a baseline of `b4e37b8d372153134023b1061025912a380dd586`, while current `main` is `206652d9a065a2b75e343990f37b8a721b0ae19b`. Re-run the inventory and branch-divergence comparison against current main before using its file-level port plan.
- Issue #80 remains the owner for the actual staged AI integration. Keep PR #81 documentation-only unless its owner explicitly expands scope.

### PWA and offline dependencies
- PR #63 is merged (2026-12-12). Current main already contains its ASTER-only cache cleanup baseline: `sw.js` deletes obsolete caches only when their names start with `aster-shell-`. PR #13 remains open but overlaps this merged foundation; review its remaining diff against current main before treating it as a separate required change.
- PR #68 changes the same quality workflow. Integrate its stacked-PR trigger on top of the merged #63 workflow and verify the final workflow file once, rather than accepting competing copies.
- PR #45 is the active JSZip vendoring proposal, stacked on PR #42. It includes the local JSZip bundle, license/source notices, Service Worker precache update and ZIP round-trip tests. It is not in current main, which still references the JSZip CDN and uses shell cache v77. Keep #34 open until the exact final chain is tested and iOS/PWA offline behavior is checked.
- PR #44 is closed and should not be treated as the active JSZip delivery path. PR #11 is a separate broad stability/modularization branch; avoid duplicating its changes or assuming that its branch state is already in main.
- PRs #66 and #67 are inventory/test-only and stacked on the companion-art source-audit line. Their planned image paths are not runtime assets. Do not switch any image URL or precache entry until the exact original file is retrieved, visually mapped, approved, committed, and tested.

### Required integration sequence
1. Rebase/refresh each candidate against current main or its explicitly declared parent; capture exact parent/head SHAs.
2. Resolve overlapping PWA workflow and Service Worker edits before combining PRs.
3. Land the cache-safety baseline, then the tested JSZip vendor path, then reviewed asset batches with matching cache updates.
4. Re-run source inventory and AI branch comparison after each parent lands; old audit counts and test results are not proof for a new head.
5. Keep real-device offline verification as a separate release gate.


### AI read-model port progress
- PR #139 ports the pure read-only learning snapshot and per-agent context projection onto current main, with no app-shell wiring or provider/network/server code.
- The port includes the five task-agent registry, request/response envelope validation, and proposal policy. Request validation now rejects tasks assigned to the wrong agent rather than checking only the task's syntax.
- The port fixes the source branch's cross-realm plain-object rejection in both read-model and contract validation.
- Exact PR #139 head `53fff5ecd1d16a587b90d1a95f6d00e9ee8bf7f3` passed GitHub Actions: **20/20 tests, 0 failures** (2026-12-13).
- This verifies the isolated module and contracts only. It does not enable AI, connect a provider, establish server security, request consent, or wire data into the app.


### AI server security blockers (revalidated 2026-12-13)
- The AI branch backend documentation explicitly says there is no production end-user identity system, authenticated session exchange, persistent quota store, or consent UI. The static PWA must not receive or embed the shared `ASTER_AI_GATEWAY_TOKEN`; a bearer secret shipped to browser code is not a security boundary.
- `ASTER_AI_EXTERNAL_PROCESSING=true` is an operator-level server switch, not per-user consent. It cannot substitute for a user-facing disclosure, explicit opt-in, and revocation state checked on every request.
- The gateway's origin allowlist is a browser CORS control, not authentication; non-browser clients can omit or forge the Origin header. Production access requires a real identity/session layer and per-user authorization in addition to CORS.
- Quotas and IP rate limits are process-local. They reset on restart and are not shared across instances; the backend documentation itself requires shared enforcement and provider usage/cost reconciliation before paid traffic.
- A concrete backend setup-documentation mismatch was confirmed: the example in `docs/ai/BACKEND.md` names `ASTER_AI_PROVIDER_API_KEY` and `ASTER_AI_PROVIDER_ENDPOINT`, while `src/server/ai-server.cjs` reads `ASTER_AI_API_KEY` and `ASTER_AI_ENDPOINT`. The example as written will not configure the server.
- Therefore no server/provider/browser bridge code is being ported in this phase. The first read-model/contracts PR remains disconnected and local-only. Server work stays blocked until the authentication, consent, environment contract, shared quotas, and deployment boundaries are resolved and tested.


### Local browser bridge and current app-shell readiness (2026-12-13)
- PR #139 now includes an isolated local request bridge in `src/ai/browser-bridge.js` plus a CommonJS adapter and focused tests. It converts the caller-supplied ASTER database into the already-minimized, per-agent request envelope; it does not call a provider, network, server, or storage API.
- The bridge requires the caller to pass an explicit `dataLoadError` boolean and refuses request creation when it is true. Its task allowlists are regression-tested against the shared five-agent registry.
- The current `main/index.html` still initializes the app with `db=load()`; `load()` catches JSON parsing/storage errors and silently returns `blank()`. It does not expose a recovery/error flag. Therefore the current app cannot yet truthfully supply the bridge's `dataLoadError` state. Do not wire the bridge into the app or assume `false` until the persistence owner adds an explicit load/recovery result and a safe user-visible recovery path.
- Current app shell uses `aster-data-v1` with a blank shape including `records`, `reports`, `studyTasks`, `bosses`, and `claimed`. The read model deliberately ignores raw reports/notes and returns only validated aggregates and selected fields.
- The bridge code is committed on PR #139 head `a942ba3f8200f91aa619367e60dfab4c5a28fb2d`. GitHub Actions run [49069521873](https://github.com/shiukun1127/aster/actions/runs/49069521873) completed successfully on this exact SHA: **26/26 tests passed, 0 failures**. This verifies the local bridge module and repository regression suite, but not app-shell integration, provider connectivity, data recovery signaling, or real-device behavior.


### App-shell bridge integration (stacked PR #145)
- [PR #145](https://github.com/shiukun1127/aster/pull/145) wires the local read-only request builder into the browser app shell, using the recovery and stale-tab conflict gates introduced by foundation PR #91.
- The app exposes `window.ASTERLocalAi.createLocalAgentRequest(agent, task, requestId, constraints)`. It uses the current in-memory database and local date, and rejects calls during recovery or a stale-tab conflict.
- Both browser modules are precached in the service-worker shell (`aster-shell-v78`); the activation rule remains limited to ASTER-owned cache names.
- Exact PR #145 head `4182cb060760546a26ca5400a77da78c605910b8` passed GitHub Actions run [49069858040](https://github.com/shiukun1127/aster/actions/runs/49069858040): **73 tests passed, 0 failed**.
- Merge order is intentionally stacked: foundation PR #91 first, then the AI app-shell integration. PR #145 mirrors the local module files already introduced in PR #139; reconcile those identical files during merge/retargeting rather than merging two copies independently.
- This only enables local request construction. No external AI provider, network transport, server credentials, or consent bypass is introduced. iPhone Safari real-device validation remains outstanding.
