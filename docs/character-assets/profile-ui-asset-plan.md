# ASTER Profile UI — Non-character Asset Pack v1

Status: design branch / prototype assets only. Not merged and not connected to runtime.

## Asset decisions

### 1. Buttons are components, not image files

Do not generate PNG/JPG button art. Button text, focus, pressed, disabled, pending and touch-target behavior must remain native HTML/CSS. This is necessary for Japanese label changes, accessibility, dynamic text sizing and responsive layout.

Use these initial component dimensions from Issue #237:
- Primary: 44px high, min-width 112px, horizontal padding 16px, 18px icon.
- Secondary: 40px high, min-width 88px, horizontal padding 12px, 18px icon.
- Compact: 36px high, min-width 72px, horizontal padding 10px, 16px icon.
- Icon-only: 44×44px hit target, 20px glyph.
- Header action: 36–40px high, 40px min-width, 18px icon.
- Maintain 6–8px spacing between adjacent actions.
- Provide default, pressed, focus-visible, disabled and pending states.
- Keep favorite separate from party membership. Do not show actions unsupported by the existing app.

### 2. SVG icon sprite

`assets/profile-ui-icons.svg` is a first-pass reusable outline sprite. It contains symbols for:
back, previous, next, roster, favorite, party add/remove, talk, lock, bond, story, record, check, unread and star.

Visual rules:
- stroke uses currentColor; 1.8px line width; rounded caps and joins.
- Draw at 24×24 viewBox and render at 18–20px; retain a 44×44px interactive hit area.
- Use accessible button labels in the HTML; icons are decorative and do not replace labels.
- Review against existing app icons before runtime integration. If the app already has an equivalent icon, reuse the existing one rather than duplicating it.
- Do not encode color in the SVG; theme it through CSS tokens.

Example:
```html
<button class="profile-icon-button" type="button" aria-label="前の仲間">
  <svg aria-hidden="true" viewBox="0 0 24 24">
    <use href="./assets/profile-ui-icons.svg#profile-icon-chevron-left"></use>
  </svg>
</button>
```

### 3. Shared profile background — visual candidate v1

A separate landscape observatory-library backdrop was generated as a visual candidate. It has no character, text, logo, button, frame or UI baked into it.

- Source export: 1846×852px RGB.
- Aspect ratio: 2.1667:1, deliberately close to the primary 844×390 CSS viewport (2.1641:1). This is a better initial fit than forcing a generic 16:9 crop.
- Optimized local preview: `aster-profile-background-v1.webp`, 101,184 bytes (~98.8 KiB), quality 86.
- Intended use: one shared low-contrast backdrop layer behind the 3-zone layout.
- Not yet added to this repository branch, not in the canonical manifest, not cached by the service worker, and not approved for production.
- Before adoption, preview at 844×390, 740×360 and 667×375. Confirm the left observatory details do not compete with the roster, the center remains sufficiently quiet behind the character, and the right side remains dark enough for text. Use CSS background positioning rather than baking panels into the image.

### 4. CSS-only elements (no image generation)

Implement these with existing ASTER tokens and CSS:
- Primary/secondary/compact/icon-only buttons and their interaction states.
- Four tabs (人物 / 絆 / 物語 / 記録), selected roster item, badges, bond progress, story rows and honest empty states.
- Panel borders, separators, selected outlines, subtle gradients and restrained glow.
- Flexible decorative corner lines and frames. Use CSS borders/pseudo-elements or SVG only if needed; do not rasterize variable-size panels.

Current main tokens to reuse:
`--bg #070a16`, `--panel #10172a`, `--panel2 #151e36`, `--line #273456`, `--blue #4c8dff`, `--cyan #a8d8ff`, `--violet #a47cff`, `--muted #91a0bf`, `--white #f3f6ff`, `--gold #f4cf83`.

Do not add a parallel palette or alter global tokens in this asset-only change.

## Asset inventory and status

| Item | Format | Action | Status |
|---|---|---|---|
| Shared observatory background | WebP | Generate, crop-check, optimize | Candidate preview only |
| Button bodies | HTML/CSS | Build components | Specification only |
| Navigation/action icons | SVG | Reuse existing where possible; sprite supplied | Prototype in branch |
| Tabs and selected states | HTML/CSS | Build components | Specification only |
| Frames/panel corners | CSS/SVG | Avoid raster panel art | Not needed yet |
| Character thumbnails | WebP | Derive from approved hero art | Blocked on approved hero assets |
| Character hero portraits | Transparent PNG | Character-specific work | Separate character pipeline |

## Runtime integration gates

1. Compare the icon sprite with the current app's existing icon usage; remove duplicates before integration.
2. Confirm sprite external-use behavior in supported iOS Safari/PWA. If external `<use>` is unreliable, inline symbols once in the app shell or use existing icon implementation.
3. Test 44px hit targets, Japanese labels, focus-visible, pressed/disabled/pending and text scaling.
4. Place the background behind the actual three-zone profile layout and review at all three target viewports.
5. Coordinate asset path and cache version with Issue #34 / AI⑤. Do not update Service Worker independently.
6. Add the background to the canonical asset inventory (PR #156/#182 lineage) only after human review and successful layout checks.
7. Keep all work on this design branch; do not modify main or merge without explicit approval.

## Current branch boundary

This branch contains a first-pass SVG icon sprite and this asset plan only. The generated WebP preview remains a separate local artifact until binary transfer and review are complete. No runtime code, character assets, manifest, service-worker cache, or main branch has been changed.
