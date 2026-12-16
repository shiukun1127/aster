# ASTER Profile UI — Non-character Asset Pack v1

Status: design branch / prototype assets only. Not merged and not connected to runtime.

## Asset decisions

### 1. Buttons are components, not image files

Do not generate PNG/JPG button art. Button text, focus, pressed, disabled, pending and touch-target behavior must remain native HTML/CSS. This is necessary for Japanese label changes, accessibility, dynamic text sizing and responsive layout.

Use these initial component dimensions from Issue #237:
- Primary: 44px high, min-width 112px, horizontal padding 16px, 18px icon.
- Secondary and compact actions: minimum 44px interactive hit height; compact visual styling may remain restrained, but never shrink the touch target below 44px.
- Tabs and story-row actions: minimum 44px interactive hit height.
- Icon-only: 44×44px hit target, 20px glyph.
- Header action: minimum 44×44px hit target, 18px icon.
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
- External SVG `<use>` has not been verified in iOS Safari/PWA. Treat the sprite as a prototype until this is tested; inline symbols once in the app shell or reuse the existing icon artwork if needed.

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
- Source-image composition audit (1846×852): the left 23% is the brightest/densest region (mean luminance ~56.6/255), the center 39% is the quietest character stage (~39.2), and the right 38% is very dark (~20.9). This composition supports roster / hero / information zoning only if the UI panels provide their own legible surfaces. For 740×360 and especially 667×375, `background-size: cover` with centered positioning may crop the left armillary detail; test a left-anchored crop before approving. These are image-only measurements, not an actual-screen visual sign-off.

### 4. CSS-only elements and prototype

`docs/character-assets/profile-ui-components.css` is an isolated, namespaced style prototype. It is intentionally not imported by `index.html` and does not alter runtime behavior.

It defines:
- Primary/secondary/compact/icon-only buttons and interaction states.
- Four tabs with selected state, selected roster row, badges and bond progress.
- Story rows, empty states, panel surfaces and separators.
- Visible keyboard focus, reduced-motion handling and forced-colors fallbacks.
- All rules are scoped below `.aster-profile-ui` to avoid collisions with current global styles.

Implementation notes:
- Existing main already has a single-column Lilia profile modal and several overlapping profile CSS refinements. Do not append new styles to those selectors or treat that modal as the approved three-zone screen.
- Main-branch audit (index.html, 2026-12-16): the app already uses an image sprite sheet for header actions (mail, bell, settings, menu) and side-rail icons (scroll, calendar, laurel, compass, cart), plus image assets for bottom navigation and profile close. Do not replace these or add duplicate versions. The current inspected selectors do not establish that profile-specific glyphs (bond/story/favorite/party) already exist, so keep the new SVG sprite as an isolated candidate only; inspect the source sheet visually and verify iOS Safari/PWA external `<use>` before deciding whether to reuse, inline, or remove it.
- The CSS prototype is a visual component vocabulary, not a finished responsive screen. A separate static DOM fixture now demonstrates the target breakpoints and a demo-only compact roster drawer; it still requires real-browser viewport review before runtime integration.
- Buttons, tabs, progress bars, labels and panel geometry remain HTML/CSS. Do not rasterize variable-size UI or bake Japanese text into images.

Current main tokens to reuse:
`--bg #070a16`, `--panel #10172a`, `--panel2 #151e36`, `--line #273456`, `--blue #4c8dff`, `--cyan #a8d8ff`, `--violet #a47cff`, `--muted #91a0bf`, `--white #f3f6ff`, `--gold #f4cf83`.

Do not add a parallel palette or alter global tokens in this asset-only change.

## Asset inventory and status

| Item | Format | Action | Status |
|---|---|---|---|
| Shared observatory background | WebP | Generate, crop-check, optimize | Candidate preview only |
| Button bodies | HTML/CSS | Build components | Namespaced CSS prototype |
| Navigation/action icons | SVG | Reuse existing where possible; sprite supplied | Prototype in branch |
| Tabs and selected states | HTML/CSS | Build components | Namespaced CSS prototype |
| Frames/panel corners | CSS/SVG | Avoid raster panel art | CSS borders/pseudo-elements preferred |
| Character thumbnails | WebP | Derive from approved hero art | Blocked on approved hero assets |
| Character hero portraits | Transparent PNG | Character-specific work | Separate character pipeline |

## Runtime integration gates

1. Compare the icon sprite with the current app's existing icon usage; remove duplicates before integration.
2. Confirm external SVG `<use>` behavior in supported iOS Safari/PWA or choose inline/reused icon implementation.
3. Build a static DOM fixture using actual profile labels and realistic content; review 44px hit targets, Japanese labels, focus-visible, pressed/disabled/pending and text scaling.
4. Place the background behind the actual three-zone profile layout and review at all three target viewports.
5. Coordinate asset path and cache version with Issue #34 / AI⑤. Do not update Service Worker independently.
6. Add the background to the canonical asset inventory (PR #156/#182 lineage) only after human review and successful layout checks.
7. Keep all work on this design branch; do not modify main or merge without explicit approval.

## Current branch boundary

This branch contains the SVG icon sprite, this asset plan, and the isolated CSS component prototype only. The generated WebP preview remains a separate local artifact until visual review and binary transfer are complete. No runtime code, character assets, manifest, service-worker cache, or main branch has been changed.


## Static three-zone DOM fixture

`docs/character-assets/profile-ui-preview.html` is a non-runtime visual fixture that loads the namespaced CSS prototype and references the SVG sprite from the repository-relative asset path.

It illustrates:
- 844×390 three-zone composition: companion roster, central hero stage, right information panel.
- 4 information tabs, favorite action, character facts, bond progress, story row and footer actions.
- 844×390 / 740×360 three-zone layout; 667×375 compact two-zone layout with a roster drawer entry point.
- The fixture-only roster drawer demonstrates open/close, Escape, Tab focus cycling, focus return, responsive-mode focus preservation, and inert/aria-hidden handling. This is not production application behavior.

Important limitations:
- Character art is represented by a typographic placeholder; it is not an approved character asset.
- The backdrop is a CSS placeholder; the generated WebP candidate has not yet been added to the repository.
- Tabs, favorite, party and story actions remain illustrative controls without application behavior. Only the fixture's roster drawer is interactive, solely to demonstrate the compact layout and keyboard behavior.
- This is a DOM/layout fixture, not a browser-verified screenshot. Check it in the target browser at 844×390, 740×360, and 667×375 before approving any runtime implementation.
- The fixture includes a demo-only compact roster drawer with Escape dismissal, Tab focus cycling, focus return, responsive-mode focus preservation, and inert background panels. This is not production application behavior; port and validate it separately in the actual interactive screen.


## 2026-12-16 accessibility contract audit — fixture is not yet a production pattern

A source-level review of `profile-ui-preview.html` found two semantics gaps that must be resolved before copying its interaction markup into the application. The preview remains illustrative; these findings do not invalidate its three-zone layout.

### 1. Compact roster drawer semantics

The fixture sets `aria-modal="true"` on `#companionRoster` while the element is an `aside` without a dialog role. It also visually and keyboard-modally behaves like an overlay drawer. Before production:
- Either expose it as a true modal dialog (appropriate dialog role/name, modal state, focus containment, Escape dismissal, focus return, background inertness), or remove modal semantics and redesign it as a non-modal disclosure.
- Keep the opener's `aria-expanded` and `aria-controls` synchronized with the actual visible state.
- Verify that focus cannot escape to browser/app controls while modal, and that mode changes (compact ↔ wide) never strand focus in a hidden/inert subtree.
- Ensure the backdrop is not a second accessible close control when the close button already exists; avoid duplicate or confusing announcements.

### 2. Profile tab semantics

The fixture declares `role="tablist"`, four `role="tab"` buttons and one `role="tabpanel"`, but currently has no stable tab/panel ID association, `aria-controls` / `aria-labelledby` pair, roving `tabindex`, arrow-key navigation, or state transition. The controls are intentionally illustrative and do not switch content.

Before production:
- Implement the complete tab interaction pattern: one selected tab, one associated visible panel, stable IDs, `aria-controls`, `aria-labelledby`, and synchronized `aria-selected`.
- Use roving tabindex and Left/Right arrow navigation (Home/End if supported by the chosen pattern); Enter/Space behavior must match whether tabs are automatic- or manual-activation.
- Preserve focus and selected state when switching tabs and when character selection changes.
- If tabs are not interactive yet, do not expose tablist/tab/tabpanel roles prematurely; render ordinary buttons or static labels until the behavior exists.

### Required verification

- Keyboard-only pass on wide and compact layouts: roster open/close, focus entry/exit, Escape, tab selection, and focus visibility.
- Screen-reader pass for the roster drawer and all four profile tabs, including selected state and panel association.
- Responsive transition checks at 844×390, 740×360 and 667×375; no focus target may remain inside a hidden or inert panel.
- Reduced-motion and forced-colors modes remain usable.

This is a source-level contract audit only. No browser, screen-reader, physical iPhone Safari, or production runtime verification is claimed.


## 2026-12-16 — 12-person fixture and responsive roster corrections

The static DOM fixture has been expanded to show all 12 canonical companions from main's `PARTY` order, with their existing names and role labels. The fixture's visible introductory text now uses Lilia's existing `PARTY.desc`; the previous invented species, bond number/progress, episode title and quote have been removed. Bond and episode rows are explicitly described as existing-data-driven placeholders rather than fabricated values.

### Layout changes
- Added a compact top bar for Back, archive title, selected index and previous/next affordances.
- Expanded the roster from five sample entries to all 12 characters. The roster list is independently scrollable; it does not attempt to show twelve large portraits.
- Kept the hero stage as a placeholder. No character art is falsely represented as approved or available.
- The 667×375 compact layout now exposes the roster opener at the 700px breakpoint; previously the opener only appeared at 560px and could be absent at the 667px target.
- Corrected the CSS cascade so the compact roster opener, close control and backdrop defaults are declared before the responsive overrides. The open-state backdrop can therefore display when the drawer is open.

### Semantics and implementation status
- The four profile controls in this static fixture are ordinary illustrative buttons with one visual active class. They no longer claim `tablist` / `tab` / `tabpanel` semantics before keyboard navigation and panel switching exist.
- The compact roster script now exposes a dialog role only while the compact drawer is open, with complementary role otherwise; it includes Escape, focus return, Tab cycling and background inertness as fixture behavior.
- The fixture still does not implement real character selection, favorite/party mutation, tabs, bond, story, or talk. It is not production UI and has not been browser- or iPhone-verified.

### Art production gate remains unchanged
The source manifest in PR #182 records Kael's official full-body reference as 1024×1536 RGBA with transparency, but this is not a profile-purpose half-body asset. The actual profile hero art remains a separate pilot deliverable. Do not lock final canvas dimensions, crop-safe bounds or visual scale until the Kael hero container is reviewed at the target landscape viewport. No art batch generation is authorized by this fixture update.


## 2026-12-16 — Generated visual sheets mapped to the landscape profile design

The two newly generated ASTER UI sheets are **visual reference sheets**, not production-ready sprite atlases. They expand the design vocabulary but do not replace this branch's HTML/CSS component approach or the canonical layout/data contracts in Issue #32 and Issue #237.

### A. Screen placement map

| Screen zone | Required elements | Source / implementation |
|---|---|---|
| Top bar | Back, archive title, 01/12, previous/next | Existing app navigation conventions + CSS buttons + SVG glyphs |
| Left roster rail | 12 compact portrait rows, selected marker, optional role | Existing PARTY order/data + CSS roster rows; thumbnails only when approved assets exist |
| Center hero stage | Character-specific half-body art, shared atmospheric backdrop, optional frame/ornament | Approved character PNG as its own layer; backdrop and ornaments separate; no text baked into art |
| Right identity header | Name, epithet/title, role, short quote/intro, favorite | PARTY + COMPANION_PROFILES; favorite uses the existing single favorite ID |
| Right tab bar | 人物 / 絆 / 物語 / 記録 | Four real HTML buttons with selected/focus/pressed states; implement full keyboard semantics before assigning tab roles |
| Right tab body | Biography sections, bond progress, episode list, attributable study records | Existing canonical data/functions only; body scrolls independently |
| Bottom actions | Talk, add/remove party, party count | Existing handlers after favorite/party separation is corrected; do not expose unsupported actions |
| Overlays | Roster drawer at narrow landscape widths, loading/error/empty states | HTML/CSS and accessible dialog behavior; never a flattened screenshot |

### B. New visual-sheet component mapping

The generated sheets contain several repeated examples. Treat them as references for color, silhouette and ornament only; crop only individual assets that are genuinely useful, and do not add a second competing component system.

| Visual-sheet element | Intended use | Production treatment |
|---|---|---|
| Long navy/gold action button bodies | Primary/secondary action appearance | Rebuild as CSS; keep labels as live text |
| Circular arrow / heart / party / talk / book icons | Small action glyphs | Prefer the existing app sprite or the branch SVG sprite; compare before adding any new glyph |
| Four ornate profile tabs | Tab visual direction | CSS tabs with live labels and programmatic selected state |
| NEW / read / unread / locked badges | Episode/status markers | CSS badge + live text/icon; derive from actual data |
| R / SR / SSR and level emblems | Existing rank/level display only where the data already exists | Reuse only if that exact field is part of this screen's canonical data; do not introduce new rarity/progression |
| Bond/EXP/progress gauge examples | Gauge frame and color direction | Fixed frame only if useful; fill width, numeric value and level are rendered dynamically |
| Story episode rows | Episode list visual direction | HTML/CSS rows driven by COMPANION_EPISODES and db.storyRead |
| Large rectangular information frames | Hero/info panel ornament | Prefer CSS borders/gradients or SVG nine-slice; avoid rasterizing variable-size panels |
| Star rings, sparkles, feathers, light streaks | Optional decorative overlays | Separate transparent assets only after alpha inspection; keep decorative layers low-contrast and non-interactive |
| Background texture samples | Shared atmosphere | Separate backdrop candidate; never use the whole sheet as a screen background |

### C. Dynamic components — do not crop these as finished images

- Bond progress: render the existing companionBond(id) result. The track is static CSS; the fill is a percentage width computed from the returned current/next threshold; show the numeric minutes and level as live text.
- EXP / generic progress: only show a progress metric if a canonical data source exists for this screen. The generated sheet's sample values are not ASTER data.
- Bond milestones: render the real milestone sequence and current state from existing bond/story data. Do not assume that Lv.1–Lv.5 is the actual complete level range; the audited bond function currently caps at level 10.
- Story state: derive locked/unlocked/read/unread from the existing character threshold, episode unlock threshold and db.storyRead[episodeId]. Never encode the state into a static card image.
- Toggle and checkbox: native buttons/inputs with accessible state, not static sprites.
- Rank / level / badges: use live text and state classes; only use a fixed emblem as decoration where the underlying canonical data actually exists.
- Hover is desktop-only enhancement. Touch devices prioritize default, pressed, focus-visible and disabled/pending states.

### D. Asset extraction and acceptance rules

1. Keep each generated sheet as a source reference until individual crops are supplied and reviewed; no generated sheet is yet a repository asset or a canonical manifest entry.
2. Do not infer transparency from a dark background or checkerboard-like appearance. Inspect the actual file mode and alpha channel; a visual preview alone is not proof of RGBA transparency.
3. If an extracted crop has a baked background, do not label it transparent. Either use it as a deliberately opaque rectangular texture where appropriate or reject it for layered UI use.
4. Remove baked-in labels, numbers, sample values and decorative text from any candidate intended for reusable components. Prefer recreating labels in HTML.
5. Each crop must have a clear purpose, stable filename, dimensions, format, alpha status, source-sheet provenance and intended component recorded before integration.
6. Do not crop multiple visually similar versions when one CSS component with state classes is sufficient.
7. Do not import these raster crops into index.html until the user has supplied/approved the individual crops and the canonical asset-manifest owner has reconciled the destination path.
8. Any decorative PNG must remain optional: failure to load it must not block selection, tabs, party actions, story reading or scrolling.

### E. First implementation design decisions

- Keep the current landscape-first three-zone structure from Issue #32: left roster, center hero stage, right information panel.
- Keep the roster, hero and information panel as independent layout regions; only the roster and right tab body may scroll.
- Use one shared dark-indigo surface system with restrained gold emphasis. Reserve bright gold glow for selected/current states; do not make every border glow.
- Character artwork, shared background, UI frame, decorative effects and all text remain separate layers.
- Use CSS for button bodies, tab bodies, badges, progress tracks/fills, story rows, switches, checkboxes and responsive layout. Use SVG for scalable icons/ornaments when the existing sprite cannot be reused.
- Do not add combat stats, equipment, rarity progression, new bond rewards, gift currencies or any feature implied only by the generated art sheet.

### F. Remaining design gates before runtime integration

- [ ] User-provided individual crops are inventoried with exact filenames and alpha status.
- [ ] Existing main icon sprite is visually compared with the candidate SVG sprite; duplicate icons are removed.
- [ ] 844×390, 740×360 and 667×375 fixture screenshots are reviewed in a real browser.
- [ ] 667×375 roster drawer behavior is verified with keyboard/focus and touch.
- [ ] Four tab panels have a stable content contract and no invented sample values.
- [ ] Dynamic bond and story states are mapped to canonical data.
- [ ] Favorite/party separation and story read-state consistency have an approved implementation plan.
- [ ] The generated background candidate is reviewed in the actual three-zone layout.
- [ ] Canonical manifest and Service Worker ownership are agreed before any production asset is registered.

Status: design mapping only. No generated crop, runtime integration, manifest update, Service Worker change, save-data change, or main-branch modification is claimed by this section.


## 2026-12-16 — Landscape profile wireframe specification v0.1

This measurable layout proposal follows Issue #32, the profile UX source of truth. It does not approve final hero-art canvas dimensions.

### 1. Shared frame

- Primary viewport: 844×390 CSS px landscape; secondary: 740×360 and 667×375.
- Preserve the app's landscape orientation lock and global navigation. Do not create a portrait-first replacement.
- Apply safe-area insets to the outer shell. The measurements below are nominal content-box targets after safe-area padding.
- No whole-screen scrolling. Only the roster list and right tab body scroll independently.

### 2. Primary 844×390 geometry

| Region | Target | Notes |
|---|---:|---|
| Outer horizontal inset | 12 px each side | Respect safe-area padding |
| Top bar | 34 px high | Back, archive title, selected index, previous/next |
| Gap below top bar | 6 px | Separate navigation from content |
| Main content | Remaining height, nominally 338 px | No page-level vertical scroll |
| Main column gap | 10 px | Consistent between zones |
| Left roster | 24% usable width | Nominal 192 px |
| Center hero | 36% | Nominal 288 px |
| Right information | 40% | Nominal 320 px |
| Panel inner padding | 10–12 px | Keep Japanese text clear of borders |
| Panel radius | 12 px | Reuse existing prototype |

Width calculation: 844 − 24 px outer inset − 20 px gaps = 800 px usable width. Nominal columns are 192 / 288 / 320 px. These are design targets, not browser-verified results.

### 3. Zone hierarchy

#### Top bar
- Back control with accessible name 「仲間一覧へ戻る」.
- Small ASTER / COMPANION ARCHIVE eyebrow.
- Current index such as 01 / 12, derived from the selected PARTY index.
- Previous/next controls synchronized with the selected roster row.
- Back restores the originating roster context, including scroll position and any active filter.

#### Left roster rail
- Header: COMPANIONS and live count 12.
- Twelve compact rows; each has a 32–36 px thumbnail, live character name, and optional role only if legible.
- Row hit target at least 44–48 px high.
- Selected row uses at least two visual cues, not color alone.
- Locked characters follow the existing unlock rule and do not reveal locked profile content.
- Load thumbnails only; never preload twelve full-size hero portraits.
- At 667×375, replace the squeezed rail with an accessible drawer opened by a visible 「仲間」 control. The drawer is modal only while open; focus enters, remains contained, Escape closes, and focus returns to the opener.

#### Center hero stage
- Layer order: shared atmosphere → optional low-contrast decoration → selected character transparent PNG → optional subtle foreground accent.
- Keep the face-safe area quiet. No tabs, controls, long copy or dense text over the face/torso focal area.
- Prefer keeping name/title in the right panel to avoid duplicate identity text.
- States: approved character art, character-specific placeholder, image-load fallback. Never substitute another character's art.
- Final portrait dimensions, baseline, object-position and transparent padding remain unfrozen until Kael's approved pilot is placed in the actual 844×390 view.

#### Right information panel
- Header: character name, epithet/title, role, favorite toggle.
- Intro/voice line: one or two lines from canonical data; omit if absent, do not invent.
- Four tabs: 人物 / 絆 / 物語 / 記録. Each has a minimum 44 px hit height and distinct selected/focus/pressed states.
- Tab body scrolls independently; tab switching must not move the hero or resize the screen.
- Bottom actions: talk only when existing talk is available; party action reflects membership; live party count x/3. Do not duplicate favorite if it is already in the header.

### 4. Responsive rules

| Viewport | Layout | Behavior |
|---|---|---|
| 844×390 | Three columns 24/36/40 | All zones visible; roster scrolls independently |
| 740×360 | Retain three columns if minimums fit | Reduce gaps/padding before text size or hit targets |
| 667×375 | Two columns: hero + information | Roster becomes a drawer; never squeeze three columns |
| Desktop | Same hierarchy with wider max-width | Avoid excessive text width or portrait stretching |

At 740×360, if the roster cannot retain a usable thumbnail/name row, use the compact drawer rather than reducing controls below 44 px. Avoid a second responsive architecture.

### 5. Four tab wireframes

**人物**
1. One concise intro from canonical PARTY.desc / approved profile data.
2. Two or three high-value facts from existing COMPANION_PROFILES fields, such as origin, belief or strength.
3. Remaining facts may be placed in collapsible groups only when present.
4. Exclude visual, palette, asset notes and production metadata from player-facing biography.
5. Omit missing fields; never fill gaps with invented facts.

**絆**
1. Current level and progress heading.
2. CSS progress track driven by companionBond(id), with actual current amount and next threshold.
3. Short explanation of which companion-associated study records contribute.
4. No associated minutes: show a neutral zero/empty state, not a penalty.
5. Milestones only from existing bond-scene state. Do not add rewards or currencies.
6. Preserve the current level cap of 10.

**物語**
1. Three existing episode rows from COMPANION_EPISODES[id].
2. Each row shows episode title/number, lock state, read/unread state, and open/replay action.
3. Locked rows do not expose story body or spoiler text.
4. Unlocked rows use the shared story reader path and the same db.storyRead state as the archive.
5. Preserve return-to-profile and selected character/tab context.

**記録**
1. Read-only data from records whose companions array explicitly includes the selected character ID.
2. Any total must state its period and source; avoid charts when data is sparse.
3. Legacy records without companions remain unattributed.
4. No matching records: honest empty state, never infer a character association from subject or time.

### 6. Interaction contract

| Action | Source | Expected response | Guard |
|---|---|---|---|
| Select roster row | selected PARTY id/index | Hero, identity, tabs and actions update together | Preserve roster scroll; respect unlock |
| Previous/next | selected index | Same result as roster selection | Consistent boundary behavior |
| Change tab | local selected tab | Only tab body and selected styling change | Proposed default: reset to 人物 on character change |
| Favorite | db.favoriteCompanion | On/off state and accessible pressed state | Must be independent of party membership |
| Party add/remove | existing party membership | Action label and x/3 count update | Preserve max 3 and current minimum-one rule |
| Talk | existing talkCompanion(id) | Open existing conversation | No dead button when unavailable |
| Open story | canonical episode/unlock data | Existing story reader | Shared read-state path; replay remains |
| Back | originating view state | Return to roster | Preserve scroll/filter/selection |
| Roster drawer | local UI state | Accessible modal overlay | Focus containment, Escape, inert background, focus return |

Known integration blockers from the existing main audit: favorite and party membership are coupled in chooseCompanion() / togglePartyMember(), and home rendering assumes favorite is a party member. The profile story path also does not currently share the archive's db.storyRead update path. Do not hide these issues in the visual prototype; AI⑤ must coordinate the behavior changes before runtime integration.

### 7. Visual hierarchy

- Eyebrow: 9–10 px, tracking 0.12–0.16em.
- Character name: 22–28 px; allow wrapping.
- Epithet: 12–14 px; role/metadata: 10–12 px.
- Body: 12–14 px, line-height 1.55–1.7.
- Roster name: 12–13 px; optional role 9–10 px.
- Buttons: 44 px minimum hit height; icon-only 44×44 px; glyph 18–20 px.
- Adjacent actions: 6–8 px gap.
- Reserve gold for selected/current/important states. Keep default panel edges restrained.
- Reuse main tokens: #070a16, #10172a, #151e36, #273456, #4c8dff, #a8d8ff, #a47cff, #91a0bf, #f3f6ff, #f4cf83. Do not create a parallel palette.

### 8. Required visual fixtures

- [ ] Default Lilia / 人物 using canonical data only.
- [ ] Kael selected with character-specific placeholder until pilot art is approved.
- [ ] 絆: zero records, intermediate progress and level-cap state.
- [ ] 物語: locked, unlocked-unread and read/replay.
- [ ] 記録: no attributed records and a real attributed record only if one exists in the fixture.
- [ ] Favorite on/off.
- [ ] Party add/remove, full 3/3 and minimum-one guard.
- [ ] Locked character, missing art and image-load error.
- [ ] 667×375 roster drawer open/closed.
- [ ] Loading and error states without dead controls.

### 9. Approval boundary and next deliverable

This v0.1 spec fixes information hierarchy, layout proportions and behavior expectations. It does not approve final Kael portrait dimensions, generated-sheet production use, background adoption, runtime integration, favorite/party refactor, story-state changes, manifest changes or Service Worker changes.

Next deliverable: update the static fixture to reflect this wireframe using canonical data only, then capture/review at 844×390, 740×360 and 667×375. Browser/device QA remains pending until actually performed.


## 2026-12-16 — landscape fixture geometry pass

Updated `profile-ui-preview.html` to match the approved viewport ratios and zone proportions more closely:

- Preview frame is capped at 844 CSS px so the primary fixture can be reviewed at its intended 844×390 size instead of silently expanding to a wider 1120px canvas.
- This earlier 24 / 36 / 40 ratio was superseded after re-reading the user's approved Issue #32 / #237 Phase 2 arithmetic. The fixture now uses the approved 176 / 292 / 328px column proportions at the 844px reference width, with 12px outer gutters and 12px gaps (176 + 292 + 328 + 24 + 24 = 844).
- The header reserves 44px plus a 10px separation before the content region; the content remains bounded above the bottom safe inset.
- At 740×360, the roster collapses to a 68px thumbnail rail while the information panel retains a 280px minimum; the remaining width goes to the hero.
- At 667×375, the roster becomes the drawer, leaving the hero and information panel as the two visible columns.
- Top-bar controls retain 44px minimum hit targets.
- The center-stage symbol is explicitly labeled as an artwork placeholder; it must not be mistaken for approved character art.
- The exact grid is still a CSS fixture proposal; safe-area-adjusted usable width and actual browser rendering must be verified before freezing it.

### Source-level verification

Re-fetched the updated fixture from the design branch and confirmed:
- 12 roster entries remain present.
- The 844:390, 740:360 and 667:375 aspect-ratio rules are present.
- The primary 24:36:40 grid proportions are present.
- The preview still declares itself a static, non-runtime fixture.

### Verification boundary

This is a source-level geometry pass only. No screenshot capture, real-browser rendering, touch test, screen-reader test, or physical iPhone Safari/PWA test has been performed. The 740px three-column minimum-width fit and the 667px drawer transition remain visual QA gates. No runtime application files, main branch, manifest, or Service Worker were changed.


## 2026-12-16 — approved geometry reconciliation and art-pilot preflight

Re-read the approval recorded in Issue #237 comment 7750746226 and the Phase 2 arithmetic in comment 7750751976. The previously documented 24:36:40 ratio was not the approved numeric grid and is superseded.

### Adopted reference arithmetic
- 844px outer width = 12px left gutter + 176px roster + 12px gap + 292px hero + 12px gap + 328px information + 12px right gutter.
- Header target: 44px touch-safe row; content begins after the header/separation and ends above the bottom inset.
- 740px: 68px compact roster rail, then flexible hero, then information panel with 280px minimum.
- 667px: roster drawer; hero and information remain side-by-side.
- Main palette is reused through existing root tokens: `--bg`, `--panel`, `--panel2`, `--line`, `--blue`, `--cyan`, `--violet`, `--muted`, `--white`, `--gold`. No global theme changes.

### Art source findings — no premature production approval
- Existing main `assets/lilia.webp` remains the only localized character-specific profile image. It must be compared visually against the Lilia candidate before deciding the hero's final scale/baseline.
- Lilia's current profile candidate recorded in Issue #237 comment 7751717846 is 1086×1448 RGBA with 19.95% fully transparent pixels, but part of its silhouette reaches the canvas edge. It is a candidate, not a production-approved hero.
- Kael's official source reference in Issue #16 is 1024×1536 RGBA with very small top/bottom margins. It is an identity reference, not a ready-made profile crop. The second source attachment is explicitly chibi and must not be used as the hero.
- The candidate PNGs referenced in Issue comments are not present in this active working container, so no fresh alpha/edge/crop inspection is claimed here. The approved Kael pilot remains blocked until its actual export is available for inspection.

### Verification performed
- Re-fetched the updated fixture and confirmed the 176:292:328 grid, 68px 740px rail, 667px drawer, and 44px header/touch targets in source.
- No runtime `index.html`, main branch, manifest, Service Worker, or binary art file changed.
- No screenshot/browser/device QA was performed; responsive behavior remains unverified in a real browser.

## 2026-12-16 — canonical character-art registry and runtime dependency reconciliation

This profile design branch must consume the existing character-art work rather than create a second identity system.

### Canonical ownership and current evidence

- PR #156 is the proposed canonical character-art inventory: `docs/character-assets/asset-manifest.json`, with stable `assetId`, `characterId`, source provenance, planned local path, localization state, approval state and intended uses. It remains Draft/open and inventory-only.
- PR #182 is a Draft/open correction stacked on PR #156. Read the corrected manifest and usage matrix together; do not treat the older PR #156 head alone as the final audit.
- PR #172 is the shared runtime portrait resolver proposal. It remains Draft/open and explicitly held for reconciliation against the #159 persistence/app-shell baseline. Its resolver is not evidence that the profile hero or all 12 characters are production-integrated.
- Issue #34 owns local asset localization, Service Worker/cache policy and offline verification. The profile UI branch must not independently edit the Service Worker or introduce a competing cache list.
- Main currently has only `assets/lilia.webp` as a character-specific local image. The other companions still use the existing generic portrait fallback in the audited main path. Do not infer local availability from an Issue attachment or manifest `plannedPath`.

### Profile renderer contract

1. Resolve character identity from the existing `PARTY` stable ID. Do not key art by display name, roster index, or a new profile-only ID.
2. Resolve art through the eventual shared `characterArt()` / `CHARACTER_ART_ASSETS` owner once PR #172 is reconciled and integrated. The profile screen must not add its own hard-coded per-character URL map.
3. Treat manifest `plannedPath` as planning metadata until the exact binary is committed and its manifest localization/approval state is updated. Never load `sourceUrl` or GitHub user-attachment URLs at runtime.
4. Keep image role explicit: profile hero uses the character's approved full-body asset; roster thumbnails may use a separately approved crop/chibi. Never silently substitute a different character or a chibi for a missing hero.
5. Respect source presentation: transparent RGBA art may be layered over the stage; opaque RGB art must retain its background and be displayed as a contained framed image. Do not strip or fake transparency.
6. On missing, undecodable or unapproved art, keep the existing identity-safe placeholder/fallback and preserve the rest of the profile screen. Record the failure for QA; do not silently mark the asset approved.
7. Keep the shared observatory background separate from character identity and from the canonical character manifest until its ownership, approval, file path and cache class are accepted. The generated candidate is not yet a repository asset or production background.

### Integration sequence and gates

- [ ] Reconcile PR #156 with PR #182 and establish the corrected canonical manifest revision before consuming its keys.
- [ ] Reconcile PR #172 with the accepted #159 baseline; preserve its shared resolver ownership and avoid overlapping edits to `index.html`.
- [ ] For the first profile hero pilot, use one character only after the exact local binary, visual identity, alpha/background behavior, crop margins and target-container fit have been reviewed. Do not bulk-enable the 12 roster.
- [ ] Update the canonical manifest only when the binary is actually committed; record exact path, format, dimensions, alpha mode, approval and intended surface.
- [ ] Coordinate required-vs-lazy asset cache class with Issue #34. Required profile shell assets and optional large scene art must not be treated as one undifferentiated precache group.
- [ ] Verify missing-file fallback, online load, fresh-install first load, and offline display after the approved cache lifecycle is implemented.
- [ ] Run combined profile/party/home regression only against a green, synchronized test baseline. The currently recorded main test baseline is red due to missing `src/learning/practice-evidence.js` imports; do not claim profile QA passes until that is resolved or the profile test scope is independently runnable.

### Explicit non-goals for this branch

No runtime resolver, `index.html`, manifest, binary character art, Service Worker, cache list, save schema or backup migration is changed here. This is a cross-PR integration contract and sequencing update only.
