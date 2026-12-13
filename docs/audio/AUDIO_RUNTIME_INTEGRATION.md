# Audio runtime adapter — integration checkpoint

This module is an isolated, testable playback adapter. It is intentionally **not wired into the legacy monolithic `index.html`**.

## Why it is isolated
The active modularization direction identifies PR #11 as the integration baseline. The audio controller must be attached to that modular application shell after its ownership of boot, settings, navigation and lifecycle is confirmed. Adding a second boot path to the legacy page would create parallel UI/runtime state.

## Contract
- A calling UI must invoke `unlock()` directly from a clear user gesture before requesting playback.
- `playContext(context, category)` only selects manifest entries that have a local asset path, cleared rights and approved review.
- BGM/ambience are looped; at most one player per category is retained. Replacing or stopping a category releases its previous player.
- Audio preferences use the independent `aster-audio-settings-v1` key; study data and backup formats are untouched.
- Missing tracks, blocked autoplay, offline errors and storage failures are non-fatal.
- Voice is never started automatically; callers must explicitly request its category after user intent.

## Current limitations
- The checked-in manifest is empty, so no audible track can play yet.
- This adapter does not implement a settings UI, route-to-context mapping, fade transitions, service-worker caching or device lifecycle hooks.
- The modular shell integration and iPhone Safari/PWA verification remain pending.
