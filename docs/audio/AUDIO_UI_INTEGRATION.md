# Audio UI integration checkpoint

This change targets the modularized Phase 1 app shell (PR #11 branch), not the legacy mainline page.

- Adds the audio settings panel to the existing Settings screen.
- Loads a local audio manifest and uses a global classic-script controller consistent with the current app script order.
- Unlocks playback only after a user gesture; page navigation selects a semantic audio context after unlock.
- Stores mute and category volumes under the independent `aster-audio-settings-v1` key.
- Adds the audio controller to the required offline shell cache.
- Audio registry is currently empty: this integration exercises settings and safe no-track behavior, not audible playback.

Before merge: PR #130's schema/manifest foundation must be included, automated tests must pass, and Safari/PWA smoke testing remains required.
