# ASTER Combat System — Architecture Decision Record

- Status: PROPOSED
- Owner: AI④ Creative
- Related: Issue #54 (combat / party / boss), Issue #55 (growth / equipment), Issue #27 (RPG roadmap)
- Scope: design decision and vertical-slice contract only; no runtime combat is claimed by this document.
- Compatibility: no save-schema changes are authorized by this ADR.

## 1. Decision summary

Adopt a **compact, deterministic, turn-based command battle** for the first playable ASTER combat slice.

The player brings up to three companions, selects one action per active ally turn, chooses a valid target where applicable, and resolves a short encounter. Enemies use explicit, testable intent rules. A battle ends in victory, retreat, or defeat; none of these outcomes may delete study records, reduce companion bonds, remove earned progression, or punish rest days.

This is preferred over real-time action combat and tactical grid placement for the first slice because it:
- works with touch-first mobile layouts and short play sessions;
- gives each companion's role and skill a readable tactical purpose;
- can be simulated as a pure deterministic state transition and tested without a browser;
- does not require frame-perfect input, canvas-heavy rendering, or continuous animation;
- can later support boss phases and scene presentation without changing the battle rules.

This is a proposal for review, not an assertion that the runtime already implements combat.

## 2. Player-facing battle loop

1. **Prepare** — choose up to three available companions; show role, skill summary, and encounter recommendation.
2. **Preview** — show enemy group, difficulty band, and enemy intent where relevant.
3. **Act** — choose a basic action or one available skill; select a target if required.
4. **Resolve** — apply deterministic effects in a documented order; show concise action log and readable state changes.
5. **Result** — show victory / retreat / defeat and a transparent result summary.
6. **Continue** — award only the explicitly configured, non-random reward; offer rematch, return, or related story/archive route.

Target duration: ordinary encounter 2–4 minutes; first boss prototype 4–7 minutes. These are design targets to validate on-device, not measured performance claims.

## 3. Battle model

### 3.1 Formation

- Maximum three active companions in the first slice.
- No reserve swapping in the first slice; reserve/rotation is a later extension.
- Formation order is presentation and target-priority metadata only until a rule explicitly uses it.
- A party may contain fewer than three members. Empty slots are not silently filled.
- Battle roster is a snapshot created at encounter start; editing the home display layout must not mutate an active battle.

### 3.2 Actions

Each living ally receives one action when its turn arrives:
- **Basic action**: always available, modest effect, no resource cost.
- **Skill**: character-specific, explicit target rules and cooldown or limited-use rule.
- **Guard**: reduce incoming damage until the ally's next turn; intended as a universal defensive option.
- **Retreat**: available only where encounter rules permit; ends the encounter without a reward.

No action may require a real-world purchase, randomized draw, daily login, streak, or minimum study-time grind.

### 3.3 Roles

Use role semantics before introducing elemental affinities or complex equipment math:
- **Vanguard** — protects allies, draws or redirects pressure through explicit rules.
- **Striker** — reliable single-target pressure and boss-window payoff.
- **Controller** — delays, weakens, interrupts, or otherwise changes enemy intent.
- **Support** — recovery, protection, or action enablement.

A companion may combine roles, but the UI must identify one primary role and explain each skill in plain language. The role labels are gameplay metadata, not new canon about the character's occupation or personality.

### 3.4 Turn order and determinism

- Turn order is calculated from explicit actor speed plus a stable tie-break key.
- Every action resolves in a fixed sequence: validate action → pay cost / consume use → calculate effect → apply effect → record event → advance turn.
- No hidden random critical hits, miss rolls, or loot rolls in the first slice.
- If a later design needs variability, use seeded deterministic resolution and persist the seed with the battle session; never make test outcomes flaky.
- Invalid actions leave the battle state unchanged and return a typed reason.

### 3.5 Enemy intent

Enemies expose a small set of explicit intent types: attack, heavy attack, guard, support, and phase transition.
- The intent is previewed before the player commits an action where possible.
- Enemy behavior is a pure function of enemy state, battle state, and encounter definition.
- No enemy behavior depends on wall-clock time, user study streak, or unbounded external AI output.
- Boss phase transitions are triggered by explicit thresholds or events and are idempotent.

## 4. Learning-RPG connection

Study activity may unlock optional encounters, cosmetics, story scenes, or clear milestones through existing progression contracts. It must not directly translate study minutes into combat damage or make combat a proxy for academic ability.

Rules:
- Existing study records remain the source of learning progress; battle results never create or edit study records.
- A learner's academic score, subject choice, or missed study day must not reduce combat stats or companion affection.
- Encounter difficulty is selected by explicit content tier, not by silently reading personal academic data.
- Failure is recoverable: retry or leave, with no loss of previously earned items or story access.
- If an encounter is linked to a curriculum unit, the link is an optional content reference, not a claim of mastery.

## 5. Boss encounter pattern

The first boss should demonstrate mechanics rather than require a large content system:
- one boss with two readable phases;
- one telegraphed high-impact action;
- one interrupt / guard / support decision that gives at least two different party roles a meaningful response;
- phase transition shown through a short presentation beat;
- victory reward configured as a fixed item or explicit currency amount.

Boss phases must not be skipped by malformed health values, repeated event delivery, or reload. Battle state transitions must be validated and tested.

## 6. Data contract proposal

Keep the initial model runtime-only until persistence is required by a later approved issue.

Suggested pure data shapes (illustrative, not a committed save schema):

- Encounter definition: stable ID, title, recommended tier, enemy definitions, allowed retreat flag, fixed rewards, optional story/event references.
- Actor definition: stable character/enemy ID, role tags, base stats, skill IDs.
- Skill definition: stable ID, display name, action type, target rule, effect parameters, use/cooldown rule, short description.
- Battle state: encounter ID, turn index, actor snapshots, ordered event log, phase, status, deterministic seed only if required.
- Battle result: outcome, reward IDs/amounts, event summary, and whether reward was committed.

Do not duplicate the canonical companion profile, bond, party, inventory, or progression records. Resolve character metadata by existing stable character ID. If persistence is later approved, specify owner, validator, migration, backup compatibility, and save-failure rollback before adding a field.

## 7. Mobile presentation

- One-column layout optimized for narrow iPhone widths.
- Enemy area and ally party area remain visually distinct.
- Action controls use large touch targets and plain-language labels.
- Target selection is explicit; never rely on hover or drag-only interaction.
- Respect safe areas, reduced-motion preference, text scaling, and high-contrast states.
- Every animation has an immediate reduced-motion/static fallback.
- The battle remains understandable with sound muted and without character voice assets.
- Avoid full-screen effects that obscure health, intent, or action controls.

## 8. Accessibility, safety, and tone

- No gore, realistic injury detail, or humiliating defeat language.
- Use stylized fantasy impact and clear non-graphic state feedback.
- Avoid urgency timers, streak pressure, punitive daily limits, or loss aversion.
- Provide text equivalents for icons and color-coded states.
- Never use sound alone to communicate an enemy attack or phase change.

## 9. Implementation stages

### Stage A — pure battle engine
- Define schema validators and immutable state transitions.
- Implement turn ordering, target validation, basic action, guard, skill, enemy intent, victory/defeat/retreat.
- Add deterministic tests for tie breaks, invalid targets, defeat, boss phase idempotence, and malformed values.
- No UI, persistence, new assets, or changes to existing save data.

### Stage B — minimal battle UI
- Add one encounter entry point and a compact battle screen.
- Use existing approved character art only; fallback gracefully when an image is unavailable.
- Add action log, intent preview, target selection, and reduced-motion mode.
- Verify keyboard/touch interaction and narrow viewport layout.

### Stage C — first vertical slice
- Add one encounter with three ally role variations and one two-phase boss.
- Use fixed rewards and a clear result route.
- Verify no duplicate reward, no reward on retreat/defeat, and no loss on save failure if result persistence is introduced.

### Stage D — expansion
- Add additional encounters, character-specific skills, equipment interactions, and story links only after the first slice is stable.
- Coordinate equipment/stat design with Issue #55; do not independently define a competing growth curve.
- Coordinate scenes, character IDs, locations, and audio IDs with Issues #30, #53, #88, #90, and #112.

## 10. Acceptance criteria for Issue #54

- [ ] Battle format decision reviewed and accepted.
- [ ] Pure deterministic engine supports prepare → act → resolve → result.
- [ ] At least three distinct ally role patterns produce meaningful party choices.
- [ ] Enemy intent and boss phase rules are deterministic and testable.
- [ ] Victory, defeat, and retreat are distinct, safe, and recoverable.
- [ ] Fixed rewards cannot be claimed twice.
- [ ] Existing study records, bonds, party membership, inventory, and backup data are unchanged.
- [ ] Mobile touch layout and reduced-motion behavior are verified.
- [ ] Automated tests pass on the exact proposed branch.
- [ ] iPhone Safari / installed PWA verification is recorded separately from automated tests.

## 11. Explicit non-goals

- 3D real-time action combat, open-world traversal, or frame-perfect dodge/parry.
- Copying the characters, skills, UI, effects, or story of another commercial game.
- Paid random character pulls, loot boxes, or pay-to-win progression.
- AI-generated battle decisions that can mutate save data.
- Defining character canon or new relationships inside the battle engine.
- Marking mobile visual acceptance complete without a real device check.
