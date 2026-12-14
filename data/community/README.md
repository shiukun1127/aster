# Community Network Data

The provisional role, relationship, and event registry is stored in networks.provisional.json and described by schemas/community-network.schema.json.

Important boundaries:
- Every record is PROVISIONAL.
- runtime_eligible is false. The game must not load this file as player-facing content.
- Role IDs are functional placeholders, not named or approved NPCs.
- Relationship edges are conceptual and do not imply physical adjacency, family, romance, formal authority, or exact schedules.
- Event records are design samples. They do not add canon story facts or change saves.
- Promote content only after source review, project-owner approval, implementation tests, and a separate runtime migration decision.

Run node scripts/validate-community-network.mjs from the repository root for dependency-free ID and reference checks. The JSON Schema is supplied for future schema-engine validation; the script does not claim to execute a full JSON Schema validator.
