# Audio UI integration checkpoint

This change targets the modularized Phase 1 app shell (PR #11 branch), not the legacy mainline page.

- Adds the audio settings panel to the existing Settings screen.
- Loads a local audio manifest and uses a global classic-script controller consistent with the current app script order.
- Unlocks playback only after a user gesture; page navigation selects a semantic audio context after unlock.
- Stores mute and category volumes under the independent `aster-audio-settings-v1` key.
- Adds the audio controller to the required offline shell cache.
- Audio registry is currently empty: this integration exercises settings and safe no-track behavior, not audible playback.

Before merge: PR #130's schema/manifest foundation must be included, automated tests must pass, and Safari/PWA smoke testing remains required.

## Procedural home ambience pilot

The runtime now includes a small original Web Audio synthesis fallback for the home context while the reviewed asset manifest is empty. It is a restrained sustained four-note pad (C3, E3, G3, B3) built from sine/triangle oscillators, not a recorded or sampled track.

- Starts only after the explicit Enable Audio gesture.
- Uses the existing BGM volume preference and master gain.
- Stops when leaving home, muting, setting BGM to zero, or destroying the controller.
- If a reviewed home BGM asset is later added to the manifest, that asset takes priority and the procedural fallback is not layered over it.
- This is a functional soundscape prototype, not the final composed ASTER home theme; replace or complement it with a human-reviewed original composition after listening tests.
## World atlas ambience pilot

The controller also has a quiet procedural ambience fallback for the world atlas (map navigation context). It uses a separate ambience preference and never plays while the player is in study, story, or home contexts.

- Starts only after the same explicit audio-enable gesture.
- Uses a restrained three-tone sustained texture and the independent ambience volume.
- Stops when leaving the atlas, muting, setting ambience volume to zero, or destroying the controller.
- A reviewed local atlas ambience track takes priority; the procedural layer is not stacked with it.
- This is a navigation atmosphere prototype, not a finished regional soundscape. Region-specific audio remains blocked on approved world-canon/location IDs.
