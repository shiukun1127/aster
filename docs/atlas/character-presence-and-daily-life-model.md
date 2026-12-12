# Character Presence & Daily-Life Model

Status: design specification. This document does not establish new character canon and is not loaded by runtime or character AI.

## Goal

Make companions feel like people with responsibilities, relationships, and lives that continue beyond the player. The system should create the impression of a changing world without turning characters into predictable shopkeepers who wait for the player.

A schedule is a soft model of plausible presence, not a promise that a character is always at one coordinate at one exact time.

## Core principles

1. **Independent lives:** each character has priorities, obligations, and relationships that exist whether or not the player visits.
2. **Evidence before placement:** only show a character at a place when an episode, profile, or approved authored record supports the connection.
3. **No omniscient knowledge:** a character's dialogue and memory are limited to what they plausibly know.
4. **Soft schedules:** use broad time bands and flexible activity windows, not minute-level timetables.
5. **No punishment:** missed scenes do not expire, reduce affection, or block essential content.
6. **Continuity:** a character cannot be in two incompatible places at once unless the story explicitly explains the representation.
7. **Relationships are plural:** friendship, professional trust, family, rivalry, mentorship, and unresolved tension are distinct dimensions.
8. **Player presence is not the center of the world:** characters may be unavailable because they are doing meaningful work, not because the game is withholding a reward.

## Presence relationship types

Each character-place link must use one or more explicit types:

- `home`: established residence or home community;
- `work`: established workplace or duty station;
- `study`: established learning/research location;
- `visit`: explicitly shown visit;
- `route`: a supported travel corridor or recurring journey (requires route evidence);
- `story_only`: appeared in a scene there, but routine presence is not established;
- `provisional`: design hypothesis, never treated as canon.

A story appearance does not automatically create a daily schedule. A home link does not imply the character never leaves.

## Schedule model

Use a declarative, data-first record:

```json
{
  "id": "presence.noel.windwait.morning",
  "characterId": "noel",
  "placeId": "windwait-village",
  "activityId": "frontier-preparation",
  "timeBand": "morning",
  "dayPattern": "flexible",
  "seasonRule": null,
  "storyConditions": [],
  "relationshipContext": [],
  "presenceKind": "work",
  "certainty": "established",
  "provenance": [
    {
      "source": "character-profile",
      "claim": "Noel is associated with Windwait Village and northern route guidance."
    }
  ],
  "fallback": "offscreen_activity",
  "playerCanInterrupt": false,
  "repeatPolicy": "ambient"
}
```

This is an illustrative schema example only. It must not be loaded as a live schedule or used to assert that Noel is canonically present there every morning.

### Required fields

- stable `id`;
- `characterId`, `placeId`;
- `activityId`;
- `timeBand`: `morning`, `midday`, `evening`, `night`, or `flexible`;
- optional `dayPattern` and `seasonRule`, only when calendar rules exist;
- `storyConditions[]`;
- `presenceKind`;
- `certainty`: `established`, `provisional`, or `design_sample`;
- `provenance[]`;
- `fallback`;
- `playerCanInterrupt`;
- `repeatPolicy`.

No schedule should require a precise clock time. Do not use real-world device time as a hidden condition for important scenes.

## Off-screen activity

When the player is elsewhere, characters may continue a small set of authored activities:
- work or study;
- travel preparation;
- helping a community;
- maintaining equipment or spaces;
- correspondence;
- rest and personal time;
- meeting another character where a relationship is supported.

The system should not simulate every minute. It should select a plausible state from authored constraints. Off-screen activity must not create unlogged inventory changes, relationship changes, or irreversible story outcomes.

## Character-specific authoring prompts

These are prompts for future writers, not completed schedules.

| Character | Existing anchor | Questions before scheduling |
|---|---|---|
| Lilia | Starseer Tower apprentice; library and observation platform | What duties does an apprentice actually perform? Which observations are personal, and which are assigned? |
| Kael | Royal Capital gate / White Eagle Guard | What are his shift rules, command responsibilities, and time away from duty? |
| Nagi | Forest community; hill and river-branch observation in an episode | What community responsibilities exist? Which places are shown versus merely inferred? |
| Theo | Gearwheel Alley workshop | What work is safe and routine in the workshop? Who supplies materials, and how does he obtain rest? |
| Serena | Moon Temple; listens to travelers and offers hospitality | What does hospitality involve, who shares the work, and when is she free from service? |
| Ren | Shadow City, Black Bell Street; unresolved former-partner history | What is his ordinary work and social life beyond assignments? Do not presume a criminal routine or fixed night schedule. |
| Mira | Royal Library; compiles companions' discoveries | What are her archive duties, consultation hours, and independent research interests? |
| Haru | Lumina working port and public music culture | How do performance, port work, weather, and travel affect his availability? |
| Yuna | Crystal Palace / White Ring Guard training context | What are training, repair, selection, and recovery rhythms? Do not make her permanently training. |
| Noel | Windwait Village and northern route guidance | How do weather, shelter checks, maps, and correspondence shape her work? |
| Itsuki | Royal Record Institute | How do source review, transcription, fieldwork, and institutional access work? Keep the Institute distinct from the Royal Library. |
| Akari | Windview Dragon Ranch on a volcanic island | How do ranch workers, local craftspeople, animal care, weather, and resupply share responsibility? Do not make Akari the only caretaker. |

## Presence and relationship scenes

A scene can be:
- ambient (brief greeting or environmental detail);
- contextual (conversation tied to current work);
- relational (responds to a supported relationship state);
- story-critical (explicitly authored and never hidden behind a missed time window).

Do not use a single affection score as the only condition for all character interactions. Where bonds exist, use them as one context among others, and do not silently change them merely because a player did not visit.

## Conflict resolution

When multiple schedule entries compete:
1. story-critical authored scene wins;
2. explicit story condition wins over ambient schedule;
3. established duty/work constraint wins over optional social activity;
4. flexible presence may move to a nearby time band;
5. if still unresolved, use off-screen fallback and do not duplicate the character.

The system must log the chosen scene state deterministically for a given saved world state. It must not reroll on every screen refresh.

## Knowledge boundaries

A character may only react to:
- personal experience;
- facts learned in an explicitly recorded conversation or story;
- public information available at the place/time;
- knowledge deliberately shared by another character.

The global atlas can know more than an individual character. A character's personal map is not a copy of the global atlas. An unrecorded place must not appear as known simply because the player has discovered it.

## Save and privacy requirements

- Keep player-authored notes separate from authored canon and character memory.
- Store stable IDs, not display strings.
- New schedule state must be additive and optional.
- Import must reject malformed IDs and unknown character/place references safely.
- Do not store sensitive real-world location data.
- Do not use device location to simulate fantasy travel.
- Avoid background network calls or location tracking for ambient schedules.

## Test requirements

- A character is never rendered in two incompatible places in the same time band.
- A missing schedule falls back to an off-screen state, not a false claim of absence.
- A missed ambient scene does not expire or reduce a bond.
- A story-only location link does not become a recurring schedule automatically.
- Character dialogue cannot read undiscovered global atlas entries without a knowledge-sharing event.
- All schedule entries expose provenance and certainty.
- Reloading a save does not randomly move a character or duplicate a scene.

## Rollout

1. Author and review character-place relationship types.
2. Write one small, source-backed presence example for a single character.
3. Validate continuity against every existing episode involving that character.
4. Add a read-only ambient presence card to the atlas.
5. Only after browser/mobile tests, add optional interactions.
6. Expand to more characters only when their work, travel, and off-screen constraints are documented.

No live schedule or runtime behavior is introduced by this document.
