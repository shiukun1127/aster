# ASTER Audio Direction & Playback Contract

- Status: DIRECTION + RUNTIME PROTOTYPE (PR #141)
- Owner: AI④ Creative
- Related: #112 (soundscape), #30 (scene engine), #34 (offline assets), #53 (world canon), #57 (events/archive), #88 (world atlas), #90 (integration contract)
- Scope: audio identity, asset metadata, playback behavior contract, optional runtime adapter, and procedural home/atlas sound prototypes. No audio binaries or finished compositions are included.
- Canon boundary: regional instruments, cultural references, and character motifs remain proposals until checked against approved canon and the relevant character source.

## 1. Creative identity

ASTER's sound should make the player feel that they have returned to a calm, welcoming place, then gently distinguish travel, discovery, story, and small achievements. The core palette is **starlight, distance, paper/records, warm shelter, and quiet companionship**.

The sound must support the study experience rather than compete with it:
- Silence is a valid designed state, not a failure to load.
- Default levels are restrained; no loud stingers, alarm-like cues, or punitive failure sounds.
- Important information is never conveyed by sound alone.
- Every screen and feature remains fully usable with all audio muted.
- No login streak, study-duration, or deadline pressure is reinforced by sound.

## 2. Sound families and priority

| Priority | Family | Intended use | Initial production scope |
|---|---|---|---|
| P0 | Home BGM | A welcoming return-to-base theme; warm, unhurried, loopable | One original instrumental cue |
| P0 | UI confirmation | Soft, short feedback for a successful intentional action | Two or three restrained cues |
| P1 | World / region ambience | A sense of place without masking text or study audio | One location pilot after #53/#88 canon review |
| P1 | Story cues | Quiet transitions, emotional punctuation, memory/archive scenes | Small reusable cue set, not one cue per scene |
| P2 | Character motifs | A brief timbral signature only where character identity benefits | Pilot one character only after personality/story review |
| P2 | Event music | Temporary event atmosphere with permanent archive compatibility | Reuse stable audio IDs; never make event audio mandatory |
| P3 | Voice | Optional character voice content | Defer until storage, consent, localization, and production capacity are clear |

Do not produce twelve character themes by default. Motifs should emerge from a character's established behavior and story, not from arbitrary instrument assignment.

## 3. ASTER's musical language (creative proposal)

- Harmony: mostly consonant, with gentle extensions and occasional suspended tones to create curiosity without tension.
- Rhythm: moderate or unhurried pulse; avoid aggressive percussion as the default identity.
- Timbre: intimate acoustic colors, soft plucked/struck tones, restrained piano-like textures, airy sustained layers, and subtle paper/wood/metallic details.
- Space: close, warm home spaces; more open, spacious region and discovery cues; minimal story cues that leave room for reading.
- Motifs: short interval/rhythm cells may recur across home, travel, and story arrangements to create identity without repeating a full melody.
- Transitions: crossfade where possible; avoid abrupt cuts and overlapping BGM tracks.
- Loudness: normalize perceived loudness across tracks and keep UI effects comfortably below dialogue/readability priority.

These are original direction notes, not instructions to imitate a named artist, game soundtrack, or existing melody. Final instrumentation for a region must be consistent with approved worldbuilding in #53.

## 4. Screen and event sound map

| Context | Sound behavior | Exit behavior |
|---|---|---|
| Home | Home BGM; low-density ambient bed optional | Fade to next context |
| Study / timer | Silence by default; optional user-selected ambient track only | Never interrupt timer or study interaction |
| World atlas | Quiet travel bed or silence | Fade when entering a location |
| Region / location | Region BGM plus optional ambience; do not stack competing loops | Stop/fade when leaving region |
| Story scene | Silence by default; scene cue only when explicitly referenced | Respect scene transition and mute |
| Bond / memory scene | Sparse emotional cue; never use a reward siren | Fade on close |
| Reward / achievement | Brief soft confirmation; no repeated fanfare for routine study | One-shot; never loop |
| Error / failure | Prefer visual/text feedback; no shame or punitive sound | No persistent sound |
| Event | Event-specific track referenced by stable ID | Return to prior context without stale playback |

## 5. Manifest contract

The authoritative registry is data/audio/manifest.json. Its JSON Schema is schemas/audio-manifest.schema.json.

Each approved track must include:
- stable audioId (lowercase kebab-case; never a file path);
- one category (bgm, ambience, ui-se, voice, motif);
- a stable local asset path under assets/audio/;
- format and duration;
- intended contexts and optional loop points;
- conservative default gain;
- provenance, creator, rights basis, and a review state.

Rules:
- No remote runtime audio URLs.
- No audio binaries are added until provenance and rights are recorded.
- approved requires explicit human review; generated or externally sourced audio starts as pending-review.
- Rights status unknown or restricted must never be treated as playable.
- Do not store audio payloads, file paths, or mutable volume settings in study records or story progress.
- Scene, event, and location data refer to audioId; missing IDs degrade to silence.
- Existing story/world/event schemas are not changed by this foundation PR.

## 6. Playback behavior contract

The eventual runtime adapter should:
1. Initialize only after a clear user gesture (for example, an explicit Enable Audio control).
2. Keep independent user preferences for BGM, ambience, UI effects, and voice.
3. Persist preferences separately from learning records and canonical story progress.
4. Clamp master and category gain to safe documented ranges; initial category defaults should be conservative.
5. Ensure at most one foreground BGM track and one ambience track are active at a time.
6. Prevent duplicate one-shot effects from repeated taps and clean up listeners/timers on teardown.
7. Crossfade track changes without creating a period of doubled loudness.
8. Pause or gracefully suspend when the document becomes hidden; recover only after platform policy and user gesture requirements are met.
9. Handle rejected playback promises, missing files, offline state, and unsupported formats without throwing into the main application flow.
10. Respect reduced-motion independently of audio; audio must not be required to understand animation or state.
11. Never autoplay voice or surprise the player with speech.
12. Expose an obvious master mute and per-category controls.

For iOS Safari/PWA, validate the actual device behavior separately. Automated tests cannot establish successful hardware playback, background/foreground behavior, or perceived loudness.

## 7. Offline and performance rules

- Audio is local-first and cached intentionally; never rely on an external host for required app functionality.
- Prefer compressed, broadly supported formats and short one-shot UI cues.
- Do not precache every optional voice or future event track in the core shell.
- Audio fetch/cache failures must not block app startup, study timer, saving, or story progression.
- Avoid decoding large files during a critical study interaction.
- Do not keep media playing after the player leaves the relevant context.
- A missing asset ID, missing file, corrupt file, or offline miss resolves to silence plus a non-blocking diagnostic.

## 8. Rights and content review

Allowed:
- Original compositions created for ASTER with documented creator and ownership/permission.
- Third-party audio with a documented license that explicitly permits the intended distribution and modification, where applicable.

Not allowed in production:
- Unlicensed game/anime/movie/music extracts.
- Reconstructed melodies, lyrics, or sound recordings from copyrighted works.
- Unknown-provenance audio.
- Voice likenesses or recordings without documented permission.

Record source URL or production brief, creator, license/permission evidence, attribution obligations, and approval date. If rights are unclear, omit the asset.

## 9. Staged delivery

### Stage A — registry foundation (this PR)
- Publish sound direction and context map.
- Add a versioned manifest schema and an empty manifest.
- Add no binary audio, no runtime playback, and no save changes.

### Stage B — playback adapter
- Implement a small isolated audio controller after confirming app preferences/storage ownership.
- Add master mute and category preferences with rollback on persistence failure.
- Add one BGM and one-shot effect support, with silence fallback.
- Add deterministic unit tests for concurrency, teardown, missing asset, denied playback, and preference rollback.

### Stage C — home vertical slice
- Add one original, rights-cleared home BGM and a few short UI cues.
- Verify user-gesture enablement, mute, category controls, transitions, offline behavior, and no timer interference.
- Verify iPhone Safari and installed PWA.

### Stage D — place and story
- Add one canon-approved location soundscape with #53/#88.
- Add scene cue references with #30.
- Add event cue references with #57.
- Only then consider optional character motifs and voice.

## 10. Acceptance criteria

- [x] Audio identity and screen-level sound behavior are documented.
- [x] Manifest schema and empty registry are published.
- [ ] Every future playable asset has stable ID, local path, provenance, rights, and review state.
- [x] Unknown or unapproved assets cannot enter file-backed playback.
- [ ] Audio remains optional and all functions work when muted.
- [x] Playback is user-gesture initiated and denied/missing playback degrades safely.
- [x] BGM/ambience/UI/voice preferences are independent and reversible.
- [ ] No duplicate BGM or orphaned playback survives context teardown.
- [ ] Study timer, records, story progress, and backups remain unaffected.
- [ ] iPhone Safari/PWA verification is recorded separately from automated tests.

## 11. Explicit non-goals

- No binary audio production in this PR.
- No voice acting or character voice synthesis.
- No automatic generation of twelve character themes.
- No runtime playback integration or save-schema modification.
- No regional instrument/cultural canon without #53 review.
