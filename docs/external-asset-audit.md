# External asset and runtime dependency audit

Audit date: 2026-12-13  
Audited revision: `foundation/companion-art-alpha-audit-v1` at `983770c65da6433267e00aa5eb0806b16431ab17`  
Scope: `index.html`, `sw.js`, `manifest.json`, and `package.json`.

## Executive findings

- `index.html` contains **55 HTTP(S) URL occurrences**: 53 GitHub user-attachment references, one JSZip CDN script, and one SVG namespace declaration.
- Those 53 GitHub attachment occurrences resolve to **31 unique image URLs**: approximately 20 UI/background/icon resources and 11 companion-art URLs (10 primary portraits plus Nagi's alternate pose).
- The one runtime script dependency still points to `https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js`.
- `sw.js` currently uses cache `aster-shell-v77` and precaches only `./`, `./index.html`, `./manifest.json`, `./icon.svg`, `./assets/home-scenes.webp`, and `./assets/lilia.webp`.
- The GitHub attachment images are fetched on demand and are not listed in the shell precache array. The Service Worker attempts to cache selected remote attachment hosts after a successful request, but that does not make first-load offline assets available.
- The main app has a local Lilia asset at `assets/lilia.webp`; the other mapped full-body companion images still point to GitHub attachment URLs in the companion art map.

## Risk classification

| Group | Current state | Risk | Recommended action |
|---|---|---|---|
| Runtime JSZip | CDN script in `index.html` | ZIP import/export can fail if the CDN is unavailable | Prefer the already prepared local-vendor PR after duplicate-PR reconciliation |
| Main home backgrounds and UI icon art | GitHub attachment URLs embedded in CSS/HTML | Initial offline display depends on a prior successful fetch/cache | Identify exact source assets, then vendor approved files locally |
| Companion full-body portraits | 10 mapped primary source URLs, plus Nagi alternate | Profiles and party views can show broken images when the external host is unavailable | Use the source registry, verify visual mapping, then vendor approved images |
| Lilia key art | Existing local `assets/lilia.webp` plus legacy references in the shell | Multiple implementations may use different sources | Reuse the existing local canonical asset where its framing is appropriate |
| SVG namespace | `http://www.w3.org/2000/svg` | Not a network dependency | Ignore for external dependency remediation |

## UI asset URL inventory

The following 20 unique GitHub attachment URLs are referenced by the home shell, navigation, menus, or profile UI. Some are reused in multiple locations.

1. `https://github.com/user-attachments/assets/95c579a0-fc43-4d55-8abc-85c9f5762f9d` — home UI sheet.
2. `https://github.com/user-attachments/assets/d01a8ef1-9710-44b7-8714-5c9baa17c223` — icon/sprite sheet.
3. `https://github.com/user-attachments/assets/a0b5dbbc-2f97-42d3-93a1-caa223ae2be8` — home/portrait background.
4. `https://github.com/user-attachments/assets/01c62be4-69d1-48f9-aba2-0a9f21c155a7` — Lilia portrait/background.
5. `https://github.com/user-attachments/assets/0b6dd75a-0135-4b37-8925-f37623d878c2` — Lilia hero art.
6. `https://github.com/user-attachments/assets/9d0cfc10-cc04-4517-a19a-a7aeded456d8` — study-start icon.
7. `https://github.com/user-attachments/assets/0ef81d59-2460-4082-ba68-df8792d1dd44` — home icon.
8. `https://github.com/user-attachments/assets/5cdbb148-ef4a-4585-95e9-4bb73cfe2f9d` — party icon.
9. `https://github.com/user-attachments/assets/ef30d208-eac0-4b94-9e9b-5d32650752fb` — study-record icon.
10. `https://github.com/user-attachments/assets/1d8a79f4-2c7b-458a-a467-2cbb9d6a5cdc` — quest icon.
11. `https://github.com/user-attachments/assets/63d08815-49a2-4378-95fa-3a66e49da4a7` — map/event icon.
12. `https://github.com/user-attachments/assets/49be5dae-78f6-416c-9cb8-e2e7e161f546` — shop icon.
13. `https://github.com/user-attachments/assets/59571190-38f7-4d66-9a7b-f62db7dbe860` — notice icon.
14. `https://github.com/user-attachments/assets/353ed2e6-6448-4552-a970-ceaf83cea12a` — settings icon.
15. `https://github.com/user-attachments/assets/7e666613-3944-4a65-9d7e-be7f2145b761` — menu icon.
16. `https://github.com/user-attachments/assets/4dfd4a99-8ce4-446b-ae42-4d363ccc1370` — mission icon.
17. `https://github.com/user-attachments/assets/f4e81afd-dcdc-4ad2-b100-9dc56dcc6ba1` — status icon.
18. `https://github.com/user-attachments/assets/c50c799e-ecbd-4751-9a70-f0a9b34a676b` — calendar icon.
19. `https://github.com/user-attachments/assets/1c74a354-4949-4fc8-b0c8-7edaa277de02` — settings/menu icon variant.
20. `https://github.com/user-attachments/assets/03bffd9e-3622-4eed-b1ea-5963df23b2e9` — profile close icon.

## Companion portrait registry

The ten primary companion source images were individually retrieved from their character Issues and inspected for dimensions, decoded color mode, and alpha-channel transparency. The structured source data is in `docs/character-assets/source-registry.json`.

Important details:
- Serena (#19) and Mira (#21) are RGB with no alpha channel.
- The other eight mapped portraits are RGBA with transparent pixels.
- Ren (#20) and Noel (#24) classifications were corrected in PR #64.
- The source files remain unmodified. Planned WebP paths in the registry are targets only; no runtime code should point to those paths until the binary assets are actually committed and verified.
- Nagi's alternate pose is recorded but was not retrieved in this pass.

## Implementation sequence

1. Reconcile the overlapping JSZip PRs (#44 and #45) and merge only one validated local-vendor implementation.
2. Preserve this source inventory and the companion metadata as the asset registry baseline.
3. Vendor UI assets and companion art in small reviewed batches. Confirm each asset's exact source and visual identity before replacing a URL.
4. Update the app references and Service Worker precache manifest in the same change as the files they reference.
5. Keep essential shell assets separate from optional large art; do not precache every large image indiscriminately.
6. Add regression checks for missing local files, unknown external image URLs, and cache-manifest coverage.
7. Verify first install, repeat launch, and offline launch in iPhone Safari/PWA before closing Issue #34.

## Explicit non-goals

- Do not bulk-download and replace every attachment URL without identifying its UI usage.
- Do not remove backgrounds from RGB source portraits automatically.
- Do not convert transparent character cutouts into sprite sheets.
- Do not treat a successful GitHub Actions run as proof of real-device offline behavior.
