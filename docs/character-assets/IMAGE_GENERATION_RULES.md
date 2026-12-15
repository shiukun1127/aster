# ASTER Character Image Generation Rules

These rules apply to every new character/profile illustration and its supporting environment assets.

## 1. Read canon before generating
- Read the character's current canonical profile, visual description, palette, relationships, growth arc, and all three companion-story episodes in `index.html`.
- Read the character's source-art issue and the current profile layout/asset-production issues.
- Build the visual brief from established canon only. Do not invent locations, symbols, props, relationships, or story events that conflict with the profile or episodes.
- Use the official uploaded full-body art as the identity reference. Preserve recognizable face, hair silhouette/color, eye color, outfit construction, signature accessories, weapon design, and palette.

## 2. Profile hero must be a new composition
- Never deliver a simple crop, zoom, enlargement, or unchanged full-body image as the profile hero.
- Deliberately change camera angle, body orientation, pose, expression, silhouette, and/or framing from the official full-body reference while keeping character identity intact.
- Choose the pose from the character's personality and story arc; avoid repeating the same three-quarter standing pose across the cast.
- Design for the actual profile center-stage aspect ratio and safe margins. Keep face, hair ornaments, weapon tips, hands, and important costume details inside the safe area.
- Keep the hero illustration free of text, UI, frames, labels, and baked-in background.

## 3. Background is a separate, story-specific asset
- Generate the environment as a separate image, never as a combined character-and-background composition.
- Choose the location and visual motifs from the character's canonical home, episode scenes, memories, and growth arc.
- Include recognizable story anchors only when supported by canon (e.g. a named landmark, meaningful keepsake, map, path marker, campfire).
- Do not use a generic fantasy forest/castle/observatory merely because it matches the character's color palette.
- Keep the region behind the hero and information panels visually quiet and sufficiently dark/low-contrast for UI readability.
- No people, character silhouettes, text, UI, logos, or buttons in the background.

## 4. File and transparency acceptance
- A checkerboard preview is not proof of transparency. Inspect the actual alpha channel; reject checkerboard patterns or solid backgrounds baked into RGB images when a transparent cutout is required.
- Save the character hero as PNG with real RGBA transparency when the layout requires a cutout. If the source cannot be cleanly isolated, report the limitation; do not claim transparency.
- Save the environment as a separate RGB image and optimize to WebP for runtime when approved.
- Verify dimensions, alpha bounds, safe margins, edge halos, and appearance against both light and dark backgrounds.
- Keep source references, generated candidates, approved exports, and production-integrated assets clearly distinguished.

## 5. Review and integration gates
- Show the character and environment as separate assets and test them together in the real profile layout at 844x390, 740x360, and 667x375.
- Check crop, silhouette readability, text contrast, visual hierarchy, and mobile safe areas.
- Do not mark an asset production-ready until visual review, file validation, manifest registration, runtime path verification, and relevant cache/offline checks are complete.
- Never overwrite official source art. Work on a dedicated branch; do not commit directly to `main`, merge, or change unrelated runtime behavior without authorization.
