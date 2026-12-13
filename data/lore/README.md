# Lore artifact source data

This directory contains a **provisional authoring registry**, not content loaded by ASTER at runtime.

## Files

- `artifacts.provisional.json`: four design samples grounded in existing character/story anchors.
- `../../schemas/lore-artifact.schema.json`: JSON Schema for the registry format.
- `../../scripts/validate-artifact-registry.mjs`: dependency-free structural and canon-boundary checks.

## Safety boundary

- Every current entry is `PROVISIONAL`, `design_sample`, and `runtime_eligible: false`.
- `draft_fragment` is newly authored sample wording, not a transcription or quotation from an in-game source.
- `transcription` remains null until an actual in-world artifact is authored and reviewed.
- A continuity reference identifies an existing story or character anchor; it does not assert that the proposed artifact already exists in canon.
- Do not load this file into the game, expose it to character AI, or treat it as player-discoverable content.

## Validation

From the repository root, run:

```sh
node scripts/validate-artifact-registry.mjs
```

The validator checks unique ID format, allowed lore statuses, required fields, provenance limits, and the rule that provisional design samples cannot be runtime eligible.

## Promotion workflow

1. Review the sample against the exact source episode/profile.
2. Replace draft-only wording with an approved artifact concept and provenance.
3. Add a real transcription only after its authoring and continuity review.
4. Promote status only with explicit project-owner approval.
5. Add runtime eligibility only for approved canon and only in a separate runtime PR with save compatibility tests.

Never reuse retired IDs, silently convert a sample into a discovered artifact, or let provisional text enter AI character context.
