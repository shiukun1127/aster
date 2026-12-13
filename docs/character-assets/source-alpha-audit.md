# Companion artwork alpha-channel audit

Audit date: 2026-12-13  
Scope: the ten approved full-body companion images currently mapped by PR #43.  
Method: retrieve each exact PNG attachment from its source character Issue and inspect the decoded image format, dimensions, and alpha channel. No image pixels were edited.

## Verified source files

| Character | Source Issue | PNG dimensions | Decoded mode | Transparent pixels present | HOME cutout eligible |
|---|---:|---:|---:|---|---|
| カイル (kael) | #16 | 1024×1536 | RGBA | Yes | Yes |
| ナギ (nagi) | #17 | 1024×1536 | RGBA | Yes | Yes |
| テオ (theo) | #18 | 832×1248 | RGBA | Yes | Yes |
| セレナ (serena) | #19 | 1024×1536 | RGB | No alpha channel | No |
| レン (ren) | #20 | 832×1248 | RGBA | Yes | Yes |
| ミラ (mira) | #21 | 1024×1536 | RGB | No alpha channel | No |
| ハル (haru) | #22 | 832×1248 | RGBA | Yes | Yes |
| ユナ (yuna) | #23 | 832×1248 | RGBA | Yes | Yes |
| ノエル (noel) | #24 | 832×1248 | RGBA | Yes | Yes |
| アカリ (akari) | #26 | 832×1248 | RGBA | Yes | Yes |

## Corrections made

- Ren (#20): the rollout notes and PR #43 manifest had treated the source as opaque. The retrieved PNG is RGBA and contains transparent pixels; HOME cutout eligibility is therefore true.
- Noel (#24): PR #43 had treated the source as opaque. The retrieved PNG is RGBA and contains transparent pixels; HOME cutout eligibility is therefore true.
- Haru (#22) and Akari (#26): the older rollout notes described these as opaque RGB assets. The retrieved issue attachments are RGBA with transparency, confirming PR #43's transparent classification.
- Serena (#19) and Mira (#21) are confirmed RGB files with no alpha channel. They must not be used as transparent overlays without a separately approved cutout.


## Post-audit retrieval: Itsuki (#25)

After this ten-image audit was written, the official attachment in Issue #25 was retrieved on 2026-12-13 and visually inspected. It is a 1024×1536 PNG decoded as RGBA with transparent pixels (alpha extrema 0–254). This does not change the original scope or the ten-image PR #43 mapping: Itsuki remains outside that full-body mapping until its own mapping change is reviewed. The verified source is now used by the individual Itsuki chibi specification added to Draft PR #76. No image pixels were edited.

## Implementation rules

- Preserve the source artwork byte-for-byte; this audit does not authorize background removal, repainting, face changes, or cropping that damages the composition.
- Keep the existing full portrait available for profile/archive use. HOME may use only verified transparent sources.
- Do not put irregular transparent character art into sprite sheets. Each future chibi or pose cutout must be its own image file.
- At the time of this audit, Itsuki (#25) was not yet retrieved. See the post-audit retrieval section above; its source is now verified, but its full-body mapping remains a separate review.
- This manifest still points at GitHub attachment URLs. Offline/local asset vendoring remains a separate task under Issue #34; this audit does not claim those files have been copied into the app bundle.
